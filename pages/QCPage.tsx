
import React, { useState, useEffect, useRef } from 'react';
import { MOCK_PREOP_RECORD, formatRecordToString } from '../data';
import { ComplexQCResult, QCFinding, FindingSeverity } from '../types';
import { Icon } from '../components/common/Icon';
import { runQCAnalysisWithFallback } from '../lib/ai';
import { marked } from 'marked';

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

const SCAN_MESSAGES = [
    '正在初始化质控引擎...',
    '正在载入文书...',
    '完整性检查中...',
    '规范性与术语验证中...',
    '逻辑一致性分析中...',
    '风险点识别中...',
    '正在生成结构化报告...',
    '分析完成'
];

const QC_PROOF_POINTS = [
    '导入文书后自动完成完整性、规范性、逻辑性与风险复核。',
    '每一项问题均可定位到原文片段，便于现场说明问题来源。',
    '综合评分、整改建议与留痕报告同步输出。',
];

const QC_STAGES = ['导入文书', '执行五段式扫描', '定位问题片段', '输出整改建议'];

const defaultRecordText = formatRecordToString(MOCK_PREOP_RECORD);

export const QCPage: React.FC = () => {
    const [recordText, setRecordText] = useState(defaultRecordText);
    const [scanStatus, setScanStatus] = useState<'idle' | 'scanning' | 'completed'>('idle');
    const [progress, setProgress] = useState(0);
    const [message, setMessage] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [qcResult, setQcResult] = useState<ComplexQCResult | null>(null);

    useEffect(() => {
        if (scanStatus === 'scanning') {
            let messageIndex = 0;
            setMessage(SCAN_MESSAGES[0]);

            const interval = setInterval(() => {
                setProgress(prev => {
                    const next = prev + Math.random() * 10 + 5;
                    if (next >= 99) { // Stop just before 100 to wait for API
                        clearInterval(interval);
                        return 99;
                    }
                    
                    const nextMessageIndex = Math.floor(next / (100 / (SCAN_MESSAGES.length - 2)));
                    if (nextMessageIndex > messageIndex) {
                        messageIndex = nextMessageIndex;
                        setMessage(SCAN_MESSAGES[messageIndex]);
                    }
                    
                    return next;
                });
            }, 400);

            return () => clearInterval(interval);
        }
    }, [scanStatus]);

    const handleStartScan = async () => {
        if (!recordText.trim()) {
            setError('请输入待质控的文书内容。');
            return;
        }
        setError(null);
        setProgress(0);
        setScanStatus('scanning');
        
        try {
            const result = await runQCAnalysisWithFallback(recordText);
            setQcResult(result);
            setMessage(SCAN_MESSAGES[SCAN_MESSAGES.length - 1]);
            setProgress(100);
            setTimeout(() => setScanStatus('completed'), 800);
        } catch (e) {
            console.error(e);
            setError('AI分析失败，请稍后重试。可能是网络问题或API密钥无效。');
            setScanStatus('idle');
        }
    };

    const handleReset = () => {
        setScanStatus('idle');
        setProgress(0);
        setQcResult(null);
        setError(null);
    };

    const qcHighlights = [
        {
            label: '演示文书',
            value: recordText.trim() ? '已载入' : '待录入',
            helper: recordText.trim() ? '默认病例可直接启动复核' : '请先补充待复核文书',
        },
        {
            label: '扫描维度',
            value: '5 项',
            helper: '完整性、规范性、逻辑性、风险与整改建议',
        },
        {
            label: '演示结果',
            value: '报告',
            helper: '同步输出评分、问题定位与整改提示',
        },
    ];

    return (
        <div className="demo-page h-full">
            <section className="demo-page-hero">
                <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0">
                        <span className="demo-page-kicker">规范质控</span>
                        <h1 className="demo-page-title mt-4">文书质控与风险复核</h1>
                        <p className="demo-page-summary">导入既有文书后立即完成结构化扫描，现场展示问题定位、风险提示与整改建议，突出平台的规范治理能力。</p>
                        <div className="mt-4 flex flex-wrap gap-2">
                            {QC_PROOF_POINTS.map(item => (
                                <span key={item} className="inline-flex items-center rounded-full border border-slate-200 bg-white/78 px-3 py-1.5 text-xs font-medium text-slate-600">
                                    {item}
                                </span>
                            ))}
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-slate-400">演示链路</span>
                            {QC_STAGES.map((stage, index) => (
                                <span key={`qc-stage-${stage}`} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
                                    <span className="text-slate-400">{String(index + 1).padStart(2, '0')}</span>
                                    <span>{stage}</span>
                                </span>
                            ))}
                        </div>
                    </div>
                    <div className="flex w-full max-w-[540px] flex-col gap-3 xl:items-end">
                        <button
                            onClick={handleStartScan}
                            disabled={!recordText.trim()}
                            className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-blue px-5 py-3 text-sm font-semibold text-white shadow-glow-blue transition-smooth hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed"
                        >
                            <Icon name="play" className="h-4 w-4" />
                            一键启动复核
                        </button>
                        <p className="text-xs text-slate-500 xl:text-right">默认已载入演示文书，可直接展示“导入-扫描-定位-建议”全流程。</p>
                        <div className="grid w-full gap-3 sm:grid-cols-3">
                            {qcHighlights.map(item => (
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
            <div className="glass p-6 rounded-[28px] flex-1 flex flex-col overflow-hidden">
                {scanStatus === 'idle' && (
                    <IdleView
                        onStartScan={handleStartScan}
                        onRestoreDemo={() => setRecordText(defaultRecordText)}
                        recordText={recordText}
                        setRecordText={setRecordText}
                        error={error}
                    />
                )}
                {scanStatus === 'scanning' && <ScanningView progress={progress} message={message} />}
                {scanStatus === 'completed' && qcResult && <CompletedView result={qcResult} recordText={recordText} onReset={handleReset} />}
            </div>
        </div>
    );
};

const IdleView: React.FC<{ onStartScan: () => void, onRestoreDemo: () => void, recordText: string, setRecordText: (t: string) => void, error: string | null }> = ({ onStartScan, onRestoreDemo, recordText, setRecordText, error }) => {
    const [tab, setTab] = useState<'edit'|'preview'>('edit');
    const rendered = { __html: renderSafeMarkdown(recordText || '') };
    return (
        <div className="flex flex-col h-full">
            <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                    <div className="text-[11px] font-semibold tracking-[0.24em] text-gray-400 uppercase">演示起手</div>
                    <h2 className="mt-2 text-xl font-semibold text-gray-800">待复核文书已就绪</h2>
                    <p className="mt-1 text-sm leading-6 text-gray-500">建议保留默认病例，直接启动复核；也可现场修改文书后再次扫描，展示系统对不同输入的响应能力。</p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">默认演示文书已载入</span>
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">点击发现项可回定位原文</span>
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">综合评分同步输出</span>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button onClick={onRestoreDemo} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition-smooth hover:bg-slate-50">
                        <Icon name="fileSignature" className="h-4 w-4" />
                        恢复演示文书
                    </button>
                    <button onClick={onStartScan} className="inline-flex items-center gap-2 rounded-full bg-brand-blue px-5 py-2.5 text-sm font-semibold text-white shadow-glow-blue transition-smooth hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed" disabled={!recordText.trim()}>
                        <Icon name="search" className="h-4 w-4" />
                        启动质控复核
                    </button>
                </div>
            </div>
            <div className="flex items-center justify-between mb-2">
                <label htmlFor="record-input" className="text-lg font-semibold text-gray-800">待复核文书</label>
                <div className="space-x-2">
                    <button onClick={() => setTab('edit')} className={`text-sm px-3 py-1.5 rounded-md border ${tab==='edit'?'bg-white text-brand-blue border-brand-blue':'bg-white text-gray-600 hover:bg-white'}`}>录入文书</button>
                    <button onClick={() => setTab('preview')} className={`text-sm px-3 py-1.5 rounded-md border ${tab==='preview'?'bg-white text-brand-blue border-brand-blue':'bg-white text-gray-600 hover:bg-white'}`}>结构预览</button>
                </div>
            </div>
            <div className="flex-1 border rounded-lg bg-white overflow-hidden">
                {tab === 'edit' ? (
                    <textarea
                        id="record-input"
                        value={recordText}
                        onChange={e => setRecordText(e.target.value)}
                        placeholder="请粘贴待复核的文书内容（支持 Markdown）"
                        className="w-full h-full p-3.5 border-0 focus:outline-none text-sm font-mono resize-none"
                    />
                ) : (
                    <div className="p-4 prose max-w-full overflow-auto" dangerouslySetInnerHTML={rendered} />
                )}
            </div>
            {error && <p className="text-danger text-sm mt-2 text-center">{error}</p>}
        </div>
    );
};

const ScanningView: React.FC<{ progress: number; message: string }> = ({ progress, message }) => (
    <div className="w-full max-w-lg text-center m-auto fade-in">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-full glass-blue shadow-glow-blue mb-6">
            <Icon name="loader" className="h-12 w-12 text-brand-blue animate-spin" />
        </div>
        <h2 className="text-xl font-bold text-gray-800 mb-4">{message}</h2>
        <div className="w-full bg-gray-50 rounded-full h-4 overflow-hidden shadow-inner">
            <div
                className="h-4 rounded-full transition-all duration-300 ease-linear bg-gradient-to-r from-blue-500 via-blue-600 to-brand-blue shadow-glow-blue"
                style={{ width: `${progress}%` }}
            ></div>
        </div>
        <p className="mt-4 text-2xl font-semibold text-brand-blue">{Math.round(progress)}%</p>
    </div>
);

const HighlightedText: React.FC<{ text: string; finding: QCFinding | null }> = ({ text, finding }) => {
    const scrollRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [finding]);

    if (!finding || !finding.excerpt || !text.includes(finding.excerpt)) {
        return <pre className="text-sm text-gray-700 whitespace-pre-wrap font-sans">{text}</pre>;
    }

    const parts = text.split(new RegExp(`(${finding.excerpt})`, 'gi'));

    return (
        <pre className="text-sm text-gray-700 whitespace-pre-wrap font-sans">
            {parts.map((part, i) =>
                part.toLowerCase() === finding.excerpt.toLowerCase() ? (
                    <span key={i} ref={i === 1 ? scrollRef : null} className="bg-yellow-200 rounded px-1 py-0.5">{part}</span>
                ) : (
                    <span key={i}>{part}</span>
                )
            )}
        </pre>
    );
};

const CompletedView: React.FC<{ result: ComplexQCResult; recordText: string; onReset: () => void }> = ({ result, recordText, onReset }) => {
    const [activeFinding, setActiveFinding] = useState<QCFinding | null>(null);
    const [view, setView] = useState<'preview'|'highlight'>('preview');
    const severityCounts = result.findings.reduce((acc, finding) => {
        acc[finding.severity] = (acc[finding.severity] || 0) + 1;
        return acc;
    }, {} as Record<FindingSeverity, number>);

    return (
        <div className="w-full flex flex-col h-full">
            <div className="flex justify-between items-center mb-4 flex-shrink-0">
                <h2 className="text-2xl font-bold text-gray-800">质控复核报告</h2>
                <button onClick={onReset} className="bg-gray-600 text-white font-bold py-2 px-4 rounded-2xl hover:bg-gray-700 transition-smooth shadow-medium hover:shadow-strong">
                    扫描新文书
                </button>
            </div>

            <div className="glass-blue rounded-[24px] p-4 mb-6 border border-blue-200 grid grid-cols-12 gap-6 items-center flex-shrink-0 shadow-soft">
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

            <div className="flex-1 grid grid-cols-1 lg:grid-cols-5 gap-6 overflow-hidden">
                <div className="lg:col-span-3 glass border border-gray-200 rounded-lg flex flex-col overflow-hidden shadow-soft">
                    <div className="p-4 border-b bg-white flex items-center justify-between flex-shrink-0">
                      <h3 className="text-lg font-semibold">病历原文</h3>
                      <div className="space-x-2">
                        <button onClick={() => setView('preview')} className={`text-xs px-2 py-1 rounded border ${view==='preview'?'text-brand-blue border-brand-blue':'text-gray-600 bg-white'}`}>预览</button>
                        <button onClick={() => setView('highlight')} className={`text-xs px-2 py-1 rounded border ${view==='highlight'?'text-brand-blue border-brand-blue':'text-gray-600 bg-white'}`}>定位</button>
                      </div>
                    </div>
                    <div className="p-4 overflow-y-auto">
                        {view === 'preview' ? (
                          <div className="prose max-w-none" dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(recordText || '') }} />
                        ) : (
                          <HighlightedText text={recordText} finding={activeFinding} />
                        )}
                    </div>
                </div>
                <div className="lg:col-span-2 flex flex-col overflow-hidden">
                    <h3 className="text-lg font-semibold p-4 glass border-b rounded-t-lg flex-shrink-0">发现项 ({result.findings.length})</h3>
                    <div className="overflow-y-auto space-y-3 glass p-2 rounded-b-lg border-x border-b">
                         {result.findings.length > 0 ? result.findings.map(finding => 
                           <div key={finding.id} onClick={() => setActiveFinding(finding)} className="cursor-pointer">
                                <FindingCard finding={finding} isActive={activeFinding?.id === finding.id} />
                           </div>
                         ) : <div className="p-4 text-center text-gray-500">未发现显著问题。建议仍补充签名/落款、随访计划与风险提示等要素。</div>}
                    </div>
                </div>
            </div>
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

const FindingCard: React.FC<{ finding: QCFinding; isActive?: boolean }> = ({ finding, isActive = false }) => {
    const details = SEVERITY_DETAILS[finding.severity];
    const activeClasses = isActive ? 'ring-2 ring-brand-blue shadow-strong scale-[1.02]' : 'border shadow-soft';
    return (
        <div className={`border-l-4 rounded-r-lg p-3 transition-smooth cursor-pointer hover:shadow-medium ${details.bg.replace('bg-', 'border-').replace('100', '500')} ${activeClasses}`}>
            <div className="flex items-center text-xs font-bold mb-2">
                <span className={`px-2 py-0.5 rounded-full ${details.bg} ${details.color}`}>{finding.severity}</span>
                <span className="ml-2 text-gray-500">{finding.category}</span>
            </div>
            <p className="font-semibold text-sm text-gray-800 mb-2">{finding.issue}</p>
            {finding.excerpt && (
                 <p className="text-xs text-gray-600 border-l-2 border-gray-300 pl-2 italic my-2">"{finding.excerpt}"</p>
            )}
            <p className="text-sm text-green-800 bg-green-50 p-2 rounded-md"><span className="font-bold">建议:</span> {finding.suggestion}</p>
            {finding.reference && (
                 <p className="text-xs text-gray-400 mt-2">参考: {finding.reference}</p>
            )}
        </div>
    )
};
