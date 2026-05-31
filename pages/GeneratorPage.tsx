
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
import { bus, emitScrollToLatest } from '../lib/events';
import { exportMarkdown, exportJSON, exportWordFromHtml, printHtml } from '../lib/export';
import { MOCK_PREOP_FINAL_MD, MOCK_MDT_FINAL_MD } from '../mockFinalDocs';
import { SectionCard } from '../components/common/SectionCard';
import { buildReasoningBlueprint, ReasoningBlueprint } from '../lib/reasoningTemplates';
import { DEPARTMENT_DICTIONARY, DepartmentDictionaryItem } from '../data';
import { useCaseMetadata } from '../lib/caseMetadata';
import { RiskSummaryCard } from '../components/common/RiskSummaryCard';
import { assessRiskLevel, RiskAssessment } from '../lib/riskAssessment';

const escapeHtml = (value: string): string =>
    value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

const renderSafeMarkdown = (value: string): string => {
    const renderer = new marked.Renderer();
    renderer.html = ({ text }) => escapeHtml(text);
    return marked.parse(value || '', { renderer }) as string;
};


// --- Type Definitions ---
type TemplateType = 'preop' | 'difficult_case';
type GenerationStep = 'idle' | 'discussing' | 'editing' | 'finalizing' | 'qc_running' | 'qc_review' | 'finished';
type ReasoningViewMode = 'concise' | 'detailed';

interface PageProps {
    mode: TemplateType;
}

// --- Page Configuration ---
const PAGE_CONFIG: Record<TemplateType, {
    kicker: string;
    title: string;
    description: string;
    proofPoints: string[];
    stages: string[];
    actionLabel: string;
    outputLabel: string;
}> = {
    preop: {
        kicker: '围术期管理',
        title: '围手术期手术风险评估',
        description: '围绕 4 级手术患者录入关键病历指标，系统自动完成风险判定，并同步输出讨论纪要与归档文书。',
        proofPoints: [
            '关键指标录入后，系统即时量化风险等级并给出触发依据。',
            '风险关注点、围术期干预和主持总结会被沉淀成汇报摘要。',
            '讨论过程、归档文书与导出动作收束为一条完整演示链路。',
        ],
        stages: ['关键资料录入', '风险量化分级', '多角色讨论生成', '归档文书输出'],
        actionLabel: '启动风险评估与讨论生成',
        outputLabel: '术前讨论记录',
    },
    difficult_case: {
        kicker: '多学科协同',
        title: 'MDT 共识与方案生成',
        description: '聚焦疑难病例阶段性评估，展示多学科意见汇聚、方案比选与主持结论沉淀能力。',
        proofPoints: [
            '系统按专科角色组织观点，突出影像、病理、外科和内科意见协同。',
            '对关键疗效节点、风险因素与后续路径进行结构化提炼。',
            '输出可直接汇报和归档的 MDT 讨论记录，缩短会前准备时间。',
        ],
        stages: ['病例节点梳理', '专科观点组织', '共识结论生成', 'MDT 文书归档'],
        actionLabel: '启动 MDT 共识生成',
        outputLabel: 'MDT 讨论记录',
    }
};

const MODE_CHEATSHEET: Record<TemplateType, { badge: string; summary: string; bullets: string[] }> = {
    preop: {
        badge: '本页证明能力',
        summary: '围绕 4 级手术患者，把“关键指标录入→风险量化→讨论生成→归档输出”压缩为一条可展示的闭环。',
        bullets: [
            '演示输入：病历摘要、检查检验结果、拟行术式与讨论阵容。',
            '演示重点：系统自动输出低 / 中 / 高风险等级与重点干预因素。',
            '演示结论：同步沉淀推理摘要、讨论纪要与术前讨论记录。',
        ]
    },
    difficult_case: {
        badge: '本页证明能力',
        summary: '围绕疑难病例，把“病例关键节点→多学科意见→共识路径→归档文书”组织成可汇报的 MDT 过程。',
        bullets: [
            '演示输入：首次病程、阶段性疗效评估、最新影像或病理更新。',
            '演示重点：按专科组织观点，突出方案取舍和主持人共识结论。',
            '演示结论：一键生成可归档的 MDT 讨论记录与后续路径摘要。',
        ]
    }
};

