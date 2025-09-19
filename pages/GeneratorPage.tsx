
import React, { useState, useMemo, useEffect, useRef, createRef } from 'react';
import { Icon } from '../components/common/Icon';
import { marked } from 'marked';
import { 
    DiscussionMessage, 
    MOCK_PREOP_INPUTS,
    MOCK_DIFFICULT_CASE_INPUTS,
    MOCK_DISCUSSION_MESSAGES, // Keep for demo
    PreopInputs,
    DifficultCaseInputs,
} from '../discussionData';
import { generateDiscussionStream, generateFinalReportWithFallback, runQCAnalysis, summarizeDiscussion } from '../lib/ai';
import { CSSTransition, TransitionGroup } from 'react-transition-group';
import { ComplexQCResult, FindingSeverity, QCFinding, Attendee, Role } from '../types';
import { bus } from '../lib/events';
import { exportMarkdown, exportJSON, exportWordFromHtml, printHtml } from '../lib/export';
import { MOCK_PREOP_FINAL_MD, MOCK_MDT_FINAL_MD } from '../mockFinalDocs';


// --- Type Definitions ---
type TemplateType = 'preop' | 'difficult_case';
type GenerationStep = 'idle' | 'discussing' | 'editing' | 'finalizing' | 'finished';

interface PageProps {
    mode: TemplateType;
}

// --- Page Configuration ---
const PAGE_CONFIG: Record<TemplateType, { title: string; description: string }> = {
    preop: {
        title: '术前讨论',
        description: '输入病历要点，生成规范《术前讨论记录》。'
    },
    difficult_case: {
        title: 'MDT 记录',
        description: '生成标准《MDT 记录》。'
    }
};

