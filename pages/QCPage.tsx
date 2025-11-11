
import React, { useState, useEffect, useRef } from 'react';
import { MOCK_PREOP_RECORD, formatRecordToString } from '../data';
import { ComplexQCResult, QCFinding, FindingSeverity } from '../types';
import { Icon } from '../components/common/Icon';
import { HButton } from '../components/ui/HButton';
import { runQCAnalysisWithFallback } from '../lib/ai';
import { marked } from 'marked';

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

    return (
        <div className="p-6 h-full flex flex-col">
            <header className="mb-6 flex-shrink-0">
                <h1 className="text-3xl font-bold text-gray-800 tracking-tight">文书质控中心</h1>
                <p className="text-gray-500">粘贴文书（支持 Markdown），系统按“完整性/规范性/逻辑性/风险/建议”进行五段式质控。</p>
            </header>
            <div className="glass p-6 rounded-xl shadow-medium border border-gray-200 flex-1 flex flex-col overflow-hidden card-hover transition-smooth">
                {scanStatus === 'idle' && <IdleView onStartScan={handleStartScan} recordText={recordText} setRecordText={setRecordText} error={error} />}
                {scanStatus === 'scanning' && <ScanningView progress={progress} message={message} />}
                {scanStatus === 'completed' && qcResult && <CompletedView result={qcResult} recordText={recordText} onReset={handleReset} />}
            </div>
        </div>
    );
};

const IdleView: React.FC<{ onStartScan: () => void, recordText: string, setRecordText: (t: string) => void, error: string | null }> = ({ onStartScan, recordText, setRecordText, error }) => {
    const [tab, setTab] = useState<'edit'|'preview'>('edit');
    const rendered = { __html: marked.parse(recordText || '') as string };
    return (
        <div className="flex flex-col h-full">
            <div className="flex items-center justify-between mb-2">
                <label htmlFor="record-input" className="text-lg font-semibold text-gray-800">待质控文书</label>
                <div className="space-x-2">
                    <HButton onClick={() => setTab('edit')} className={`text-sm px-3 py-1.5 rounded-md border ${tab==='edit'?'bg-white text-brand-blue border-brand-blue':'bg-white text-gray-600 hover:bg-white'}`}>编辑</HButton>
                    <HButton onClick={() => setTab('preview')} className={`text-sm px-3 py-1.5 rounded-md border ${tab==='preview'?'bg-white text-brand-blue border-brand-blue':'bg-white text-gray-600 hover:bg-white'}`}>预览</HButton>
                </div>
            </div>
            <div className="flex-1 border rounded-lg bg-white overflow-hidden">
                {tab === 'edit' ? (
                    <textarea
                        id="record-input"
                        value={recordText}
                        onChange={e => setRecordText(e.target.value)}
                        placeholder="请粘贴待质控的文书内容（支持 Markdown）"
                        className="w-full h-full p-3.5 border-0 focus:outline-none text-sm font-mono resize-none"
                    />
                ) : (
                    <div className="p-4 prose max-w-full overflow-auto" dangerouslySetInnerHTML={rendered} />
                )}
            </div>
            {error && <p className="text-danger text-sm mt-2 text-center">{error}</p>}
            <div className="mt-4 text-center">
                <HButton onClick={onStartScan} className="bg-brand-blue text-white font-semibold py-3 px-8 rounded-xl hover:bg-blue-600 transition-smooth shadow-glow-blue text-lg disabled:bg-gray-400 disabled:cursor-not-allowed" disabled={!recordText.trim()}>
                    <Icon name="search" className="inline-block h-5 w-5 mr-2" />
                    开始质控
                </HButton>
            </div>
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
        <p className="text-2xl font-mono font-bold mt-4 bg-gradient-to-r from-blue-600 to-brand-blue bg-clip-text text-transparent">{Math.round(progress)}%</p>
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
                <h2 className="text-2xl font-bold text-gray-800">质控报告</h2>
                <HButton onClick={onReset} className="bg-gray-600 text-white font-bold py-2 px-4 rounded-lg hover:bg-gray-700 transition-smooth shadow-medium hover:shadow-strong">
                    扫描新病历
                </HButton>
            </div>

            <div className="glass-blue rounded-lg p-4 mb-6 border border-blue-200 grid grid-cols-12 gap-6 items-center flex-shrink-0 shadow-soft">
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
                        <HButton onClick={() => setView('preview')} className={`text-xs px-2 py-1 rounded border ${view==='preview'?'text-brand-blue border-brand-blue':'text-gray-600 bg-white'}`}>预览</HButton>
                        <HButton onClick={() => setView('highlight')} className={`text-xs px-2 py-1 rounded border ${view==='highlight'?'text-brand-blue border-brand-blue':'text-gray-600 bg-white'}`}>定位</HButton>
                      </div>
                    </div>
                    <div className="p-4 overflow-y-auto">
                        {view === 'preview' ? (
                          <div className="prose max-w-none" dangerouslySetInnerHTML={{ __html: marked.parse(recordText||'') as string }} />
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
