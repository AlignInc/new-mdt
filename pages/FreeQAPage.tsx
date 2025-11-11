import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Icon } from '../components/common/Icon';
import { HButton } from '../components/ui/HButton';

interface QAEntry {
    id: string;
    role: 'doctor' | 'ai';
    content: string;
    timestamp: number;
}

interface CaseContext {
    primaryDisease: string;
    surgeryPlan: string;
    riskFlags: string;
    notes: string;
}

type QAMode = 'structured' | 'detailed';

const QA_TEMPLATES = [
    { label: '术前风险评估', prompt: '请结合当前病历，按“主要风险→触发指标→应对措施”的顺序，给出术前风险评估。' },
    { label: '诊断验证', prompt: '请验证当前诊断假设，并列出需补充的检查/检验。' },
    { label: '病例质控', prompt: '请列出本病例在文书/流程上的潜在质控缺陷，并给出整改建议。' },
];

export const FreeQAPage: React.FC = () => {
    const [messages, setMessages] = useState<QAEntry[]>([]);
    const [input, setInput] = useState('');
    const [qaMode, setQaMode] = useState<QAMode>('structured');
    const [context, setContext] = useState<CaseContext>({ primaryDisease: '', surgeryPlan: '', riskFlags: '', notes: '' });
    const [persistContext, setPersistContext] = useState(true);
    const [isReplying, setIsReplying] = useState(false);
    const listRef = useRef<HTMLDivElement>(null);
    const messagesRef = useRef<QAEntry[]>([]);

    useEffect(() => {
        if (listRef.current) {
            listRef.current.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
        }
    }, [messages]);

    useEffect(() => {
        messagesRef.current = messages;
    }, [messages]);

    const handleSend = () => {
        if (!input.trim()) return;
        const userMessage: QAEntry = {
            id: `${Date.now()}-doctor`,
            role: 'doctor',
            content: input.trim(),
            timestamp: Date.now(),
        };
        setMessages(prev => {
            const next = [...prev, userMessage];
            messagesRef.current = next;
            return next;
        });
        setInput('');
        setIsReplying(true);
        setTimeout(() => {
            const history = persistContext ? [...messagesRef.current].slice(-10) : [userMessage];
            const aiMessage = buildAIResponse(userMessage.content, context, qaMode, history);
            setMessages(prev => {
                const next = [...prev, aiMessage];
                messagesRef.current = next;
                return next;
            });
            setIsReplying(false);
        }, 450);
    };

    const handleTemplate = (prompt: string) => {
        setInput(prompt);
    };

    const handleContextChange = (field: keyof CaseContext, value: string) => {
        setContext(prev => ({ ...prev, [field]: value }));
    };

    const conversationSummary = useMemo(() => {
        if (!messages.length) return '暂无历史问答。';
        const last = messages.slice(-4);
        return last.map(item => `${item.role === 'doctor' ? '医生' : 'AI'}：${item.content}`).join('\n');
    }, [messages]);

    const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            handleSend();
        }
    };

    return (
        <div className="p-6 h-full flex flex-col space-y-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-3xl font-bold text-gray-800 tracking-tight">自由问答</h1>
                <p className="text-gray-500 text-sm">支持多轮对话、条理/详细双模式与常用模板，便于围绕同一病例持续追问。</p>
            </header>
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6 min-h-0 fade-in">
                <div className="glass border border-gray-200 rounded-xl shadow-soft flex flex-col card-hover transition-smooth">
                    <div className="flex items-center justify-between border-b px-4 py-3">
                        <h2 className="text-base font-semibold text-gray-800 flex items-center gap-2">
                            <Icon name="helpCircle" className="h-5 w-5 text-brand-blue" />
                            对话区
                        </h2>
                        <div className="text-xs flex items-center gap-2">
                            <ModeToggle mode={qaMode} onChange={setQaMode} />
                            <label className="flex items-center gap-1 text-gray-500">
                                <input type="checkbox" checked={persistContext} onChange={e => setPersistContext(e.target.checked)} className="rounded" />
                                记忆上下文
                            </label>
                        </div>
                    </div>
                    <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-white">
                        {messages.length === 0 && (
                            <p className="text-sm text-gray-500 text-center">尚未开始问答，选择模板或直接输入问题即可。</p>
                        )}
                        {messages.map(msg => (
                            <QAChatBubble key={msg.id} entry={msg} />
                        ))}
                        {isReplying && (
                            <div className="flex items-center gap-2 text-xs text-gray-500 fade-in">
                                <div className="typing-indicator flex gap-1">
                                    <span className="w-2 h-2 bg-brand-blue rounded-full"></span>
                                    <span className="w-2 h-2 bg-brand-blue rounded-full"></span>
                                    <span className="w-2 h-2 bg-brand-blue rounded-full"></span>
                                </div>
                                <span className="ml-2">AI 正在思考...</span>
                            </div>
                        )}
                    </div>
                    <div className="border-t px-4 py-3 space-y-2">
                        <textarea
                            value={input}
                            onChange={e => setInput(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="输入问题，Ctrl/⌘ + Enter 快速发送"
                            className="w-full border rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-blue/40 transition-smooth backdrop-blur-sm"
                            rows={3}
                        />
                        <div className="flex items-center justify-between text-xs text-gray-500">
                            <span>对话记忆：{persistContext ? '开启' : '关闭'}</span>
                            <HButton
                                onClick={handleSend}
                                disabled={!input.trim() || isReplying}
                                className="bg-brand-blue text-white px-4 py-2 rounded-lg text-sm font-semibold disabled:bg-gray-300 disabled:cursor-not-allowed transition-smooth shadow-glow-blue hover:shadow-strong"
                            >
                                发送
                            </HButton>
                        </div>
                    </div>
                </div>

                <div className="glass border border-gray-200 rounded-xl shadow-soft p-4 space-y-4 flex flex-col card-hover transition-smooth">
                    <h3 className="text-base font-semibold text-gray-800">病例上下文</h3>
                    <div className="space-y-3 text-sm">
                        <ContextField label="主病种" value={context.primaryDisease} onChange={value => handleContextChange('primaryDisease', value)} placeholder="如：房颤/肺栓塞" />
                        <ContextField label="拟行术式/方案" value={context.surgeryPlan} onChange={value => handleContextChange('surgeryPlan', value)} placeholder="如：射频消融术/全直肠系膜切除术（TME）" />
                        <ContextField label="高危因素" value={context.riskFlags} onChange={value => handleContextChange('riskFlags', value)} placeholder="列出合并症与异常指标" />
                        <ContextField label="补充备注" value={context.notes} onChange={value => handleContextChange('notes', value)} placeholder="可粘贴检查/检验信息、质控要求等" multiline />
                    </div>
                    <div className="bg-white border rounded-lg p-3 text-xs text-gray-600 flex-1 overflow-auto">
                        <p className="font-semibold text-gray-700 mb-1">最近对话摘要</p>
                        <pre className="whitespace-pre-wrap">{conversationSummary}</pre>
                    </div>
                </div>

                <div className="glass border border-gray-200 rounded-xl shadow-soft p-4 space-y-4 card-hover transition-smooth">
                    <h3 className="text-base font-semibold text-gray-800">快捷模板</h3>
                    <div className="flex flex-wrap gap-2">
                        {QA_TEMPLATES.map(item => (
                            <HButton
                                key={item.label}
                                onClick={() => handleTemplate(item.prompt)}
                                className="text-xs px-3 py-1.5 rounded-full border border-gray-300 hover:bg-white"
                            >
                                {item.label}
                            </HButton>
                        ))}
                    </div>
                    <div className="space-y-2 text-sm">
                        <p className="text-gray-600">模式说明</p>
                        <ul className="text-xs text-gray-500 space-y-1 list-disc list-inside">
                            <li>条理化：生成编号要点，适合讨论/教学。</li>
                            <li>详细：展开循证与风险，用于复盘/科研。</li>
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    );
};

const ModeToggle: React.FC<{ mode: QAMode; onChange: (mode: QAMode) => void }> = ({ mode, onChange }) => (
    <div className="inline-flex text-[11px] rounded-full border overflow-hidden">
        <HButton onClick={() => onChange('structured')} className={`px-2.5 py-1 ${mode === 'structured' ? 'bg-brand-blue text-white' : 'bg-white text-gray-500'}`}>条理化</HButton>
        <HButton onClick={() => onChange('detailed')} className={`px-2.5 py-1 ${mode === 'detailed' ? 'bg-brand-blue text-white' : 'bg-white text-gray-500'}`}>详细</HButton>
    </div>
);

const ContextField: React.FC<{ label: string; value: string; onChange: (value: string) => void; placeholder?: string; multiline?: boolean }> = ({ label, value, onChange, placeholder, multiline }) => (
    <label className="block text-sm text-gray-700">
        <span className="text-xs text-gray-500">{label}</span>
        {multiline ? (
            <textarea value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={3} className="mt-1 w-full border rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/40" />
        ) : (
            <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="mt-1 w-full border rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/40" />
        )}
    </label>
);

const QAChatBubble: React.FC<{ entry: QAEntry }> = ({ entry }) => {
    const isDoctor = entry.role === 'doctor';
    return (
        <div className={`flex ${isDoctor ? 'justify-end' : 'justify-start'} message-enter`}>
            <div className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm shadow-soft transition-smooth ${isDoctor ? 'bg-brand-blue text-white rounded-tr-none shadow-glow-blue' : 'glass border rounded-tl-none text-gray-700'}`}>
                <p className="text-[11px] opacity-80 mb-1">{isDoctor ? '医生' : 'AI'}</p>
                <p className="whitespace-pre-wrap leading-relaxed">{entry.content}</p>
                <p className="text-[10px] opacity-70 mt-1 text-right">{new Date(entry.timestamp).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</p>
            </div>
        </div>
    );
};

const buildAIResponse = (question: string, context: CaseContext, mode: QAMode, history: QAEntry[]): QAEntry => {
    const prefix = `基于主病种【${context.primaryDisease || '未填写'}】、拟行术式【${context.surgeryPlan || '未填写'}】及风险因素【${context.riskFlags || '未填写'}】`;
    const historyHint = history.length ? `，已知最近对话涉及：${history.map(h => (h.role === 'doctor' ? '医生' : 'AI') + '提到' + h.content.slice(0, 20)).join('；')}` : '';

    const suggestions = [
        '补齐关键检查与检验',
        '梳理术前风险与触发阈值',
        '给出可执行的管理措施和责任人',
    ];

    let content: string;
    if (mode === 'structured') {
        content = [
            `${prefix}${historyHint}，回答如下：`,
            `1. 诊断/风险要点：${question.slice(0, 60) || '根据当前提问梳理要点'}`,
            `2. 建议检查：${context.notes ? context.notes.slice(0, 50) : '建议根据缺口补齐影像/化验'}`,
            `3. 风险对策：${suggestions[Math.floor(Math.random() * suggestions.length)]}`,
        ].join('\n');
    } else {
        content = `${prefix}${historyHint}。针对“${question}”，建议：\n- 优先确认缺失检查并标记时间节点；\n- 明确风险触发指标（如血压、出血量等）；\n- 指派责任科室并记录质控留痕。`;
    }

    return {
        id: `${Date.now()}-ai`,
        role: 'ai',
        content,
        timestamp: Date.now(),
    };
};