// --- Main Generator Page Component ---
export const GeneratorPage: React.FC<PageProps> = ({ mode }) => {
    const [inputs, setInputs] = useState<Partial<PreopInputs & DifficultCaseInputs>>({});
    const [generationStep, setGenerationStep] = useState<GenerationStep>('idle');
    const [discussionMessages, setDiscussionMessages] = useState<DiscussionMessage[]>([]);
    const [editedDiscussion, setEditedDiscussion] = useState('');
    const [draftRecord, setDraftRecord] = useState('');
    const [finalRecord, setFinalRecord] = useState('');
    const [rawTranscript, setRawTranscript] = useState('');
    const [qcResult, setQcResult] = useState<ComplexQCResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [participants, setParticipants] = useState<Attendee[]>([]);
    const [showEvidence, setShowEvidence] = useState(false);
    const [paused, setPaused] = useState(false);
    const [speed, setSpeed] = useState<0.5 | 0.75 | 1 | 1.5 | 2>(0.75);
    
    const computeDelay = (text: string) => {
        const n = (text || '').length;
        // Base + length factor, clamped to a sensible range
        const base = 120; // ms
        const perChar = 8; // ms per char
        const maxExtra = 1200; // cap to avoid being too slow
        const jitter = Math.random() * 90;
        const extra = Math.min(maxExtra, n * perChar);
        return base + extra + jitter;
    };
    
    const config = PAGE_CONFIG[mode];

    const normalizeFinalMarkdown = (md: string): string => {
        if (!md) return md;
        let out = md;
        // Remove bullets globally
        out = out.replace(/^\s*([-•]|\d+[\.)])\s+/gm, '');
        // Ensure blank line between speaker paragraphs (姓名+职称…：)
        out = out.replace(/\n([\u4e00-\u9fa5A-Za-z]{1,20}\s*(住院医师|主治医师|副主任医师|主任医师|麻醉科.*?医师)[^\n]{0,30}[：:])/g, '\n\n$1');
        // Bold the speaker label at the start of the line
        out = out.replace(/^(\s*)([\u4e00-\u9fa5A-Za-z]{1,20}\s*(住院医师|主治医师|副主任医师|主任医师|麻醉科.*?医师)[^\n]{0,30}?)(：|:)/gm, '$1**$2**$4');
        // Collapse >2 blank lines
        out = out.replace(/\n{3,}/g, '\n\n');
        return out;
    };
    const isDiscussionFull = generationStep === 'discussing';

    const layoutClasses = useMemo(() => {
        const classes = [
            'grid grid-cols-1 gap-4 p-4',
            'h-full min-h-[calc(var(--app-height,100vh)-4rem)]',
            'lg:grid-rows-[minmax(0,1fr)]',
            'lg:min-h-[calc(var(--app-height,100vh)-4rem)] lg:h-full',
            'overflow-visible lg:overflow-hidden'
        ];

        if (isDiscussionFull) {
            classes.push('lg:grid-cols-1', 'lg:gap-0', 'lg:p-0');
        } else {
            classes.push('lg:grid-cols-2', 'lg:gap-6', 'lg:p-6');
        }

        return classes.join(' ');
    }, [isDiscussionFull]);

    const handleInputChange = (field: keyof (PreopInputs & DifficultCaseInputs), value: string) => {
        setInputs(prev => ({ ...prev, [field]: value }));
    };
    
    const resetGenerationState = (clearInputs = false) => {
        if (clearInputs) {
            setInputs({});
        }
        setGenerationStep('idle');
        setDiscussionMessages([]);
        setEditedDiscussion('');
        setDraftRecord('');
        setFinalRecord('');
        setQcResult(null);
        setIsLoading(false);
        setError(null);
        setNotice(null);
    };

    // Initialize default participants on mount
    useEffect(() => {
        // Lazy import to avoid circular imports
        import('../data').then(m => setParticipants(m.MOCK_ATTENDEES || []));
    }, []);

    // Export listeners (Markdown / JSON / Word / PDF)
    useEffect(() => {
        const onMarkdown = () => {
            const content = finalRecord || draftRecord || editedDiscussion;
            if (!content) return;
            exportMarkdown(content, `${mode}-record.md`);
        };
        const onJSON = () => {
            const payload = {
                mode,
                inputs,
                participants,
                discussionMessages,
                editedDiscussion,
                finalRecord: finalRecord || draftRecord || null,
                qcResult,
                generatedAt: new Date().toISOString(),
            };
            exportJSON(payload, `${mode}-record.json`);
        };
        const onWord = () => {
            const md = finalRecord || draftRecord || editedDiscussion;
            if (!md) return;
            const html = marked.parse(md) as string;
            exportWordFromHtml(`<div class="prose">${html}</div>`, `${mode}-record.doc`);
        };
        const onPDF = () => {
            const md = finalRecord || draftRecord || editedDiscussion;
            if (!md) return;
            const html = marked.parse(md) as string;
            printHtml(`<div class="prose">${html}</div>`);
        };
        bus.addEventListener('export:markdown', onMarkdown as EventListener);
        bus.addEventListener('export:json', onJSON as EventListener);
        bus.addEventListener('export:word', onWord as EventListener);
        bus.addEventListener('export:pdf', onPDF as EventListener);
        return () => {
            bus.removeEventListener('export:markdown', onMarkdown as EventListener);
            bus.removeEventListener('export:json', onJSON as EventListener);
            bus.removeEventListener('export:word', onWord as EventListener);
            bus.removeEventListener('export:pdf', onPDF as EventListener);
        };
    }, [mode, inputs, participants, discussionMessages, editedDiscussion, finalRecord, draftRecord, qcResult]);

    const waitWhilePaused = async () => {
        while (paused) {
            await new Promise(r => setTimeout(r, 120));
        }
    };

    const handleGenerateDiscussion = async () => {
        // Reset only the output state, not inputs
        setDiscussionMessages([]);
        setEditedDiscussion('');
        setDraftRecord('');
        setFinalRecord('');
        setRawTranscript('');
        setQcResult(null);
        setError(null);
        setIsLoading(true);
        setGenerationStep('discussing');

        let finalMessages: DiscussionMessage[] = [];
        try {
            const stream = generateDiscussionStream(mode, inputs);

            const processStream = async () => {
                let messages: DiscussionMessage[] = [];
                for await (const message of stream) {
                    await waitWhilePaused();
                    messages = [...messages, message];
                    setDiscussionMessages(messages);
                    // Delay proportional to content length with pause support
                    const delay = computeDelay(message.content) / speed;
                    const start = Date.now();
                    while (Date.now() - start < delay) {
                        await waitWhilePaused();
                        await new Promise(r => setTimeout(r, 60));
                    }
                }
                finalMessages = messages;
                return messages; // Return all messages for the final text conversion
            };

            await processStream();

            if (finalMessages.length === 0) {
              throw new Error("AI did not return any discussion messages.");
            }

            // 保存原始聊天纪要（仅供参考查看）
            const transcript = finalMessages
                .map(m => `**${m.role}:**\n${m.content}`)
                .join('\n\n---\n\n');
            setRawTranscript(transcript);

            // 进入“纪要提炼”：用AI将聊天记录转为结构化纪要
            const summary = await summarizeDiscussion(mode, inputs, finalMessages);
            setEditedDiscussion(summary);
            setGenerationStep('editing');
        } catch (e) {
            console.error(e);
            // 在线生成失败：不切到演示 Mock，直接用本地模板生成正式草稿，避免出现聊天流水账或无关示例
            try {
                const summaryLocal = localSummarize(mode, inputs, finalMessages);
                setEditedDiscussion(summaryLocal);
                setGenerationStep('editing');
                setError(null);
                setNotice('在线生成失败，已切换至本地推理引擎生成讨论与文书。');
            } catch (offlineError) {
                console.error('[local-fallback-error]', offlineError);
                setError('讨论生成失败，请检查网络或模型权限。');
                setGenerationStep('idle');
            }
        } finally {
            setIsLoading(false);
        }
    };

    const stripMarkdown = (text: string): string => {
        return (text || '')
            .replace(/\*\*(.*?)\*\*/g, '$1')
            .replace(/__(.*?)__/g, '$1')
            .replace(/`{1,3}([^`]+)`{1,3}/g, '$1')
            .replace(/\[(.*?)\]\((.*?)\)/g, '$1')
            .replace(/<[^>]+>/g, '')
            .replace(/^#+\s*/gm, '')
            .trim();
    };

    const splitSentences = (text: string): string[] => {
        if (!text) return [];
        const normalized = text.replace(/\r/g, '').replace(/\n{2,}/g, '\n').trim();
        const primary = normalized
            .split(/(?<=[。！？.!?])/)
            .map(s => s.trim())
            .filter(Boolean);
        if (primary.length) return primary;
        return normalized
            .split(/\n|；|,/)
            .map(s => s.trim())
            .filter(Boolean);
    };

    const dedupeSentences = (items: string[]): string[] => {
        const seen = new Set<string>();
        const results: string[] = [];
        for (const item of items) {
            const trimmed = item.trim();
            if (!trimmed) continue;
            if (seen.has(trimmed)) continue;
            seen.add(trimmed);
            results.push(trimmed.length > 160 ? `${trimmed.slice(0, 160)}…` : trimmed);
        }
        return results;
    };

    const pickFromMessages = (
        messagesLocal: DiscussionMessage[],
        roleKeywords: string[],
        keywordFilters: string[],
        limit: number,
    ): string[] => {
        if (!messagesLocal.length) return [];
        const normalized = messagesLocal.map(m => ({ role: m.role, text: stripMarkdown(m.content) }));
        const targetMessages = roleKeywords.length
            ? normalized.filter(m => roleKeywords.some(keyword => m.role.includes(keyword)))
            : normalized;
        const pool = dedupeSentences(targetMessages.flatMap(m => splitSentences(m.text)));
        const matched = keywordFilters.length
            ? pool.filter(sentence => keywordFilters.some(k => sentence.includes(k)))
            : pool;
        const results = matched.slice(0, limit);
        if (results.length >= limit) return results;
        for (const sentence of pool) {
            if (results.length >= limit) break;
            if (results.includes(sentence)) continue;
            results.push(sentence);
        }
        return results;
    };

    const findLastByRole = (messagesLocal: DiscussionMessage[], keyword: string): string => {
        for (let i = messagesLocal.length - 1; i >= 0; i -= 1) {
            if (messagesLocal[i].role.includes(keyword)) {
                const text = stripMarkdown(messagesLocal[i].content);
                const sentences = splitSentences(text);
                if (sentences.length) {
                    return sentences[0];
                }
                return text.slice(0, 160);
            }
        }
        return '';
    };

    const formatList = (items: string[]): string => {
        return items.length ? items.map(item => `- ${item}`).join('\n') : '- —';
    };

    const localSummarize = (
        mode: TemplateType,
        inputsLocal: Partial<PreopInputs & DifficultCaseInputs>,
        messagesLocal: DiscussionMessage[] = [],
    ) => {
        if (mode === 'preop') {
            const i = inputsLocal as Partial<PreopInputs>;
            const abnormal = pickFromMessages(
                messagesLocal,
                ['住院医师', '主治医师', '副主任', '主持人'],
                ['异常', '升', '降', '增', '影像', 'CT', 'MRI', '指标', '检', '报告'],
                3,
            );
            const riskFactors = pickFromMessages(
                messagesLocal,
                ['主治医师', '副主任', '麻醉', '内分泌', '主持人'],
                ['风险', '危险', '并发', '控制', '血压', '血糖', '监测', '合并'],
                3,
            );
            const surgeryRisks = pickFromMessages(
                messagesLocal,
                ['副主任', '麻醉', '主持人'],
                ['手术', '术中', '止血', '损伤', '神经', '难点', '管理'],
                3,
            );
            const guidelineRefs = pickFromMessages(
                messagesLocal,
                [],
                ['指南', '共识', '依据', '证据', '推荐'],
                2,
            );
            const planSentence = pickFromMessages(
                messagesLocal,
                ['麻醉', '主持人', '内分泌'],
                ['计划', '随访', '复查', '安排', '监测', '准备'],
                1,
            )[0] || '围术期准备按既定流程复核后实施。';
            const hostSummary = findLastByRole(messagesLocal, '主持人')
                || `拟行术式为${i.surgeryName || '—'}，请各专科于术前再次确认关键检查与风险对策。`;

            return `# 推理过程\n\n## 患者概况\n${(i.progressNote || '—').slice(0, 300)}\n\n## 异常检查结果识别\n${formatList(abnormal)}\n\n## 术前危险因素分析及管理方案\n${formatList(riskFactors)}\n\n## 手术风险点讨论\n${formatList(surgeryRisks)}\n\n## 指南与资料建议\n${formatList(guidelineRefs)}\n\n## 综合结论\n- 拟行术式：${i.surgeryName || '—'}\n- 术前准备与随访要点：${planSentence}\n- 主持人总结：${hostSummary}`;
        }

        const d = inputsLocal as Partial<DifficultCaseInputs>;
        const abnormal = pickFromMessages(
            messagesLocal,
            ['影像', '病理', '放疗', '肿瘤', '主持人'],
            ['残留', '复发', '转移', '缩小', '病灶', '指标', '肿瘤', '缓解'],
            3,
        );
        const planHighlights = pickFromMessages(
            messagesLocal,
            ['主持人', '胃肠外科', '肿瘤', '放疗'],
            ['计划', '方案', '路径', '随访', '观察', '手术', '化疗'],
            3,
        );
        const guidelineRefs = pickFromMessages(
            messagesLocal,
            [],
            ['指南', '共识', '推荐', '循证', '研究'],
            2,
        );
        const nextStep = pickFromMessages(
            messagesLocal,
            ['主持人', '胃肠外科', '肿瘤', '放疗'],
            ['复查', '随访', '安排', '时间', '节点', '协调'],
            2,
        );

        const describeRole = (keyword: string): string => {
            const sentence = findLastByRole(messagesLocal, keyword);
            return sentence || '—';
        };

        return `# 推理过程\n\n## 病例关键节点\n${(d.progressNote || '—').slice(0, 300)}\n\n## 异常检查与结局指标\n${formatList(abnormal)}\n\n## 专科风险焦点\n- 影像学：${describeRole('影像')}\n- 病理：${describeRole('病理')}\n- 放疗：${describeRole('放疗')}\n- 肿瘤内科：${describeRole('肿瘤内科')}\n- 外科评估：${describeRole('外科')}\n\n## 方案对比与管理路径\n${formatList(planHighlights)}\n\n## 指南/循证资料链接\n${formatList(guidelineRefs)}\n\n## 下一步计划\n${formatList(nextStep)}\n`;
    };

    const runDemoFallback = async (fromError = false) => {
        const mockInputs = mode === 'preop' ? MOCK_PREOP_INPUTS : MOCK_DIFFICULT_CASE_INPUTS;
        if (fromError) {
            setNotice('在线生成失败，已切换到离线演示模式。');
            setError(null);
        }
        setGenerationStep('discussing');
        const mock = MOCK_DISCUSSION_MESSAGES[mode];
        let acc: DiscussionMessage[] = [];
        for (const msg of mock) {
            await waitWhilePaused();
            acc = [...acc, msg];
            setDiscussionMessages(acc);
            const delay = computeDelay(msg.content) / speed;
            const start = Date.now();
            while (Date.now() - start < delay) {
                await waitWhilePaused();
                await new Promise(r => setTimeout(r, 60));
            }
        }
        const transcript = mock.map(m => `**${m.role}:**\n${m.content}`).join('\n\n---\n\n');
        setRawTranscript(transcript);
        // 优先尝试线上提炼，其次本地提炼
        try {
            const summary = await summarizeDiscussion(mode, mockInputs, mock);
            setEditedDiscussion(summary);
            try {
                const draft = await generateFinalReportWithFallback(mode, mockInputs, summary, participants);
                const normalized = normalizeFinalMarkdown(draft);
                setDraftRecord(normalized);
                setFinalRecord(normalized);
                setGenerationStep('finished');
                return;
            } catch {}
        } catch {
            setEditedDiscussion(localSummarize(mode, mockInputs, mock));
        }
        setGenerationStep('editing');
    };

    const handleFinalizeRecord = async () => {
        setIsLoading(true);
        setGenerationStep('finalizing');
        setError(null);
        setNotice(null);
        setQcResult(null);
        setDraftRecord('');

        let normalizedDraft = '';
        try {
            const draft = await generateFinalReportWithFallback(mode, inputs, editedDiscussion, participants);
            const normalized = normalizeFinalMarkdown(draft);
            setDraftRecord(normalized);
            setFinalRecord(normalized);
            normalizedDraft = normalized;
            setGenerationStep('finished');

        } catch (e) {
            console.error(e);
            setError('最终文书生成或质控失败，请稍后重试。');
            setGenerationStep('editing');
        } finally {
            setIsLoading(false);
        }

        if (normalizedDraft) {
            try {
                const qc = await runQCAnalysis(normalizedDraft);
                setQcResult(qc);
            } catch (qcError) {
                console.error(qcError);
                setNotice('文书已生成，本地未能完成AI质控，请人工快速复核或稍后重试。');
            }
        }
    };
    
    const handleFillAndDemo = async () => {
        // Reset previous results but keep any user inputs
        resetGenerationState(false);
        const mockInputs = mode === 'preop' ? MOCK_PREOP_INPUTS : MOCK_DIFFICULT_CASE_INPUTS;
        setInputs(mockInputs);
        setGenerationStep('discussing');

        // Stream mock messages one-by-one with animation delays
        const mock = MOCK_DISCUSSION_MESSAGES[mode];
        let acc: DiscussionMessage[] = [];
        for (const msg of mock) {
            await waitWhilePaused();
            acc = [...acc, msg];
            setDiscussionMessages(acc);
            const delay = computeDelay(msg.content) / speed;
            const start = Date.now();
            while (Date.now() - start < delay) {
                await waitWhilePaused();
                await new Promise(r => setTimeout(r, 60));
            }
        }

        const transcript = mock
            .map(m => `**${m.role}:**\n${m.content}`)
            .join('\n\n---\n\n');
        setRawTranscript(transcript);
        // 直接使用完整 Mock 文书，保证演示阶段“标准格式”完整可读
        const mockFinal = mode === 'preop' ? MOCK_PREOP_FINAL_MD : MOCK_MDT_FINAL_MD;
        const normalized = normalizeFinalMarkdown(mockFinal);
        setEditedDiscussion(normalized);
        setDraftRecord(normalized);
        setFinalRecord(normalized);
        setGenerationStep('finished');
    };

    const isGenerateDisabled = useMemo(() => {
        if (mode === 'preop') {
            const { progressNote, preopSummary, surgeryName } = inputs;
            return !progressNote || !preopSummary || !surgeryName;
        } else {
            const { progressNote, progressSummary } = inputs;
            return !progressNote || !progressSummary;
        }
    }, [inputs, mode]);

    const renderInputs = () => {
        switch (mode) {
            case 'preop':
                return (
                    <>
                        <div>
                            <label className="text-sm font-semibold text-gray-700">首次病程记录（原文）</label>
                            <textarea value={inputs.progressNote || ''} onChange={e => handleInputChange('progressNote', e.target.value)} placeholder="粘贴完整首次病程记录，建议包含主诉、现病史、查体、辅助检查等要点。" rows={8} className="w-full mt-2 p-3.5 border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60 focus:border-brand-blue text-base placeholder:text-gray-400 resize-y" />
                        </div>
                        <div>
                            <label className="text-sm font-semibold text-gray-700">术前检查及化验结果（原文）</label>
                            <textarea value={inputs.preopSummary || ''} onChange={e => handleInputChange('preopSummary', e.target.value)} placeholder="粘贴关键术前检查与化验结果，建议包含影像、实验室、功能评估及疑似危险信号。" rows={8} className="w-full mt-2 p-3.5 border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60 focus:border-brand-blue text-base placeholder:text-gray-400 resize-y" />
                        </div>
                        <div>
                            <label className="text-sm font-semibold text-gray-700">拟行术式</label>
                            <input type="text" value={inputs.surgeryName || ''} onChange={e => handleInputChange('surgeryName', e.target.value)} placeholder="例如：神经内镜下经鼻蝶入路垂体腺瘤切除术" className="w-full mt-2 p-3.5 border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60 focus:border-brand-blue text-base placeholder:text-gray-400" />
                        </div>
                    </>
                );
            case 'difficult_case':
                return (
                    <>
                        <div>
                            <label className="text-sm font-semibold text-gray-700">首次病程记录（原文）</label>
                            <textarea value={inputs.progressNote || ''} onChange={e => handleInputChange('progressNote', e.target.value)} placeholder="粘贴完整首次病程记录，建议包含现病史、相关检查与初步评估等。" rows={8} className="w-full mt-2 p-3.5 border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60 focus:border-brand-blue text-base placeholder:text-gray-400 resize-y" />
                        </div>
                        <div>
                            <label className="text-sm font-semibold text-gray-700">病程小结（原文）</label>
                            <textarea value={inputs.progressSummary || ''} onChange={e => handleInputChange('progressSummary', e.target.value)} placeholder="粘贴治疗经过与评估结果，建议包含影像/病理/疗效评估要点。" rows={8} className="w-full mt-2 p-3.5 border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60 focus:border-brand-blue text-base placeholder:text-gray-400 resize-y" />
                        </div>
                    </>
                );
        }
    };

    return (
        <div className={layoutClasses}>
            {/* --- Left Panel: Input & Controls --- */}
            {!isDiscussionFull && (
            <div className="bg-white rounded-lg shadow-md border border-gray-200 p-6 flex flex-col min-h-0">
                <div className="flex justify-between items-start mb-6">
                    <div>
                        <h2 className="text-xl font-bold text-gray-800">{config.title}</h2>
                        <p className="text-sm text-gray-500">{config.description}</p>
                    </div>
                     <button
                        onClick={handleFillAndDemo}
                        className="flex-shrink-0 flex items-center text-sm bg-blue-50 text-brand-blue hover:bg-blue-100 font-semibold py-1.5 px-3 rounded-md transition-colors"
                        title="一键填充并演示讨论过程"
                    >
                        <Icon name="fileSignature" className="h-4 w-4 mr-1.5" />
                        示例演示
                    </button>
                </div>
                
                <div className="flex-1 overflow-y-auto pr-2 space-y-4 min-h-0">
                    {renderInputs()}
                    <ParticipantsEditor participants={participants} setParticipants={setParticipants} />
                </div>
                
                <div className="pt-4 mt-auto">
                    {error && <p className="text-danger text-sm text-center mb-2">{error}</p>}
                    {notice && !error && <p className="text-sm text-center mb-2 text-brand-blue">{notice}</p>}
                    <button
                        onClick={handleGenerateDiscussion}
                        disabled={isGenerateDisabled || isLoading}
                        className="w-full flex items-center justify-center bg-brand-green text-white font-semibold py-3.5 px-6 rounded-xl hover:bg-green-600 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors text-lg shadow-md"
                    >
                         {isLoading && generationStep === 'discussing' ? <Icon name="loader" className="h-6 w-6 mr-3 animate-spin" /> : <Icon name="sparkles" className="h-6 w-6 mr-3" />}
                        开始讨论
                    </button>
                </div>
            </div>
            )}

            {/* --- Right Panel: Live Preview --- */}
            <div
              className={`${isDiscussionFull ? 'lg:col-span-1' : ''} bg-white rounded-lg shadow-md border border-gray-200 ${isDiscussionFull ? 'p-0' : 'p-1'} h-full flex flex-col min-h-0`}
            >
                <div className={`${isDiscussionFull ? 'p-3' : 'p-5 pb-0'} flex justify-between items-center`}>
                    <h2 className="text-xl font-bold text-gray-800">
                        {generationStep === 'idle' && '推理待启动'}
                        {generationStep === 'discussing' && '讨论区'}
                        {generationStep === 'editing' && '推理过程'}
                        {generationStep === 'finalizing' && '推理过程 / 生成术前讨论记录...'}
                        {generationStep === 'finished' && '推理过程'}
                    </h2>
                     {generationStep !== 'idle' && (
                        <button onClick={() => resetGenerationState(true)} className="text-sm text-gray-500 hover:text-brand-blue font-semibold">
                            重置
                        </button>
                    )}
                </div>
                <div className={`flex-1 bg-gray-50 border-t rounded-b-lg overflow-hidden ${isDiscussionFull ? 'mt-0' : 'mt-4'} min-h-0 flex flex-col`}>
                    {(generationStep === 'discussing') && (
                        <div className="px-4 py-2 bg-white border-b flex items-center space-x-3">
                            <button onClick={() => setPaused(p => !p)} className="text-sm px-3 py-1.5 rounded-md border hover:bg-gray-50 flex items-center">
                                <Icon name={paused ? 'play' as any : 'loader'} className={`h-4 w-4 mr-2 ${paused ? '' : 'animate-spin'}`} />
                                {paused ? '继续' : '暂停'}
                            </button>
                            <label className="text-sm text-gray-600">倍速</label>
                            <select value={speed} onChange={e => setSpeed(Number(e.target.value) as any)} className="text-sm border rounded px-2 py-1">
                                <option value={0.5}>0.5x</option>
                                <option value={0.75}>0.75x</option>
                                <option value={1}>1x</option>
                                <option value={1.5}>1.5x</option>
                                <option value={2}>2x</option>
                            </select>
                        </div>
                    )}
                    {generationStep === 'idle' && <IdlePlaceholder />}
                    {(generationStep === 'discussing' || generationStep === 'finalizing' || generationStep === 'editing' || generationStep === 'finished') && (
                        <DiscussionView 
                            mode={mode}
                            messages={discussionMessages} 
                            editedContent={editedDiscussion}
                            onEdit={setEditedDiscussion}
                            onGenerateRecord={handleFinalizeRecord}
                            step={generationStep}
                            isLoading={isLoading}
                            showEvidence={showEvidence}
                            toggleEvidence={() => setShowEvidence(s => !s)}
                            inputs={inputs}
                            rawTranscript={rawTranscript}
                            recordContent={finalRecord || draftRecord}
                            qcResult={qcResult}
                        />
                    )}
                </div>
            </div>
        </div>
    );
};


