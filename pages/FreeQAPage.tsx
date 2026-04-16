import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Icon } from '../components/common/Icon';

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

const QA_PROOF_POINTS = [
    '围绕同一病例连续追问，系统能保持上下文一致并延续讨论主题。',
    '同一问题可在摘要版与详述版之间切换，适应汇报和复盘两类场景。',
    '结合病例背景与高危因素，系统能快速给出解释、验证与整改建议。',
];

const QA_STAGES = ['补充病例上下文', '选择模板或自由提问', '连续追问与解释', '沉淀讨论摘要'];

const QA_DEMO_CONTEXT: CaseContext = {
    primaryDisease: '结肠癌拟行根治术',
    surgeryPlan: '腹腔镜右半结肠切除术',
    riskFlags: '贫血、低白蛋白、高血压病史',
    notes: 'Hb 84 g/L，Alb 29 g/L，近 1 周体重下降明显，需评估营养支持、输血指征与围术期血压管理。',
};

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

    const submitQuestion = (
        question: string,
        options?: {
            nextContext?: CaseContext;
            nextMode?: QAMode;
            persistHistory?: boolean;
            resetConversation?: boolean;
        }
    ) => {
        const trimmed = question.trim();
        if (!trimmed || isReplying) return;
        const nextContext = options?.nextContext ?? context;
        const nextMode = options?.nextMode ?? qaMode;
        const shouldPersistHistory = options?.persistHistory ?? persistContext;
        const resetConversation = options?.resetConversation ?? false;
        const userMessage: QAEntry = {
            id: `${Date.now()}-doctor`,
            role: 'doctor',
            content: trimmed,
            timestamp: Date.now(),
        };
        const nextMessages = resetConversation ? [userMessage] : [...messagesRef.current, userMessage];
        setMessages(nextMessages);
        messagesRef.current = nextMessages;
        setIsReplying(true);

        setTimeout(() => {
            const history = shouldPersistHistory ? [...nextMessages].slice(-10) : [userMessage];
            const aiMessage = buildAIResponse(userMessage.content, nextContext, nextMode, history);
            const finalMessages = [...nextMessages, aiMessage];
            setMessages(finalMessages);
            messagesRef.current = finalMessages;
            setIsReplying(false);
        }, 450);
    };

    const handleSend = () => {
        if (!input.trim()) return;
        const question = input.trim();
        setInput('');
        submitQuestion(question);
    };

    const handleTemplate = (prompt: string) => {
        setInput(prompt);
    };

    const handleQuickStart = (prompt = QA_TEMPLATES[0].prompt) => {
        setContext(QA_DEMO_CONTEXT);
        setQaMode('structured');
        setPersistContext(true);
        setInput('');
        submitQuestion(prompt, {
            nextContext: QA_DEMO_CONTEXT,
            nextMode: 'structured',
            persistHistory: true,
            resetConversation: true,
        });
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

    const heroHighlights = [
        {
            label: '演示模板',
            value: `${QA_TEMPLATES.length} 个`,
            helper: '风险评估、诊断验证、病例质控可直接起手',
        },
        {
            label: '上下文',
            value: `${Object.values(context).filter(value => value.trim()).length}/4`,
            helper: '病种、术式、高危因素与补充证据可持续带入',
        },
        {
            label: '问答轮次',
            value: messages.length ? `${messages.length} 条` : '未开始',
            helper: messages.length ? '连续追问已形成病例讨论脉络' : '推荐一键进入演示快速建立效果',
        },
    ];

    return (
        <div className="demo-page h-full">
            <section className="demo-page-hero">
                <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0">
                        <span className="demo-page-kicker">智能问答</span>
                        <h1 className="demo-page-title mt-4">病例智能问答与连续追问</h1>
                        <p className="demo-page-summary">围绕同一病例持续追问，展示系统对风险解释、诊断验证、文书质控建议和上下文记忆的综合辅助能力。</p>
                        <div className="mt-4 flex flex-wrap gap-2">
                            {QA_PROOF_POINTS.map(item => (
                                <span key={item} className="inline-flex items-center rounded-full border border-slate-200 bg-white/78 px-3 py-1.5 text-xs font-medium text-slate-600">
                                    {item}
                                </span>
                            ))}
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-slate-400">演示链路</span>
                            {QA_STAGES.map((stage, index) => (
                                <span key={`qa-stage-${stage}`} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
                                    <span className="text-slate-400">{String(index + 1).padStart(2, '0')}</span>
                                    <span>{stage}</span>
                                </span>
                            ))}
                        </div>
                    </div>
                    <div className="flex w-full max-w-[540px] flex-col gap-3 xl:items-end">
                        <button
                            onClick={() => handleQuickStart()}
                            className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-blue px-5 py-3 text-sm font-semibold text-white shadow-glow-blue transition-smooth hover:bg-blue-600"
                        >
                            <Icon name="sparkles" className="h-4 w-4" />
                            一键进入演示
                        </button>
                        <p className="text-xs text-slate-500 xl:text-right">系统将自动载入示例病例并发起首轮追问，适合领导汇报和客户演示直接开场。</p>
                        <div className="flex w-full flex-wrap justify-end gap-2">
                            {QA_TEMPLATES.map(item => (
                                <button
                                    key={`hero-${item.label}`}
                                    onClick={() => handleQuickStart(item.prompt)}
                                    className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-smooth hover:bg-slate-50"
                                >
                                    {item.label}
                                </button>
                            ))}
                        </div>
                        <div className="grid w-full gap-3 sm:grid-cols-3">
                            {heroHighlights.map(item => (
                                <div key={item.label} className="demo-stat-card">
                                    <p className="demo-stat-label">{item.label}</p>
                                    <p className="demo-stat-value">{item.value}</p>
                                    <p className="demo-stat-helper">{item.helper}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.92fr)] gap-6 min-h-0 fade-in">
                <div className="glass border border-gray-200 rounded-[28px] shadow-soft flex flex-col transition-smooth">
                    <div className="flex items-center justify-between border-b px-4 py-3">
                        <h2 className="text-base font-semibold text-gray-800 flex items-center gap-2">
                            <Icon name="helpCircle" className="h-5 w-5 text-brand-blue" />
                            连续问答区
                        </h2>
                        <div className="text-xs flex items-center gap-2">
                            <button
                                onClick={() => handleQuickStart()}
                                className="inline-flex items-center gap-1 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-brand-blue"
                            >
                                <Icon name="play" className="h-3.5 w-3.5" />
                                一键演示
                            </button>
                            <ModeToggle mode={qaMode} onChange={setQaMode} />
                            <label className="flex items-center gap-1 text-gray-500">
                                <input type="checkbox" checked={persistContext} onChange={e => setPersistContext(e.target.checked)} className="rounded" />
                                连续追问
                            </label>
                        </div>
                    </div>
                    <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-white">
                        {messages.length === 0 && (
                            <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50/80 p-5 text-center">
                                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-brand-blue">
                                    <Icon name="sparkles" className="h-5 w-5" />
                                </div>
                                <h3 className="mt-3 text-base font-semibold text-gray-800">从一个高价值问题开始</h3>
                                <p className="mt-2 text-sm leading-7 text-gray-500">推荐直接载入示例病例并发起首轮追问，快速展示系统的记忆能力、解释能力和持续辅助价值。</p>
                                <div className="mt-4 flex flex-wrap justify-center gap-2">
                                    <button
                                        onClick={() => handleQuickStart()}
                                        className="inline-flex items-center gap-2 rounded-full bg-brand-blue px-4 py-2 text-sm font-semibold text-white shadow-glow-blue transition-smooth hover:bg-blue-600"
                                    >
                                        <Icon name="play" className="h-4 w-4" />
                                        一键进入演示
                                    </button>
                                    {QA_TEMPLATES.map(item => (
                                        <button
                                            key={`empty-${item.label}`}
                                            onClick={() => handleQuickStart(item.prompt)}
                                            className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-smooth hover:bg-slate-50"
                                        >
                                            {item.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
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
                            <span>连续追问：{persistContext ? '开启' : '关闭'}</span>
                            <button
                                onClick={handleSend}
                                disabled={!input.trim() || isReplying}
                                className="bg-brand-blue text-white px-4 py-2 rounded-lg text-sm font-semibold disabled:bg-gray-300 disabled:cursor-not-allowed transition-smooth shadow-glow-blue hover:shadow-strong"
                            >
                                提交问题
                            </button>
                        </div>
                    </div>
                </div>

                <div className="min-h-0 flex flex-col gap-6">
                    <div className="glass border border-gray-200 rounded-[28px] shadow-soft p-4 space-y-4 transition-smooth">
                        <div>
                            <div className="text-[11px] font-semibold tracking-[0.24em] text-gray-400 uppercase">演示提问模板</div>
                            <h3 className="mt-2 text-base font-semibold text-gray-800">一键切入高价值问题</h3>
                            <p className="mt-1 text-sm leading-6 text-gray-500">点击即会载入示例病例并直接发问；如需现场临时调整，再在输入框中自由补充。</p>
                        </div>
                        <div className="grid gap-2">
                            {QA_TEMPLATES.map(item => (
                                <button
                                    key={item.label}
                                    onClick={() => handleQuickStart(item.prompt)}
                                    className="flex items-center justify-between rounded-[18px] border border-slate-200 bg-white px-4 py-3 text-left transition-smooth hover:border-blue-200 hover:bg-blue-50/60"
                                >
                                    <span className="text-sm font-semibold text-gray-800">{item.label}</span>
                                    <span className="text-xs text-gray-500">直接发问</span>
                                </button>
                            ))}
                        </div>
                        <div className="space-y-2 text-sm">
                            <p className="text-gray-600">模式说明</p>
                            <ul className="text-xs text-gray-500 space-y-1 list-disc list-inside">
                                <li>摘要版：优先输出汇报可用的结论、依据和建议动作。</li>
                                <li>详述版：展开更多论证、风险解释和后续验证路径。</li>
                            </ul>
                        </div>
                    </div>

                    <div className="glass border border-gray-200 rounded-[28px] shadow-soft p-4 space-y-4 flex flex-col transition-smooth">
                        <div>
                            <div className="text-[11px] font-semibold tracking-[0.24em] text-gray-400 uppercase">上下文设置</div>
                            <h3 className="mt-2 text-base font-semibold text-gray-800">病例背景与关注重点</h3>
                        </div>
                        <div className="space-y-3 text-sm">
                            <ContextField label="当前主病种" value={context.primaryDisease} onChange={value => handleContextChange('primaryDisease', value)} placeholder="如：房颤 / 肺栓塞" />
                            <ContextField label="当前治疗 / 手术方案" value={context.surgeryPlan} onChange={value => handleContextChange('surgeryPlan', value)} placeholder="如：射频消融术 / 全直肠系膜切除术（TME）" />
                            <ContextField label="重点高危因素" value={context.riskFlags} onChange={value => handleContextChange('riskFlags', value)} placeholder="列出合并症、异常指标和围术期关注点" />
                            <ContextField label="补充证据" value={context.notes} onChange={value => handleContextChange('notes', value)} placeholder="可粘贴检查 / 检验信息、质控要求等" multiline />
                        </div>
                        <div className="bg-white border rounded-[22px] p-3 text-xs text-gray-600 flex-1 overflow-auto">
                            <p className="font-semibold text-gray-700 mb-1">最近追问摘要</p>
                            <pre className="whitespace-pre-wrap">{conversationSummary}</pre>
                        </div>
                        <button
                            onClick={() => handleTemplate(QA_TEMPLATES[0].prompt)}
                            className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-600 transition-smooth hover:bg-white"
                        >
                            <Icon name="edit" className="h-4 w-4" />
                            将“术前风险评估”填入提问框
                        </button>
                        <div className="text-xs text-gray-500 leading-6">
                            当前上下文仅影响后续回答逻辑，不会覆盖你手动输入的问题内容。
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const ModeToggle: React.FC<{ mode: QAMode; onChange: (mode: QAMode) => void }> = ({ mode, onChange }) => (
    <div className="inline-flex text-[11px] rounded-full border overflow-hidden">
        <button onClick={() => onChange('structured')} className={`px-2.5 py-1 ${mode === 'structured' ? 'bg-brand-blue text-white' : 'bg-white text-gray-500'}`}>摘要版</button>
        <button onClick={() => onChange('detailed')} className={`px-2.5 py-1 ${mode === 'detailed' ? 'bg-brand-blue text-white' : 'bg-white text-gray-500'}`}>详述版</button>
    </div>
);

const ContextField: React.FC<{ label: string; value: string; onChange: (value: string) => void; placeholder?: string; multiline?: boolean }> = ({ label, value, onChange, placeholder, multiline }) => (
    <label className="block text-sm text-gray-700">
        <span className="text-xs text-gray-500">{label}</span>
        {multiline ? (
            <textarea value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={3} className="mt-1 w-full border rounded-xl p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/40" />
        ) : (
            <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="mt-1 w-full border rounded-xl p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/40" />
        )}
    </label>
);

const QAChatBubble: React.FC<{ entry: QAEntry }> = ({ entry }) => {
    const isDoctor = entry.role === 'doctor';
    return (
        <div className={`flex ${isDoctor ? 'justify-end' : 'justify-start'} message-enter`}>
            <div className={`max-w-[80%] rounded-[22px] px-4 py-2.5 text-sm shadow-soft transition-smooth ${isDoctor ? 'bg-brand-blue text-white rounded-tr-none shadow-glow-blue' : 'glass border rounded-tl-none text-gray-700'}`}>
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
        '明确风险触发指标与监测阈值',
        '落实可执行的干预措施与责任科室',
    ];

    let content: string;
    if (mode === 'structured') {
        content = [
            `${prefix}${historyHint}，回答如下：`,
            `1. 核心判断：${question.slice(0, 60) || '根据当前提问梳理关键判断'}`,
            `2. 触发依据：${context.notes ? context.notes.slice(0, 50) : '建议根据缺口补齐影像、化验与关键阈值'}`,
            `3. 建议动作：${suggestions[Math.floor(Math.random() * suggestions.length)]}`,
        ].join('\n');
    } else {
        content = `${prefix}${historyHint}。针对“${question}”，建议从三层展开：\n- 先确认当前判断成立的依据，尤其是异常检查、关键指标和时间节点；\n- 再明确风险触发阈值，如血压、出血量、感染指标或器官功能变化；\n- 最后落实责任科室、下一步验证动作与留痕要求，保证结论可以进入讨论或质控流程。`;
    }

    return {
        id: `${Date.now()}-ai`,
        role: 'ai',
        content,
        timestamp: Date.now(),
    };
};