const enforceObjectiveTone = (text: string): string => {
    if (!text) return text;
    const replacements: Array<[RegExp, string]> = [
        [/我们科/g, '本科室'],
        [/我们组/g, '本团队'],
        [/我们/g, '本团队'],
        [/本人/g, '该医师'],
        [/我科/g, '本科室'],
        [/我院/g, '本院'],
    ];
    let sanitized = replacements.reduce((acc, [pattern, replacement]) => acc.replace(pattern, replacement), text);
    sanitized = sanitized.replace(/(^|[\s，。；、])我(?!们)/g, '$1本专科');
    sanitized = sanitized.replace(/本专科团队/g, '本团队');
    return sanitized;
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
    const [reasoningMode, setReasoningMode] = useState<ReasoningViewMode>('concise');
    const [customDepartments, setCustomDepartments] = useState<string[]>([]);
    const {
        caseNumber: globalCaseNumber,
        setCaseNumber: setGlobalCaseNumber,
        ensureCaseNumber,
        resetCaseNumber: resetGlobalCaseNumber,
    } = useCaseMetadata();
    const blueprint = useMemo<ReasoningBlueprint>(() => buildReasoningBlueprint(mode, inputs), [mode, inputs]);
    const riskAssessment = useMemo<RiskAssessment>(() => assessRiskLevel(inputs), [inputs]);
    const filledFieldCount = useMemo(() => {
        const values = [
            inputs.caseNumber,
            inputs.progressNote,
            (inputs as PreopInputs).preopSummary,
            (inputs as DifficultCaseInputs).progressSummary,
            inputs.surgeryName,
            (inputs as any).physicianDepartment,
            (inputs as any).physicianName,
            (inputs as any).physicianTitle,
        ];
        return values.filter(value => String(value || '').trim().length > 0).length;
    }, [inputs]);
    const registerCustomDepartment = React.useCallback((dept: string) => {
        const normalized = (dept || '').trim();
        if (!normalized) return;
        setCustomDepartments(prev => (prev.includes(normalized) ? prev : [...prev, normalized]));
    }, []);
    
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

    useEffect(() => {
        ensureCaseNumber();
    }, [ensureCaseNumber]);

    const currentCaseNumber = inputs.caseNumber || '';

    useEffect(() => {
        if (globalCaseNumber && currentCaseNumber !== globalCaseNumber) {
            setInputs(prev => ({ ...prev, caseNumber: globalCaseNumber }));
        }
    }, [globalCaseNumber, currentCaseNumber]);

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
        out = enforceObjectiveTone(out);
        return out;
    };
    const isDiscussionFull = generationStep === 'discussing';

    const layoutClasses = useMemo(() => {
        const classes = [
            'grid grid-cols-1 gap-5',
            'min-h-0',
            'lg:grid-rows-[minmax(0,1fr)]',
            'overflow-visible lg:overflow-hidden'
        ];

        if (isDiscussionFull) {
            classes.push('lg:grid-cols-1', 'lg:gap-0');
        } else {
            classes.push('lg:grid-cols-[minmax(360px,420px)_minmax(0,1fr)]', 'lg:gap-6');
        }

        return classes.join(' ');
    }, [isDiscussionFull]);

    const handleInputChange = (field: keyof (PreopInputs & DifficultCaseInputs), value: string) => {
        setInputs(prev => ({ ...prev, [field]: value }));
    };

    const handleCaseNumberInput = (value: string) => {
        handleInputChange('caseNumber', value);
        setGlobalCaseNumber(value);
    };
    
    const resetGenerationState = (clearInputs = false) => {
        if (clearInputs) {
            setInputs({});
            resetGlobalCaseNumber();
            ensureCaseNumber();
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
            const html = renderSafeMarkdown(md);
            exportWordFromHtml(`<div class="prose">${html}</div>`, `${mode}-record.docx`);
        };
        const onPDF = () => {
            const md = finalRecord || draftRecord || editedDiscussion;
            if (!md) return;
            const html = renderSafeMarkdown(md);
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

    useEffect(() => {
        if (discussionMessages.length) {
            emitScrollToLatest();
        }
    }, [discussionMessages.length]);

    useEffect(() => {
        if (['discussing', 'editing', 'finalizing', 'finished'].includes(generationStep)) {
            emitScrollToLatest();
        }
    }, [generationStep]);

    useEffect(() => {
        if (finalRecord || draftRecord) {
            emitScrollToLatest();
        }
    }, [finalRecord, draftRecord]);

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
            setEditedDiscussion(enforceObjectiveTone(summary));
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

            const summaryText = `# 推理过程\n\n## 患者概况\n${(i.progressNote || '—').slice(0, 300)}\n\n## 异常检查结果识别\n${formatList(abnormal)}\n\n## 术前危险因素分析及管理方案\n${formatList(riskFactors)}\n\n## 手术风险点讨论\n${formatList(surgeryRisks)}\n\n## 指南与资料建议\n${formatList(guidelineRefs)}\n\n## 综合结论\n- 拟行术式：${i.surgeryName || '—'}\n- 术前准备与随访要点：${planSentence}\n- 主持人总结：${hostSummary}`;
            return enforceObjectiveTone(summaryText);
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

        const summaryText = `# 推理过程\n\n## 病例关键节点\n${(d.progressNote || '—').slice(0, 300)}\n\n## 异常检查与结局指标\n${formatList(abnormal)}\n\n## 专科风险焦点\n- 影像学：${describeRole('影像')}\n- 病理：${describeRole('病理')}\n- 放疗：${describeRole('放疗')}\n- 肿瘤内科：${describeRole('肿瘤内科')}\n- 外科评估：${describeRole('外科')}\n\n## 方案对比与管理路径\n${formatList(planHighlights)}\n\n## 指南/循证资料链接\n${formatList(guidelineRefs)}\n\n## 下一步计划\n${formatList(nextStep)}\n`;
        return enforceObjectiveTone(summaryText);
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
            setEditedDiscussion(enforceObjectiveTone(summary));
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
        if (mockInputs.caseNumber) {
            setGlobalCaseNumber(mockInputs.caseNumber);
        } else {
            ensureCaseNumber();
        }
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

    const heroHighlights = useMemo(() => {
        if (mode === 'preop') {
            return [
                {
                    label: '当前风险',
                    value: riskAssessment.ready ? `${riskAssessment.level}级` : '待评估',
                    helper: riskAssessment.summary,
                    valueClassName: riskAssessment.ready
                        ? (riskAssessment.level === '高' ? 'text-red-600' : riskAssessment.level === '中' ? 'text-amber-600' : 'text-emerald-600')
                        : 'text-gray-500',
                },
                {
                    label: '已录入字段',
                    value: `${filledFieldCount}`,
                    helper: '病例摘要、检查检验、术式和讨论阵容越完整，风险量化越有说服力。',
                    valueClassName: '',
                },
                {
                    label: '归档输出',
                    value: config.outputLabel,
                    helper: '讨论完成后即可生成可导出的正式归档版本。',
                    valueClassName: 'text-[1.3rem] leading-tight',
                },
            ];
        }

        const completedRoles = participants.length ? `${participants.length}人` : '待补充';
        const summaryReady = (inputs as DifficultCaseInputs).progressSummary?.trim() ? '已录入' : '待录入';
        return [
            {
                label: '讨论阵容',
                value: completedRoles,
                helper: '用于展示影像、病理、外科和内科等多专科协同过程。',
                valueClassName: '',
            },
            {
                label: '病例节点',
                value: summaryReady,
                helper: '阶段性疗效评估与影像 / 病理更新，是形成 MDT 共识的关键依据。',
                valueClassName: summaryReady === '已录入' ? 'text-emerald-600' : 'text-gray-500',
            },
            {
                label: '归档输出',
                value: config.outputLabel,
                helper: '主持结论与后续路径会同步沉淀为可汇报文书。',
                valueClassName: 'text-[1.3rem] leading-tight',
            },
        ];
    }, [config.outputLabel, filledFieldCount, inputs, mode, participants.length, riskAssessment]);

    const heroProofs = mode === 'preop'
        ? ['低 / 中 / 高风险等级自动量化', '围术期干预与主持总结同步沉淀']
        : ['多学科观点按角色顺序组织', '共识路径与主持结论直接归档'];

    const renderInputs = () => {
        if (mode === 'preop') {
            return (
                <>
                    <SectionCard
                        step={1}
                        title="病历摘要"
                        source="病例资料（人工录入）"
                        description="录入本次讨论所依据的病史、查体和关键检查摘要。"
                        defaultOpen
                        collapsible
                    >
                        <textarea
                            value={inputs.progressNote || ''}
                            onChange={e => handleInputChange('progressNote', e.target.value)}
                            placeholder="建议包含主诉、现病史、查体、诊断依据及异常检查要点。"
                            rows={8}
                            className="w-full p-3.5 border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60 focus:border-brand-blue text-base placeholder:text-gray-400 resize-y transition-smooth backdrop-blur-sm"
                        />
                    </SectionCard>
                    <SectionCard
                        step={2}
                        title="检查检验与术式"
                        source="关键指标（人工录入）"
                        description="汇总影像学、检验、功能评估和拟行术式，用于风险量化。"
                        defaultOpen
                        collapsible
                    >
                        <div className="space-y-4">
                            <textarea
                                value={inputs.preopSummary || ''}
                                onChange={e => handleInputChange('preopSummary', e.target.value)}
                                placeholder="至少涵盖影像学、检验、功能评估及需重点预警的异常指标。"
                                rows={8}
                                className="w-full p-3.5 border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60 focus:border-brand-blue text-base placeholder:text-gray-400 resize-y"
                            />
                            <div>
                                <label className="text-sm font-semibold text-gray-700">拟行术式 / 手术方案</label>
                                <input
                                    type="text"
                                    value={inputs.surgeryName || ''}
                                    onChange={e => handleInputChange('surgeryName', e.target.value)}
                                    placeholder="例如：经鼻蝶入路垂体腺瘤切除术"
                                    className="w-full mt-2 p-3.5 border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60 focus:border-brand-blue text-base placeholder:text-gray-400"
                                />
                            </div>
                        </div>
                    </SectionCard>
                </>
            );
        }

        return (
            <>
                <SectionCard
                    step={1}
                    title="病历摘要"
                    source="病例资料（人工录入）"
                    description="录入本次 MDT 讨论所依据的病史与关键检查。"
                    defaultOpen
                    collapsible
                >
                    <textarea
                        value={inputs.progressNote || ''}
                        onChange={e => handleInputChange('progressNote', e.target.value)}
                        placeholder="建议包含现病史、既往治疗经过及关键检验 / 影像节点。"
                        rows={8}
                        className="w-full p-3.5 border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60 focus:border-brand-blue text-base placeholder:text-gray-400 resize-y"
                    />
                </SectionCard>
                <SectionCard
                    step={2}
                    title="阶段性病程与疗效评估"
                    source="关键节点（人工录入）"
                    description="补充病程小结、疗效评估与最新影像 / 病理更新。"
                    defaultOpen
                    collapsible
                >
                    <textarea
                        value={(inputs as DifficultCaseInputs).progressSummary || ''}
                        onChange={e => handleInputChange('progressSummary', e.target.value)}
                        placeholder="粘贴治疗经过、影像 / 病理更新与疗效评估要点。"
                        rows={8}
                        className="w-full p-3.5 border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60 focus:border-brand-blue text-base placeholder:text-gray-400 resize-y"
                    />
                </SectionCard>
            </>
        );
    };

    return (
        <div className="demo-page">
            <section className="demo-page-hero">
                <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0">
                        <span className="demo-page-kicker">{config.kicker}</span>
                        <h1 className="demo-page-title mt-4">{config.title}</h1>
                        <p className="demo-page-summary">{config.description}</p>
                        <div className="mt-4 flex flex-wrap gap-2">
                            {heroProofs.map((item) => (
                                <span key={item} className="inline-flex items-center rounded-full border border-slate-200 bg-white/78 px-3 py-1.5 text-xs font-medium text-slate-600">
                                    {item}
                                </span>
                            ))}
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-slate-400">演示链路</span>
                            {config.stages.map((stage, index) => (
                                <span key={`${mode}-chip-${stage}`} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
                                    <span className="text-slate-400">{String(index + 1).padStart(2, '0')}</span>
                                    <span>{stage}</span>
                                </span>
                            ))}
                        </div>
                    </div>
                    <div className="flex w-full max-w-[540px] flex-col gap-3 xl:items-end">
                        <button
                            onClick={handleFillAndDemo}
                            className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-blue px-5 py-3 text-sm font-semibold text-white shadow-glow-blue transition-smooth hover:bg-blue-600"
                            title="载入演示病例并直接进入生成流程"
                        >
                            <Icon name="sparkles" className="h-4 w-4" />
                            一键进入演示
                        </button>
                        <p className="text-xs text-slate-500 xl:text-right">推荐用于院领导 / 信息科 / 客户汇报场景，60 秒内快速建立系统能力全貌。</p>
                        <div className="grid w-full gap-3 sm:grid-cols-3">
                            {heroHighlights.map((item) => (
                                <div key={item.label} className="demo-stat-card">
                                    <p className="demo-stat-label">{item.label}</p>
                                    <p className={`demo-stat-value ${item.valueClassName}`}>{item.value}</p>
                                    <p className="demo-stat-helper">{item.helper}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            <div className={layoutClasses}>
                {!isDiscussionFull && (
                    <div className="glass rounded-[28px] p-6 flex flex-col min-h-0">
                        <div className="flex justify-between items-start gap-4 mb-5">
                            <div>
                                <div className="text-[11px] font-semibold tracking-[0.24em] text-gray-400 uppercase">演示输入区</div>
                                <h2 className="mt-2 text-xl font-semibold text-gray-800">病例资料与讨论阵容</h2>
                                <p className="mt-1 text-sm leading-6 text-gray-500">先录入病例关键资料，或直接载入演示病例进入完整演示路径。</p>
                            </div>
                            <button
                                onClick={handleFillAndDemo}
                                className="flex-shrink-0 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-4 py-2 text-sm font-semibold text-brand-blue hover:bg-blue-100 transition-colors"
                                title="载入演示病例并填充示例"
                            >
                                <Icon name="fileSignature" className="h-4 w-4" />
                                载入演示病例
                            </button>
                        </div>

                        <ModeCheatsheet mode={mode} />

                        <div className="flex-1 overflow-y-auto pr-2 space-y-4 min-h-0">
                            <SectionCard
                                step={0}
                                title="病例标识"
                                source="基础信息（系统生成）"
                                description="系统默认按院内编号规则自动生成，演示时可替换为指定病例。"
                                defaultOpen
                                collapsible
                            >
                                <label className="text-sm font-semibold text-gray-700">病例号</label>
                                <input
                                    type="text"
                                    value={inputs.caseNumber || ''}
                                    onChange={e => handleCaseNumberInput(e.target.value)}
                                    placeholder="如：HD-20251110-1234（未录入则使用当天自动生成值）"
                                    className="mt-2 w-full rounded-xl border border-gray-300 p-3 text-base shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60"
                                />
                                <p className="mt-2 text-xs leading-5 text-gray-500">默认采用当前日期组合四位序号，可随时覆盖；清空输入后系统会重新生成最新编号。</p>
                            </SectionCard>

                            {renderInputs()}

                            <SectionCard
                                title="主持人与所属科室"
                                source="演示控制项"
                                description="用于生成主持结论、抬头信息和最终归档落款。"
                                defaultOpen
                                collapsible
                            >
                                <div className="space-y-4">
                                    <DepartmentField
                                        label="所属科室"
                                        placeholder="如：普外科，支持拼音首字母检索"
                                        value={(inputs as any).physicianDepartment || ''}
                                        onChange={value => handleInputChange('physicianDepartment', value)}
                                        customDepartments={customDepartments}
                                        onRegisterDepartment={registerCustomDepartment}
                                    />
                                    <div className="grid gap-4 md:grid-cols-2">
                                        <div>
                                            <label className="text-sm font-semibold text-gray-700">主持医师</label>
                                            <input
                                                type="text"
                                                value={(inputs as any).physicianName || ''}
                                                onChange={e => handleInputChange('physicianName', e.target.value)}
                                                placeholder="填写主持人姓名"
                                                className="mt-2 w-full rounded-xl border border-gray-300 p-3 text-base shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-semibold text-gray-700">职称 / 角色</label>
                                            <input
                                                type="text"
                                                value={(inputs as any).physicianTitle || ''}
                                                onChange={e => handleInputChange('physicianTitle', e.target.value)}
                                                placeholder="如：主任医师 / 主持人"
                                                className="mt-2 w-full rounded-xl border border-gray-300 p-3 text-base shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </SectionCard>

                            <SectionCard
                                title="讨论阵容与角色"
                                source="演示控制项"
                                description="用于展示住院、主治、麻醉及多专科参与的完整讨论链路。"
                                defaultOpen
                                collapsible
                            >
                                <ParticipantsEditor
                                    participants={participants}
                                    setParticipants={setParticipants}
                                    customDepartments={customDepartments}
                                    onRegisterDepartment={registerCustomDepartment}
                                />
                            </SectionCard>
                        </div>

                        <div className="pt-4 mt-auto">
                            {error && <p className="text-danger text-sm text-center mb-2">{error}</p>}
                            {notice && !error && <p className="text-sm text-center mb-2 text-brand-blue">{notice}</p>}
                            <button
                                onClick={handleGenerateDiscussion}
                                disabled={isGenerateDisabled || isLoading}
                                className="w-full flex items-center justify-center bg-brand-green text-white font-semibold py-4 px-6 rounded-2xl hover:bg-green-600 disabled:bg-gray-300 disabled:cursor-not-allowed transition-smooth text-base shadow-glow-green"
                            >
                                {isLoading ? <Icon name="loader" className="h-6 w-6 mr-3 animate-spin" /> : <Icon name="sparkles" className="h-6 w-6 mr-3" />}
                                {config.actionLabel}
                            </button>
                        </div>
                    </div>
                )}

                <div className={`${isDiscussionFull ? 'lg:col-span-1' : ''} glass rounded-[28px] h-full flex flex-col min-h-0`}>
                    {generationStep === 'idle' && <IdlePlaceholder mode={mode} onLoadDemo={handleFillAndDemo} />}
                    {['discussing', 'editing', 'finalizing', 'finished'].includes(generationStep) && (
                        <DiscussionView
                            mode={mode}
                            messages={discussionMessages}
                            editedContent={editedDiscussion}
                            onEdit={setEditedDiscussion}
                            onGenerateRecord={handleFinalizeRecord}
                            step={generationStep as GenerationStep}
                            isLoading={isLoading}
                            showEvidence={showEvidence}
                            toggleEvidence={() => setShowEvidence(s => !s)}
                            inputs={inputs}
                            rawTranscript={rawTranscript}
                            recordContent={finalRecord || draftRecord}
                            manualRecord={editedDiscussion}
                            reasoningMode={reasoningMode}
                            onReasoningModeChange={setReasoningMode}
                            blueprint={blueprint}
                            riskAssessment={riskAssessment}
                            paused={paused}
                            onTogglePause={() => setPaused(p => !p)}
                            speed={speed}
                            onSpeedChange={(value) => setSpeed(value)}
                        />
                    )}
                    {generationStep === 'qc_running' && <ScanningView message="正在进行质控校验..." />}
                    {generationStep === 'qc_review' && qcResult && (
                        <QCReviewView
                            result={qcResult}
                            onConfirm={() => {
                                setFinalRecord(draftRecord);
                                setGenerationStep('finished');
                            }}
                            onGoBack={() => setGenerationStep('editing')}
                        />
                    )}
                </div>
            </div>
        </div>
    );
};


const ModeCheatsheet: React.FC<{ mode: TemplateType }> = ({ mode }) => {
    const info = MODE_CHEATSHEET[mode];
    return (
        <div className="mb-4 rounded-[24px] border border-slate-200 bg-slate-50/82 p-4 text-sm text-gray-700 shadow-soft">
            <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-brand-blue/80">{info.badge}</div>
            <p className="mt-2 text-sm font-semibold leading-6 text-gray-900">{info.summary}</p>
            <div className="mt-3 flex flex-wrap gap-2">
                {info.bullets.map((item, idx) => (
                    <span key={`${mode}-hint-${idx}`} className="inline-flex rounded-full border border-white bg-white/92 px-3 py-1.5 text-xs leading-5 text-gray-600">
                        {item}
                    </span>
                ))}
            </div>
        </div>
    );
};


// --- Right Panel Sub-Components ---

const IdlePlaceholder: React.FC<{ mode: TemplateType; onLoadDemo: () => void }> = ({ mode, onLoadDemo }) => (
    <div className="flex h-full items-center justify-center p-6">
        <div className="w-full max-w-3xl space-y-5">
            <span className="demo-page-kicker">等待演示启动</span>
            <div>
                <h3 className="text-2xl font-semibold text-gray-900">{mode === 'preop' ? '从一键演示开始，系统会依次展开风险等级、讨论过程和归档文书。' : '从一键演示开始，系统会依次展开专科观点、共识结论和归档文书。'}</h3>
                <p className="mt-2 max-w-2xl text-sm leading-7 text-gray-500">如果当前是汇报场景，推荐直接进入演示病例；如需展示真实业务流程，可在左侧手动录入病例资料后再启动生成。</p>
            </div>
            <div className="flex flex-wrap gap-2">
                <button
                    type="button"
                    onClick={onLoadDemo}
                    className="inline-flex items-center gap-2 rounded-full bg-brand-blue px-5 py-3 text-sm font-semibold text-white shadow-glow-blue transition-smooth hover:bg-blue-600"
                >
                    <Icon name="sparkles" className="h-4 w-4" />
                    一键进入演示
                </button>
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
                    或在左侧手动录入病例资料
                </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
                {(mode === 'preop'
                    ? ['先看低 / 中 / 高风险量化', '再看多角色讨论链路', '最后导出术前讨论记录']
                    : ['先看病例关键节点整理', '再看多学科观点组织', '最后导出 MDT 讨论记录']
                ).map((item, index) => (
                    <div key={item} className="rounded-[20px] border border-slate-200 bg-white/78 px-4 py-4 text-sm leading-6 text-slate-600">
                        <div className="text-[11px] font-semibold tracking-[0.2em] text-slate-400 uppercase">步骤 {String(index + 1).padStart(2, '0')}</div>
                        <div className="mt-2">{item}</div>
                    </div>
                ))}
            </div>
        </div>
    </div>
);

const ScanningView: React.FC<{ message: string }> = ({ message }) => (
    <div className="flex flex-col items-center justify-center h-full text-center text-gray-500 p-4">
        <Icon name="loader" className="h-16 w-16 text-brand-blue animate-spin mx-auto mb-6" />
        <h2 className="text-xl font-bold text-gray-800 mb-4">{message}</h2>
        <p className="text-gray-500">AI 正在对草稿进行深度分析...</p>
    </div>
);

const MarkdownEditor: React.FC<{ value: string; onChange: (value: string) => void; disabled?: boolean }> = ({ value, onChange, disabled = false }) => {
    const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
    const renderedHtml = useMemo(() => ({ __html: renderSafeMarkdown(value) }), [value]);

    return (
        <div className="border border-gray-300 rounded-md h-full flex flex-col bg-white">
            <div className="flex border-b bg-white rounded-t-md">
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
                        className="w-full h-full p-4 resize-none border-0 focus:outline-none text-sm disabled:bg-white disabled:cursor-not-allowed"
                    />
                ) : (
                    <div className="p-4 prose" dangerouslySetInnerHTML={renderedHtml} />
                )}
            </div>
        </div>
    );
}

const DiscussionMessageBubble = React.forwardRef<HTMLDivElement, { message: DiscussionMessage }>(({ message }, ref) => {
    const renderedHtml = useMemo(() => ({ __html: renderSafeMarkdown(message.content) }), [message.content]);
    const isHost = message.align === 'right';
    
    return (
        <div ref={ref} className={`flex items-end gap-2 ${isHost ? 'justify-end' : 'justify-start'} w-full`}>
            <div className={`flex-shrink-0 h-9 w-9 rounded-full flex items-center justify-center font-bold text-white ${isHost ? 'order-2' : 'order-1'} ${message.color}`}>
                {message.role.charAt(0)}
            </div>
            <div className={`max-w-[84%] p-3.5 rounded-[20px] transition-smooth ${isHost ? 'order-1 bg-brand-blue text-white shadow-glow-blue' : 'order-2 glass border shadow-soft'}`}>
                 <div className={`text-[11px] font-semibold uppercase tracking-[0.18em] mb-1 ${isHost ? 'text-blue-100' : 'text-gray-600'}`}>{message.role}</div>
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
    manualRecord?: string;
    reasoningMode: ReasoningViewMode;
    onReasoningModeChange: (mode: ReasoningViewMode) => void;
    blueprint: ReasoningBlueprint;
    riskAssessment: RiskAssessment;
    paused: boolean;
    onTogglePause: () => void;
    speed: 0.5 | 0.75 | 1 | 1.5 | 2;
    onSpeedChange: (value: 0.5 | 0.75 | 1 | 1.5 | 2) => void;
}> = ({ mode, messages, editedContent, onEdit, onGenerateRecord, step, isLoading, showEvidence, toggleEvidence, inputs, rawTranscript, recordContent, manualRecord, reasoningMode, onReasoningModeChange, blueprint, riskAssessment, paused, onTogglePause, speed, onSpeedChange }) => {
    const panelRef = useRef<HTMLDivElement>(null);
    const discussionListRef = useRef<HTMLDivElement>(null);
    const messageRefs = useRef<Map<string, React.RefObject<HTMLDivElement>>>(new Map());
    const discussionSectionRef = useRef<HTMLDivElement>(null);
    const summarySectionRef = useRef<HTMLDivElement>(null);
    const prevStepRef = useRef<GenerationStep>(step);
    const [showScrollFab, setShowScrollFab] = useState(false);

    messages.forEach((_, index) => {
        if (!messageRefs.current.has(String(index))) {
            messageRefs.current.set(String(index), createRef<HTMLDivElement>());
        }
    });

    useEffect(() => {
        if (discussionListRef.current) {
            discussionListRef.current.scrollTo({ top: discussionListRef.current.scrollHeight, behavior: 'smooth' });
        }
    }, [messages]);

    useEffect(() => {
        if (!panelRef.current) return;
        const container = panelRef.current;
        const handleScroll = () => {
            const threshold = container.scrollHeight - container.clientHeight - container.scrollTop;
            setShowScrollFab(threshold > 160);
        };
        handleScroll();
        container.addEventListener('scroll', handleScroll);
        return () => container.removeEventListener('scroll', handleScroll);
    }, []);

    useEffect(() => {
        if (step === 'discussing' && prevStepRef.current !== 'discussing' && discussionSectionRef.current) {
            discussionSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        const completedStates: GenerationStep[] = ['finalizing', 'qc_running', 'qc_review', 'finished'];
        if (completedStates.includes(step) && !completedStates.includes(prevStepRef.current) && summarySectionRef.current) {
            summarySectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        prevStepRef.current = step;
    }, [step]);

    const conciseItems = useMemo(() => buildConciseList(editedContent, blueprint.numberedSequence), [editedContent, blueprint.numberedSequence]);
    const buttonLabel = '生成归档记录';
    const disableGenerate = !editedContent || isLoading;
    const reasoningTitle = mode === 'preop' ? '风险评估与推理摘要' : '专科观点与共识摘要';
    const reasoningDescription = mode === 'preop'
        ? '先给出风险等级与依据，再输出可直接汇报的结构化摘要。'
        : '先组织各专科关注点，再提炼可直接汇报的 MDT 共识摘要。';
    const discussionTitle = mode === 'preop' ? '围术期讨论过程' : 'MDT 讨论过程';
    const discussionDescription = mode === 'preop'
        ? '按角色顺序展开，便于现场展示系统如何组织术前讨论链路。'
        : '按专科与主持顺序展开，便于现场展示 MDT 共识如何形成。';
    const documentDescription = mode === 'preop'
        ? '生成完成后即可预览、复制并导出正式术前讨论记录。'
        : '生成完成后即可预览、复制并导出正式 MDT 讨论记录。';

    return (
        <div className="relative flex-1 flex flex-col h-full">
            <div ref={panelRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                <SectionCard
                    step={3}
                    title={reasoningTitle}
                    source="系统量化结果（模型生成）"
                    description={reasoningDescription}
                    defaultOpen
                >
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                        <ModeToggle mode={reasoningMode} onChange={onReasoningModeChange} />
                        <button
                            type="button"
                            onClick={toggleEvidence}
                            className="text-xs px-3 py-1.5 rounded-full border border-gray-300 text-gray-600 hover:bg-white"
                        >
                            {showEvidence ? '收起证据映射' : '展开证据映射'}
                        </button>
                        <StatusBadge tone={step === 'editing' || step === 'finished' ? 'success' : step === 'discussing' ? 'info' : 'neutral'}>
                            {step === 'editing' || step === 'finished' ? '可编辑' : step === 'discussing' ? '生成中' : '待生成'}
                        </StatusBadge>
                    </div>
                    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
                        <div className="space-y-3">
                            {editedContent ? (
                                reasoningMode === 'concise' ? (
                                    <ConciseReasoningView sequence={blueprint.numberedSequence} items={conciseItems} />
                                ) : (
                                    <MarkdownEditor value={editedContent} onChange={onEdit} disabled={step === 'finalizing'} />
                                )
                            ) : (
                                <div className="rounded-lg border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-600">
                                    讨论生成后，系统会自动提炼风险依据、关注重点和主持摘要。右侧已提前展示识别到的主病种及边界控制规则，可先检查输入完整度。
                                </div>
                            )}
                            {showEvidence && <EvidencePanel inputs={inputs} />}
                            {editedContent && (
                                <details className="text-xs text-gray-500">
                                    <summary className="cursor-pointer select-none">查看原始讨论流水</summary>
                                    <div className="mt-2 max-h-48 overflow-y-auto bg-white border rounded p-2 whitespace-pre-wrap">
                                        {rawTranscript || '（无原始讨论记录）'}
                                    </div>
                                </details>
                            )}
                        </div>
                        <BlueprintCard blueprint={blueprint} riskAssessment={riskAssessment} />
                    </div>
                </SectionCard>

                <SectionCard
                    ref={discussionSectionRef}
                    step={4}
                    title={discussionTitle}
                    source="讨论纪要（系统生成）"
                    description={discussionDescription}
                    defaultOpen
                >
                    {step === 'discussing' && (
                        <div className="flex flex-wrap items-center gap-3 mb-3 text-sm">
                            <button
                                onClick={onTogglePause}
                                className="px-3 py-1.5 rounded-md border text-gray-600 hover:bg-white flex items-center"
                            >
                                <Icon name={paused ? 'play' : 'loader'} className={`h-4 w-4 mr-2 ${paused ? '' : 'animate-spin'}`} />
                                {paused ? '继续生成' : '暂停生成'}
                            </button>
                            <label className="text-gray-500">演示节奏</label>
                            <select value={speed} onChange={e => onSpeedChange(Number(e.target.value) as any)} className="text-sm border rounded px-2 py-1">
                                <option value={0.5}>0.5x</option>
                                <option value={0.75}>0.75x</option>
                                <option value={1}>1x</option>
                                <option value={1.5}>1.5x</option>
                                <option value={2}>2x</option>
                            </select>
                            <StatusBadge tone="info">生成中</StatusBadge>
                        </div>
                    )}
                    <div ref={discussionListRef} className="max-h-[420px] overflow-y-auto pr-2">
                        <TransitionGroup component="div" className="flex flex-col space-y-6">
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
                        {step === 'discussing' && (
                            <div className="flex justify-start mt-4">
                                <div className="flex items-center space-x-1 p-3 rounded-lg bg-blue-50 typing-indicator">
                                    <span className="h-2 w-2 bg-brand-blue rounded-full"></span>
                                    <span className="h-2 w-2 bg-brand-blue rounded-full"></span>
                                    <span className="h-2 w-2 bg-brand-blue rounded-full"></span>
                                </div>
                            </div>
                        )}
                        {!messages.length && step !== 'discussing' && (
                            <p className="text-sm text-gray-500">尚未生成讨论内容，点击左侧按钮后将按角色流式呈现系统生成的讨论过程。</p>
                        )}
                    </div>
                </SectionCard>

                <SectionCard
                    ref={summarySectionRef}
                    step={5}
                    title="归档文书预览"
                    source="最终输出（可导出）"
                    description={documentDescription}
                    defaultOpen
                >
                    <div className="space-y-3">
                        <button
                            onClick={onGenerateRecord}
                            disabled={disableGenerate}
                            className="w-full flex items-center justify-center bg-brand-blue text-white font-semibold py-3.5 px-6 rounded-2xl hover:bg-blue-600 disabled:bg-gray-300 transition-smooth text-base shadow-glow-blue"
                        >
                            {isLoading && step === 'finalizing' ? (
                                <Icon name="loader" className="h-6 w-6 mr-3 animate-spin" />
                            ) : (
                                <Icon name="sparkles" className="h-6 w-6 mr-3" />
                            )}
                            {buttonLabel}
                        </button>
                        <RecordTemplatePreview record={recordContent} manualRecord={manualRecord || editedContent} mode={mode} />
                    </div>
                </SectionCard>
            </div>
            <ScrollControls containerRef={panelRef} visible={showScrollFab} />
        </div>
    );
};

const SEVERITY_DETAILS: Record<FindingSeverity, { color: string; icon: any; bg: string; }> = {
    [FindingSeverity.CRITICAL]: { color: 'text-red-700', icon: 'xCircle', bg: 'bg-red-100' },
    [FindingSeverity.MAJOR]: { color: 'text-yellow-700', icon: 'alertTriangle', bg: 'bg-yellow-100' },
    [FindingSeverity.SUGGESTION]: { color: 'text-blue-700', icon: 'edit', bg: 'bg-blue-100' },
};

const SeverityCount: React.FC<{ severity: FindingSeverity; count: number }> = ({ severity, count }) => {
    const details = SEVERITY_DETAILS[severity];
    return (
        <div className="text-center">
            <Icon name={details.icon} className={`h-8 w-8 mx-auto ${details.color}`} />
            <p className="text-2xl font-bold mt-1">{count}</p>
            <p className={`text-xs font-semibold ${details.color}`}>{severity}</p>
        </div>
    );
};

const QCReviewView: React.FC<{ result: ComplexQCResult; onConfirm: () => void; onGoBack: () => void; }> = ({ result, onConfirm, onGoBack }) => {
    const severityCounts = result.findings.reduce((acc, finding) => {
        acc[finding.severity] = (acc[finding.severity] || 0) + 1;
        return acc;
    }, {} as Record<FindingSeverity, number>);

    return (
        <div className="p-4 h-full flex flex-col">
            <div className="bg-white rounded-lg p-4 mb-4 border border-gray-200 grid grid-cols-12 gap-6 items-center flex-shrink-0">
                <div className="col-span-2 flex flex-col items-center justify-center">
                    <p className="text-sm text-gray-500">综合评分</p>
                    <p className="text-5xl font-bold text-brand-blue">{result.overallScore}</p>
                    <p className="text-sm text-gray-500">/ 100</p>
                </div>
                <div className="col-span-6">
                    <h3 className="font-bold text-gray-800">报告摘要</h3>
                    <p className="text-sm text-gray-600">{result.summary}</p>
                </div>
                <div className="col-span-4 flex justify-around">
                    <SeverityCount severity={FindingSeverity.CRITICAL} count={severityCounts[FindingSeverity.CRITICAL] || 0} />
                    <SeverityCount severity={FindingSeverity.MAJOR} count={severityCounts[FindingSeverity.MAJOR] || 0} />
                    <SeverityCount severity={FindingSeverity.SUGGESTION} count={severityCounts[FindingSeverity.SUGGESTION] || 0} />
                </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 p-2 bg-white rounded-lg">
                <h4 className="font-semibold px-2 text-gray-700">发现项 ({result.findings.length})</h4>
                {result.findings.length > 0 ? result.findings.map(finding => 
                    <div key={finding.id} className="bg-white rounded-lg p-3 border shadow-sm">
                        <div className="flex items-center text-xs font-bold mb-2">
                            <span className={`px-2 py-0.5 rounded-full ${SEVERITY_DETAILS[finding.severity].bg} ${SEVERITY_DETAILS[finding.severity].color}`}>{finding.severity}</span>
                            <span className="ml-2 text-gray-500">{finding.category}</span>
                        </div>
                        <p className="font-semibold text-sm text-gray-800 mb-2">{finding.issue}</p>
                        <p className="text-sm text-green-800 bg-green-50 p-2 rounded-md"><span className="font-bold">建议:</span> {finding.suggestion}</p>
                    </div>
                ) : <p className="text-center text-gray-500 py-6">AI质控完成，未发现明显问题。</p>}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4 flex-shrink-0">
                <button onClick={onGoBack} className="bg-white border-2 border-gray-300 text-gray-700 font-bold py-3 px-4 rounded-lg hover:bg-gray-50 transition-colors">
                    返回修改
                </button>
                <button onClick={onConfirm} className="bg-brand-green text-white font-bold py-3 px-4 rounded-lg hover:bg-green-600 transition-colors">
                    确认并完成
                </button>
            </div>
        </div>
    );
};

const ParticipantsEditor: React.FC<{
    participants: Attendee[];
    setParticipants: (p: Attendee[]) => void;
    customDepartments: string[];
    onRegisterDepartment: (dept: string) => void;
}> = ({ participants, setParticipants, customDepartments, onRegisterDepartment }) => {
    const [draft, setDraft] = useState<Partial<Attendee>>({ role: Role.SURGEON as any });

    const departmentPool = useMemo<DepartmentDictionaryItem[]>(() => (
        [
            ...DEPARTMENT_DICTIONARY,
            ...customDepartments.map(name => ({ name, shortcuts: [] })),
        ]
    ), [customDepartments]);

    const deptKeyword = (draft.department || '').trim().toLowerCase();
    const suggestions = useMemo(() => {
        if (!deptKeyword) return departmentPool.slice(0, 6);
        return departmentPool.filter(item => 
            item.name.includes(draft.department || '') ||
            item.shortcuts.some(sc => sc.startsWith(deptKeyword))
        ).slice(0, 6);
    }, [deptKeyword, draft.department, departmentPool]);

    const ensureDepartmentRegistered = (dept: string) => {
        if (!dept) return false;
        if (departmentPool.some(item => item.name === dept)) return true;
        const confirmed = window.confirm('该科室不在标准列表，是否新增自定义科室？');
        if (confirmed) {
            onRegisterDepartment(dept);
        }
        return confirmed;
    };

    const add = () => {
        if (!draft.name || !draft.department || !draft.title || !draft.role) return;
        if (!ensureDepartmentRegistered(draft.department)) return;
        const newItem: Attendee = {
            userId: String(Date.now()),
            name: draft.name,
            department: draft.department,
            title: draft.title,
            role: draft.role as Role,
        } as Attendee;
        setParticipants([...participants, newItem]);
        setDraft({ role: draft.role });
    };

    const remove = (id: string) => setParticipants(participants.filter(p => p.userId !== id));

    return (
        <div className="space-y-3">
            <div className="space-y-2 max-h-40 overflow-y-auto">
                {participants.map(p => (
                    <div key={p.userId} className="flex items-center justify-between text-sm bg-white rounded-2xl border border-slate-200 px-3 py-2">
                        <div className="truncate"><span className="font-semibold mr-1">{p.name}</span>{p.department}·{p.title}·{p.role}</div>
                        <button onClick={() => remove(p.userId)} className="text-xs text-red-600 hover:underline">移除</button>
                    </div>
                ))}
                {participants.length === 0 && <p className="text-xs text-gray-500">尚未添加讨论参与人员</p>}
            </div>
            <div className="grid grid-cols-5 gap-2">
                <input placeholder="姓名" className="border rounded-xl px-3 py-2 text-sm col-span-1" value={draft.name||''} onChange={e=>setDraft({...draft, name: e.target.value})} />
                <div className="col-span-1">
                    <input placeholder="科室（支持拼音）" className="border rounded-xl px-3 py-2 text-sm w-full" value={draft.department||''} onChange={e=>setDraft({...draft, department: e.target.value})} />
                    {suggestions.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                            {suggestions.map(item => (
                                <button
                                    type="button"
                                    key={item.name}
                                    onClick={() => setDraft(d => ({ ...d, department: item.name }))}
                                    className="px-2 py-0.5 text-[11px] border rounded-full text-gray-600 hover:bg-white"
                                >
                                    {item.name}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <input placeholder="专业技术职务" className="border rounded-xl px-3 py-2 text-sm col-span-1" value={draft.title||''} onChange={e=>setDraft({...draft, title: e.target.value})} />
                <select className="border rounded-xl px-3 py-2 text-sm col-span-1" value={draft.role as any} onChange={e=>setDraft({...draft, role: e.target.value as Role})}>
                    {Object.values(Role).map(r => <option key={r} value={r}>{r}</option>)}
                </select>
                <button onClick={add} className="text-sm bg-white border rounded-xl px-3 py-2 hover:bg-white">添加人员</button>
            </div>
            <p className="text-[11px] text-gray-500">支持输入拼音首字母（如“pwg”）快速匹配科室，便于演示时快速搭建讨论阵容。</p>
        </div>
    );
};

interface DepartmentFieldProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    customDepartments: string[];
    onRegisterDepartment: (dept: string) => void;
}

const DepartmentField: React.FC<DepartmentFieldProps> = ({
    label,
    value,
    onChange,
    placeholder,
    customDepartments,
    onRegisterDepartment,
}) => {
    const [open, setOpen] = useState(false);
    const keyword = (value || '').trim();
    const normalized = keyword.toLowerCase();
    const departmentPool = useMemo<DepartmentDictionaryItem[]>(() => ([
        ...DEPARTMENT_DICTIONARY,
        ...customDepartments.map(name => ({ name, shortcuts: [] })),
    ]), [customDepartments]);
    const suggestions = useMemo(() => {
        if (!normalized) {
            return departmentPool.slice(0, 6);
        }
        return departmentPool.filter(item =>
            item.name.includes(keyword) ||
            item.shortcuts.some(sc => sc.toLowerCase().startsWith(normalized))
        ).slice(0, 6);
    }, [departmentPool, keyword, normalized]);
    const isKnown = keyword ? departmentPool.some(item => item.name === keyword) : false;

    const handleSelect = (dept: string) => {
        onChange(dept);
        setOpen(false);
    };

    const handleAddCustom = () => {
        if (!keyword) return;
        if (departmentPool.some(item => item.name === keyword)) return;
        const confirmed = window.confirm(`未在字典中找到“${keyword}”，是否新增自定义科室？`);
        if (confirmed) {
            onRegisterDepartment(keyword);
        }
    };

    return (
        <div className="relative">
            <label className="block text-sm font-semibold text-gray-700">
                {label}
                <input
                    type="text"
                    value={value}
                    onChange={e => onChange(e.target.value)}
                    onFocus={() => setOpen(true)}
                    onBlur={() => setTimeout(() => setOpen(false), 120)}
                    placeholder={placeholder}
                    className="mt-2 w-full rounded-xl border border-gray-300 p-3 text-base shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60"
                />
            </label>
            {open && suggestions.length > 0 && (
                <div className="absolute z-20 mt-1 w-full rounded-xl border border-gray-100 bg-white shadow-lg">
                    {suggestions.map(item => (
                        <button
                            key={item.name}
                            type="button"
                            onMouseDown={event => event.preventDefault()}
                            onClick={() => handleSelect(item.name)}
                            className="flex w-full items-center justify-between px-3 py-2 text-sm text-gray-700 hover:bg-white"
                        >
                            <span>{item.name}</span>
                            {item.shortcuts.length > 0 && (
                                <span className="text-xs text-gray-400">{item.shortcuts.join(' / ')}</span>
                            )}
                        </button>
                    ))}
                </div>
            )}
            {!isKnown && keyword && (
                <button
                    type="button"
                    onClick={handleAddCustom}
                    className="mt-2 text-xs font-semibold text-brand-blue hover:underline"
                >
                    新增“{keyword}”到科室字典
                </button>
            )}
        </div>
    );
};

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
                    <button onClick={() => setTab('progress')} className={`text-xs px-2 py-1 rounded ${tab==='progress'?'bg-blue-50 text-brand-blue border border-blue-200':'border'} `}>病历摘要</button>
                    <button onClick={() => setTab('summary')} className={`text-xs px-2 py-1 rounded ${tab==='summary'?'bg-blue-50 text-brand-blue border border-blue-200':'border'} `}>{(inputs as any).preopSummary ? '检查 / 检验' : '阶段性评估'}</button>
                </div>
                <button onClick={copy} className="text-xs px-2 py-1 border rounded hover:bg-white">复制证据</button>
            </div>
            <div className="max-h-48 overflow-y-auto whitespace-pre-wrap text-sm text-gray-700 bg-white border rounded p-2">{text || '（无内容）'}</div>
        </div>
    );
}

const RecordTemplatePreview: React.FC<{ record: string; manualRecord?: string; mode: TemplateType }> = ({ record, manualRecord, mode }) => {
    const [tab, setTab] = useState<'ai' | 'manual'>('ai');
    const aiHtml = useMemo(() => renderSafeMarkdown(record || ''), [record]);
    const manualHtml = useMemo(() => renderSafeMarkdown(manualRecord || ''), [manualRecord]);
    const aiRendered = useMemo(() => ({ __html: aiHtml }), [aiHtml]);
    const manualRendered = useMemo(() => ({ __html: manualHtml }), [manualHtml]);
    const current = tab === 'ai' ? record : manualRecord;
    const rendered = tab === 'ai' ? aiRendered : manualRendered;

    const copy = async () => {
        if (!current) return;
        try { await navigator.clipboard.writeText(current); } catch {}
    };

    const handleExport = (format: 'word' | 'pdf') => {
        if (!current?.trim()) return;
        const html = tab === 'ai' ? aiHtml : manualHtml;
        if (!html.trim()) return;
        const wrapped = `<div class="prose max-w-none">${html}</div>`;
        const suffix = tab === 'ai' ? 'AI' : 'Manual';
        if (format === 'word') {
            exportWordFromHtml(wrapped, `${mode}-record-${suffix}.docx`);
        } else {
            printHtml(wrapped);
        }
    };

    const title = mode === 'preop' ? '术前讨论记录（预览）' : 'MDT 讨论记录（预览）';
    return (
        <div className="bg-white border rounded-[22px] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h4 className="font-semibold text-sm text-gray-700">{title}</h4>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex text-xs rounded-full border overflow-hidden">
                        <button
                            type="button"
                            onClick={() => setTab('ai')}
                            className={`px-3 py-1.5 ${tab === 'ai' ? 'bg-brand-blue text-white' : 'bg-white text-gray-600'}`}
                        >
                            AI 生成
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('manual')}
                            className={`px-3 py-1.5 ${tab === 'manual' ? 'bg-brand-blue text-white' : 'bg-white text-gray-600'}`}
                        >
                            人工修订
                        </button>
                    </div>
                            {current && (
                        <div className="flex items-center gap-1">
                            <button onClick={copy} className="text-xs px-2 py-1 border rounded hover:bg-white">复制内容</button>
                            <button onClick={() => handleExport('word')} className="text-xs px-2 py-1 border rounded hover:bg-white">导出 Word</button>
                            <button onClick={() => handleExport('pdf')} className="text-xs px-2 py-1 border rounded hover:bg-white">导出 PDF</button>
                        </div>
                    )}
                </div>
            </div>
            {current ? (
                <div className="max-h-64 overflow-y-auto prose prose-sm max-w-full" dangerouslySetInnerHTML={rendered} />
            ) : (
                <p className="text-xs text-gray-500">生成归档记录后，可在此处查看、复制并导出正式版本。</p>
            )}
        </div>
    );
};

const ModeToggle: React.FC<{ mode: ReasoningViewMode; onChange: (mode: ReasoningViewMode) => void }> = ({ mode, onChange }) => (
    <div className="inline-flex text-xs rounded-full border overflow-hidden">
        <button onClick={() => onChange('concise')} className={`px-3 py-1.5 ${mode === 'concise' ? 'bg-brand-blue text-white' : 'bg-white text-gray-600'}`}>汇报摘要</button>
        <button onClick={() => onChange('detailed')} className={`px-3 py-1.5 ${mode === 'detailed' ? 'bg-brand-blue text-white' : 'bg-white text-gray-600'}`}>详细推理</button>
    </div>
);

const ConciseReasoningView: React.FC<{ sequence: string[]; items: string[] }> = ({ sequence, items }) => (
    <ol className="space-y-2">
        {(sequence.length ? sequence : ['①', '②', '③', '④', '⑤']).map((label, index) => (
            <li key={label} className="text-sm text-gray-700 flex gap-2">
                <span className="font-semibold text-brand-blue">{label}</span>
                <span className="flex-1">{items[index] || '—'}</span>
            </li>
        ))}
    </ol>
);

const buildConciseList = (markdown: string, sequence: string[]): string[] => {
    if (!markdown) return sequence.map(() => '—');
    const lines = markdown.split('\n');
    const results: string[] = [];
    let currentHeading = '';
    for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        if (line.startsWith('#')) {
            currentHeading = line.replace(/^#+\s*/, '');
            continue;
        }
        if (/^[-*]/.test(line)) {
            results.push(`${currentHeading ? `${currentHeading}：` : ''}${line.replace(/^[-*]\s*/, '')}`);
        } else if (line.length > 8) {
            results.push(`${currentHeading ? `${currentHeading}：` : ''}${line}`);
        }
        if (results.length >= sequence.length) break;
    }
    while (results.length < sequence.length) {
        results.push('—');
    }
    return results;
};

const priorityTone: Record<'高' | '中' | '低', string> = {
    高: 'text-red-600',
    中: 'text-yellow-600',
    低: 'text-gray-500',
};

const BlueprintCard: React.FC<{ blueprint: ReasoningBlueprint; riskAssessment: RiskAssessment }> = ({ blueprint, riskAssessment }) => (
    <div className="bg-slate-50/90 border border-slate-200 rounded-[24px] p-4 text-sm text-gray-700 space-y-3">
        <RiskSummaryCard assessment={riskAssessment} />
        <div>
            <p className="text-xs text-gray-500">识别主病种</p>
            <p className="text-base font-semibold text-gray-800">{blueprint.primaryDisease}</p>
        </div>
        <div>
            <p className="text-xs text-gray-500 mb-1">边界控制提醒</p>
            <ul className="text-xs text-gray-600 space-y-1 list-disc list-inside">
                {blueprint.boundaryNotes.map((note, idx) => <li key={idx}>{note}</li>)}
            </ul>
        </div>
        <div>
            <p className="text-xs text-gray-500 mb-1">优先级检查列表</p>
            <div className="space-y-2">
                {blueprint.checklist.map(item => (
                    <div key={item.title} className="bg-white border border-slate-200 rounded-2xl p-3">
                        <div className="flex items-center justify-between text-xs font-semibold">
                            <span>{item.title}</span>
                            <span className={priorityTone[item.priority]}>{item.priority}</span>
                        </div>
                        <p className="text-xs text-gray-600 mt-1">{item.detail}</p>
                        <p className="text-[11px] text-gray-500 mt-1">{item.suggestions.join(' / ')}</p>
                    </div>
                ))}
            </div>
        </div>
    </div>
);

type StatusTone = 'neutral' | 'info' | 'success';

const StatusBadge: React.FC<{ tone?: StatusTone; children: React.ReactNode }> = ({ tone = 'neutral', children }) => {
    const toneMap: Record<StatusTone, string> = {
        neutral: 'bg-white text-gray-600 border-gray-200',
        info: 'bg-blue-50 text-brand-blue border-blue-100',
        success: 'bg-green-50 text-green-600 border-green-100',
    };
    return (
        <span className={`text-xs px-3 py-1.5 rounded-full border ${toneMap[tone]}`}>
            {children}
        </span>
    );
};

const ScrollControls: React.FC<{ containerRef: React.RefObject<HTMLDivElement>; visible: boolean }> = ({ containerRef, visible }) => {
    if (!visible) return null;
    const scroll = (direction: 'top' | 'bottom') => {
        if (!containerRef.current) return;
        const top = direction === 'top' ? 0 : containerRef.current.scrollHeight;
        containerRef.current.scrollTo({ top, behavior: 'smooth' });
    };
    return (
        <div className="absolute bottom-4 right-4 flex flex-col gap-2">
            <button onClick={() => scroll('top')} className="px-3 py-1.5 rounded-full bg-white shadow border text-xs text-gray-600 hover:bg-white">返回顶部</button>
            <button onClick={() => scroll('bottom')} className="px-3 py-1.5 rounded-full bg-brand-blue text-white text-xs shadow-glow-blue hover:bg-blue-600">查看底部</button>
        </div>
    );
};