// --- Right Panel Sub-Components ---

const IdlePlaceholder = () => (
    <div className="flex flex-col items-center justify-center h-full text-center text-gray-500 p-4">
         <Icon name="fileText" className="h-16 w-16 mb-4 text-gray-300" />
        <h3 className="font-bold text-lg">等待生成</h3>
        <p className="max-w-xs">在左侧面板完成信息填写并启动讨论后，这里将逐步呈现结构化的医疗推理过程。</p>
    </div>
);

const MarkdownEditor: React.FC<{ value: string; onChange: (value: string) => void; disabled?: boolean }> = ({ value, onChange, disabled = false }) => {
    const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
    const renderedHtml = useMemo(() => ({ __html: marked.parse(value) as string }), [value]);

    return (
        <div className="border border-gray-300 rounded-md h-full flex flex-col bg-white">
            <div className="flex border-b bg-gray-50 rounded-t-md">
                <button 
                    onClick={() => setViewMode('edit')}
                    disabled={disabled}
                    className={`px-4 py-2 text-sm font-semibold ${viewMode === 'edit' ? 'text-brand-blue border-b-2 border-brand-blue bg-white' : 'text-gray-500'}`}
                >
                    编辑
                </button>
                <button 
                    onClick={() => setViewMode('preview')}
                    disabled={disabled}
                    className={`px-4 py-2 text-sm font-semibold ${viewMode === 'preview' ? 'text-brand-blue border-b-2 border-brand-blue bg-white' : 'text-gray-500'}`}
                >
                    预览
                </button>
            </div>
            <div className="flex-1 overflow-y-auto">
                {viewMode === 'edit' ? (
                    <textarea 
                        value={value} 
                        onChange={e => onChange(e.target.value)} 
                        disabled={disabled}
                        className="w-full h-full p-4 resize-none border-0 focus:outline-none text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                    />
                ) : (
                    <div className="p-4 prose" dangerouslySetInnerHTML={renderedHtml} />
                )}
            </div>
        </div>
    );
}

const DiscussionMessageBubble = React.forwardRef<HTMLDivElement, { message: DiscussionMessage }>(({ message }, ref) => {
    const renderedHtml = useMemo(() => ({ __html: marked.parse(message.content) as string }), [message.content]);
    const isHost = message.align === 'right';
    
    return (
        <div ref={ref} className={`flex items-end gap-2 ${isHost ? 'justify-end' : 'justify-start'} w-full`}>
            <div className={`flex-shrink-0 h-9 w-9 rounded-full flex items-center justify-center font-bold text-white ${isHost ? 'order-2' : 'order-1'} ${message.color}`}>
                {message.role.charAt(0)}
            </div>
            <div className={`max-w-[84%] p-3 rounded-lg ${isHost ? 'order-1 bg-gradient-to-r from-blue-600 to-blue-500 text-white ring-1 ring-blue-300/40 shadow-lg' : 'order-2 bg-white border shadow-sm'}`}>
                 <div className={`text-[11px] font-semibold uppercase tracking-wider mb-1 ${isHost ? 'text-blue-100' : 'text-gray-600'}`}>{message.role}</div>
                 <div className={`${isHost ? 'text-[15px] md:text-[16px]' : ''} prose prose-sm text-inherit leading-relaxed whitespace-pre-wrap break-words`} dangerouslySetInnerHTML={renderedHtml} />
            </div>
        </div>
    )
});

const DiscussionView: React.FC<{
    mode: TemplateType;
    messages: DiscussionMessage[];
    editedContent: string;
    onEdit: (c: string) => void;
    onGenerateRecord: () => void; 
    step: GenerationStep;
    isLoading: boolean;
    showEvidence: boolean;
    toggleEvidence: () => void;
    inputs: Partial<PreopInputs & DifficultCaseInputs>;
    rawTranscript: string;
    recordContent: string;
    qcResult: ComplexQCResult | null;
}> = ({ mode, messages, editedContent, onEdit, onGenerateRecord, step, isLoading, showEvidence, toggleEvidence, inputs, rawTranscript, recordContent, qcResult }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const messageRefs = useRef<Map<string, React.RefObject<HTMLDivElement>>>(new Map());

    messages.forEach((_, index) => {
        if (!messageRefs.current.has(String(index))) {
            messageRefs.current.set(String(index), createRef<HTMLDivElement>());
        }
    });

    useEffect(() => {
        if (containerRef.current) {
            containerRef.current.scrollTo({ top: containerRef.current.scrollHeight, behavior: 'smooth' });
        }
    }, [messages]);

    const showEditor = step === 'editing' || step === 'finalizing' || step === 'finished';
    const buttonLabel = mode === 'preop' ? '一键生成术前讨论记录' : '一键生成 MDT 讨论记录';

    return (
        <div className="flex flex-col h-full p-4 min-h-0">
            {step === 'discussing' && (
              <div ref={containerRef} className="flex-1 overflow-y-auto pr-2 py-2 min-h-0 h-full">
                  <TransitionGroup component="div" className="flex flex-col space-y-8">
                      {messages.map((msg, index) => (
                          <CSSTransition
                              key={index}
                              nodeRef={messageRefs.current.get(String(index))!}
                              timeout={400}
                              classNames="message"
                          >
                          <DiscussionMessageBubble ref={messageRefs.current.get(String(index))} message={msg} />
                          </CSSTransition>
                      ))}
                  </TransitionGroup>
                  <div className="flex justify-start mt-4">
                      <div className="flex items-center space-x-1 p-3 rounded-lg bg-gray-200 typing-indicator">
                          <span className="h-2 w-2 bg-gray-600 rounded-full"></span>
                          <span className="h-2 w-2 bg-gray-600 rounded-full"></span>
                          <span className="h-2 w-2 bg-gray-600 rounded-full"></span>
                      </div>
                  </div>
              </div>
            )}

            {showEditor && (
                <div className="flex flex-col h-full space-y-4">
                    <div className="flex-1 min-h-0">
                        <div className="flex items-center justify-between mb-2">
                          <div>
                              <p className="text-sm text-gray-700 font-semibold">推理过程（可编辑）</p>
                              <p className="text-xs text-gray-500">重点识别异常检查结果、术前危险因素、手术风险点与参考指南。</p>
                          </div>
                          <div className="flex items-center space-x-2">
                              <details className="text-xs">
                                <summary className="cursor-pointer select-none">查看原始讨论记录</summary>
                                <div className="mt-2 max-h-48 overflow-y-auto bg-gray-50 border rounded p-2 text-xs whitespace-pre-wrap">
                                    {rawTranscript || '（无原始讨论记录）'}
                                </div>
                              </details>
                              <button onClick={toggleEvidence} className="text-xs px-2 py-1 rounded-md border hover:bg-gray-50">{showEvidence ? '隐藏证据面板' : '显示证据面板'}</button>
                          </div>
                        </div>
                        <MarkdownEditor value={editedContent} onChange={onEdit} disabled={step === 'finalizing'} />
                    </div>
                    {showEvidence && (
                        <EvidencePanel inputs={inputs} />
                    )}
                    <div className="space-y-3 flex-shrink-0">
                        <button
                            onClick={onGenerateRecord}
                            disabled={isLoading}
                            className="w-full flex items-center justify-center bg-brand-blue text-white font-bold py-3 px-6 rounded-lg hover:bg-blue-600 disabled:bg-gray-300 transition-colors text-lg"
                        >
                            {isLoading && step === 'finalizing' ? <Icon name="loader" className="h-6 w-6 mr-3 animate-spin" /> : <Icon name="sparkles" className="h-6 w-6 mr-3" />}
                            {buttonLabel}
                        </button>
                        <RecordTemplatePreview record={recordContent} mode={mode} />
                        {qcResult && <InlineQualityPanel result={qcResult} />}
                    </div>
                </div>
            )}
        </div>
    );
};

const SEVERITY_DETAILS: Record<FindingSeverity, { color: string; icon: any; bg: string; }> = {
    [FindingSeverity.CRITICAL]: { color: 'text-red-700', icon: 'xCircle', bg: 'bg-red-100' },
    [FindingSeverity.MAJOR]: { color: 'text-yellow-700', icon: 'alertTriangle', bg: 'bg-yellow-100' },
    [FindingSeverity.SUGGESTION]: { color: 'text-blue-700', icon: 'edit', bg: 'bg-blue-100' },
};

const InlineQualityPanel: React.FC<{ result: ComplexQCResult }> = ({ result }) => (
    <div className="bg-white border rounded-lg p-3 space-y-2">
        <div className="flex items-center justify-between">
            <h4 className="font-semibold text-sm text-gray-700">AI 质控建议</h4>
            <div className="text-right">
                <p className="text-lg font-bold text-brand-blue leading-none">
                    {result.overallScore}
                    <span className="text-xs text-gray-500"> / 100</span>
                </p>
            </div>
        </div>
        <p className="text-sm text-gray-600 leading-relaxed">{result.summary}</p>
        <details className="text-xs bg-gray-50 border border-dashed border-gray-200 rounded-md p-2">
            <summary className="cursor-pointer font-semibold text-gray-700">展开查看发现 ({result.findings.length})</summary>
            <div className="mt-2 space-y-2">
                {result.findings.length > 0 ? result.findings.map(finding => (
                    <div key={finding.id} className="bg-white border rounded-md p-2 shadow-sm space-y-1">
                        <div className="flex items-center text-[11px] font-semibold">
                            <span className={`px-2 py-0.5 rounded-full ${SEVERITY_DETAILS[finding.severity].bg} ${SEVERITY_DETAILS[finding.severity].color}`}>
                                {finding.severity}
                            </span>
                            <span className="ml-2 text-gray-500">{finding.category}</span>
                        </div>
                        <p className="text-sm text-gray-800 font-semibold">{finding.issue}</p>
                        <p className="text-xs text-green-700 bg-green-50 rounded px-2 py-1 leading-relaxed">
                            <span className="font-semibold">建议：</span>
                            {finding.suggestion}
                        </p>
                    </div>
                )) : <p className="text-center text-gray-500 py-2">AI 质控完成，未发现明显问题。</p>}
            </div>
        </details>
    </div>
);


// --- Participants Editor ---
const ParticipantsEditor: React.FC<{ participants: Attendee[]; setParticipants: (p: Attendee[]) => void; }> = ({ participants, setParticipants }) => {
    const [draft, setDraft] = useState<Partial<Attendee>>({ role: Role.SURGEON as any });

    const add = () => {
        if (!draft.name || !draft.department || !draft.title || !draft.role) return;
        const newItem: Attendee = {
            userId: String(Date.now()),
            name: draft.name!,
            department: draft.department!,
            title: draft.title!,
            role: draft.role as Role,
        };
        setParticipants([...participants, newItem]);
        setDraft({ role: draft.role });
    };
    const remove = (id: string) => setParticipants(participants.filter(p => p.userId !== id));

    return (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
            <h4 className="font-semibold text-gray-800 text-sm mb-2">参与人员</h4>
            <div className="space-y-2 max-h-40 overflow-y-auto">
                {participants.map(p => (
                    <div key={p.userId} className="flex items-center justify-between text-sm bg-white rounded border px-2 py-1">
                        <div className="truncate"><span className="font-semibold mr-1">{p.name}</span>{p.department}·{p.title}·{p.role}</div>
                        <button onClick={() => remove(p.userId)} className="text-xs text-red-600 hover:underline">移除</button>
                    </div>
                ))}
                {participants.length === 0 && <p className="text-xs text-gray-500">尚未添加参与人员</p>}
            </div>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                <input placeholder="姓名" className="border rounded px-2 py-1 text-sm col-span-1 w-full" value={draft.name||''} onChange={e=>setDraft({...draft, name: e.target.value})} />
                <input placeholder="科室" className="border rounded px-2 py-1 text-sm col-span-1 w-full" value={draft.department||''} onChange={e=>setDraft({...draft, department: e.target.value})} />
                <input placeholder="职称" className="border rounded px-2 py-1 text-sm col-span-1 w-full" value={draft.title||''} onChange={e=>setDraft({...draft, title: e.target.value})} />
                <select className="border rounded px-2 py-1 text-sm col-span-1 w-full sm:col-span-2 lg:col-span-1" value={draft.role as any} onChange={e=>setDraft({...draft, role: e.target.value as Role})}>
                    {Object.values(Role).map(r => <option key={r} value={r}>{r}</option>)}
                </select>
                <button onClick={add} className="text-sm bg-white border rounded px-2 py-1 hover:bg-gray-50 sm:col-span-2 lg:col-span-1">添加</button>
            </div>
        </div>
    );
}

// --- Evidence Panel ---
const EvidencePanel: React.FC<{ inputs: Partial<PreopInputs & DifficultCaseInputs> }> = ({ inputs }) => {
    const [tab, setTab] = useState<'progress' | 'summary'>('progress');
    const text = tab === 'progress' ? (inputs.progressNote || '') : ((inputs as any).preopSummary || (inputs as any).progressSummary || '');

    const copy = async () => {
        try { await navigator.clipboard.writeText(text); } catch {}
    };
    return (
        <div className="bg-white border rounded-lg p-3">
            <div className="flex items-center justify-between mb-2">
                <div className="space-x-2">
                    <button onClick={() => setTab('progress')} className={`text-xs px-2 py-1 rounded ${tab==='progress'?'bg-blue-50 text-brand-blue border border-blue-200':'border'} `}>首次病程记录</button>
                    <button onClick={() => setTab('summary')} className={`text-xs px-2 py-1 rounded ${tab==='summary'?'bg-blue-50 text-brand-blue border border-blue-200':'border'} `}>{(inputs as any).preopSummary ? '术前检查及化验结果' : '病程小结'}</button>
                </div>
                <button onClick={copy} className="text-xs px-2 py-1 border rounded hover:bg-gray-50">复制全文</button>
            </div>
            <div className="max-h-48 overflow-y-auto whitespace-pre-wrap text-sm text-gray-700 bg-gray-50 border rounded p-2">{text || '（无内容）'}</div>
        </div>
    );
}

const RecordTemplatePreview: React.FC<{ record: string; mode: TemplateType }> = ({ record, mode }) => {
    const rendered = useMemo(() => ({ __html: marked.parse(record || '') as string }), [record]);
    const copy = async () => {
        if (!record) return;
        try { await navigator.clipboard.writeText(record); } catch {}
    };
    const title = mode === 'preop' ? '术前讨论记录模版预览' : 'MDT 讨论记录模版预览';
    return (
        <div className="bg-white border rounded-lg p-3">
            <div className="flex items-center justify-between mb-2">
                <h4 className="font-semibold text-sm text-gray-700">{title}</h4>
                {record && <button onClick={copy} className="text-xs px-2 py-1 border rounded hover:bg-gray-50">复制 Markdown</button>}
            </div>
            {record ? (
                <div className="max-h-64 overflow-y-auto prose prose-sm max-w-full" dangerouslySetInnerHTML={rendered} />
            ) : (
                <p className="text-xs text-gray-500">点击上方按钮后将在此处展示最新模版内容。</p>
            )}
        </div>
    );
};
