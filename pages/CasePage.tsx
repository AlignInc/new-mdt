import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { perioperativePatients, type PerioperativeAlert } from '../lib/perioperativeData';
import { useCaseMetadata } from '../lib/caseMetadata';
import { exportJSON } from '../lib/export';
import { regeneratePerioperativeSuggestion } from '../lib/ai';

type StageKey = 'preoperative' | 'intraoperative' | 'postoperative';
type CompletedActions = Record<StageKey, string[]>;
type CaseFlowSnapshot = {
  completedActions: CompletedActions;
  latestMessage: string;
  actionLog: string[];
};

const stageCards: Array<{ key: StageKey; label: '术前' | '术中' | '术后'; status: string; hint: string }> = [
  { key: 'preoperative', label: '术前', status: '专家讨论与风险评估', hint: '资料识别、模型总结、高危因素、术前讨论记录' },
  { key: 'intraoperative', label: '术中', status: '实时监测与风险报警', hint: '监测数据、风险报警、处置建议、处理确认' },
  { key: 'postoperative', label: '术后', status: '二次干预与并发症预防', hint: '多方信息汇总、复查计划、护理随访、风险关闭' },
];

const stageKeyByLabel: Record<'术前' | '术中' | '术后', StageKey> = {
  术前: 'preoperative',
  术中: 'intraoperative',
  术后: 'postoperative',
};

const stageActions: Record<StageKey, Array<{ label: string; result: string }>> = {
  preoperative: [
    { label: '资料识别', result: '已完成患者资料和专家谈话整理，识别主持人、外科、麻醉和护理意见。' },
    { label: '模型总结', result: '已生成专家意见摘要，提取主要风险点和围术期管理重点。' },
    { label: '生成术前讨论记录', result: '已生成标准术前讨论记录草稿，可继续人工修订。' },
    { label: '医生确认', result: '医生已确认术前评估结果，术前节点进入完成状态。' },
  ],
  intraoperative: [
    { label: '接入监测数据', result: '已接入生理电和生命体征监测数据，进入实时跟踪状态。' },
    { label: '确认报警与建议', result: '已确认当前风险报警，并生成术中处置建议。' },
    { label: '标记处置完成', result: '已关闭本轮报警，患者转入持续观察。' },
  ],
  postoperative: [
    { label: '生成二次干预计划', result: '已结合术前评估、术中报警和术后恢复信息生成二次干预计划。' },
    { label: '分配复查随访', result: '已分配复查、护理观察和专科随访任务。' },
    { label: '关闭风险', result: '已关闭已处理风险，保留未关闭事项进入后续随访。' },
  ],
};

const formatTime = () => new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
const createEmptyCompletedActions = (): CompletedActions => ({
  preoperative: [],
  intraoperative: [],
  postoperative: [],
});
const getAlertStorageKey = (patientId: string, alertId: string) => `perioperative-alert-confirmed:${patientId}:${alertId}`;
const stageIndexByKey: Record<StageKey, number> = {
  preoperative: 0,
  intraoperative: 1,
  postoperative: 2,
};
const stageIndexByLabel: Record<'术前' | '术中' | '术后', number> = {
  术前: 0,
  术中: 1,
  术后: 2,
};
const getPatientAlerts = (patient: NonNullable<(typeof perioperativePatients)[number]>) => [
  ...patient.intraoperativeMonitoring.alerts,
  ...patient.postoperativeAssessment.alerts,
];

export const CasePage: React.FC = () => {
  const { patientId } = useParams();
  const patient = perioperativePatients.find((item) => item.id === patientId);
  const { setCaseNumber, resetCaseNumber } = useCaseMetadata();
  const [activeStage, setActiveStage] = React.useState<StageKey>('preoperative');
  const [completedActions, setCompletedActions] = React.useState<CompletedActions>(createEmptyCompletedActions);
  const [latestMessage, setLatestMessage] = React.useState('请选择阶段或点击业务按钮，系统会在这里记录处理结果。');
  const [actionLog, setActionLog] = React.useState<string[]>([]);
  const [showReasoning, setShowReasoning] = React.useState(true);
  const [showDiscussionRecord, setShowDiscussionRecord] = React.useState(false);
  const [activeAlert, setActiveAlert] = React.useState<PerioperativeAlert | null>(null);
  const [confirmedAlertIds, setConfirmedAlertIds] = React.useState<string[]>([]);
  const [onlineResult, setOnlineResult] = React.useState('');
  const [onlineError, setOnlineError] = React.useState('');
  const [isRegenerating, setIsRegenerating] = React.useState(false);

  React.useEffect(() => {
    if (!patient) {
      resetCaseNumber();
      return;
    }

    setCaseNumber(patient.inpatientNo);
    setActiveStage(stageKeyByLabel[patient.stage]);
    setConfirmedAlertIds(
      getPatientAlerts(patient)
        .filter((alert) => alert.confirmed || window.sessionStorage.getItem(getAlertStorageKey(patient.id, alert.id)))
        .map((alert) => alert.id),
    );
    const stored = window.sessionStorage.getItem(`perioperative-case-flow:${patient.id}`);
    if (stored) {
      const snapshot = JSON.parse(stored) as CaseFlowSnapshot;
      setCompletedActions(snapshot.completedActions);
      setLatestMessage(snapshot.latestMessage);
      setActionLog(snapshot.actionLog);
      return resetCaseNumber;
    }

    const nextCompletedActions = createEmptyCompletedActions();
    const nextMessage = `已打开 ${patient.name} 的围手术期业务流，当前阶段为${patient.stage}。`;
    const nextActionLog = [`${formatTime()} 已载入患者 ${patient.name}（${patient.inpatientNo}）业务流。`];
    setCompletedActions(nextCompletedActions);
    setLatestMessage(nextMessage);
    setActionLog(nextActionLog);
    window.sessionStorage.setItem(
      `perioperative-case-flow:${patient.id}`,
      JSON.stringify({
        completedActions: nextCompletedActions,
        latestMessage: nextMessage,
        actionLog: nextActionLog,
      }),
    );

    return resetCaseNumber;
  }, [patient, resetCaseNumber, setCaseNumber]);

  React.useEffect(() => {
    if (!patient) return;
    const currentStageIndex = stageIndexByLabel[patient.stage];
    const alerts = getPatientAlerts(patient)
      .filter((alert) => stageIndexByLabel[alert.stage] <= currentStageIndex)
      .sort((first, second) => {
        if (first.stage === patient.stage && second.stage !== patient.stage) return -1;
        if (first.stage !== patient.stage && second.stage === patient.stage) return 1;
        return stageIndexByLabel[first.stage] - stageIndexByLabel[second.stage];
      });
    const nextAlert = alerts.find((alert) => !confirmedAlertIds.includes(alert.id));
    setActiveAlert(nextAlert || null);
  }, [confirmedAlertIds, patient]);

  if (!patient) {
    return (
      <div className="p-5 sm:p-6 lg:p-8">
        <section className="demo-surface rounded-lg border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-500">未找到患者</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-950">请先从患者列表选择一名 4 级手术患者</h2>
          <p className="mt-2 text-sm text-slate-600">业务流必须绑定患者身份，避免把建议、报警和文书记录到错误患者。</p>
          <Link to="/worklist" className="action-primary mt-6 inline-flex h-11 items-center justify-center rounded-md px-4 text-sm font-semibold">
            返回患者列表
          </Link>
        </section>
      </div>
    );
  }

  const active = stageCards.find((stage) => stage.key === activeStage) || stageCards[0];
  const currentStageIndex = stageCards.findIndex((stage) => stage.label === patient.stage);
  const activeStageIndex = stageIndexByKey[activeStage];
  const isActiveStageFuture = activeStageIndex > currentStageIndex;
  const activeActions = stageActions[activeStage];
  const activeCompleted = completedActions[activeStage];
  const activeProgress = `${activeCompleted.length}/${activeActions.length}`;
  const getOpenAlertCount = (alerts: PerioperativeAlert[]) =>
    alerts.filter((alert) => !confirmedAlertIds.includes(alert.id) && !alert.confirmed).length;

  const saveFlowSnapshot = (nextCompletedActions: CompletedActions, nextMessage: string, nextActionLog: string[]) => {
    window.sessionStorage.setItem(
      `perioperative-case-flow:${patient.id}`,
      JSON.stringify({
        completedActions: nextCompletedActions,
        latestMessage: nextMessage,
        actionLog: nextActionLog,
      }),
    );
  };

  const handleStageSelect = (stage: (typeof stageCards)[number]) => {
    const futureStage = stageIndexByKey[stage.key] > currentStageIndex;
    const message = futureStage
      ? `${patient.name}尚未进入${stage.label}阶段，暂无真实记录。`
      : `正在查看${patient.name}的${stage.label}节点：${stage.hint}。`;
    setActiveStage(stage.key);
    setShowDiscussionRecord(false);
    setOnlineResult('');
    setOnlineError('');
    setLatestMessage(message);
    saveFlowSnapshot(completedActions, message, actionLog);
  };

  const handleAction = (index: number, label: string, result: string) => {
    const alreadyDone = activeCompleted.includes(label);
    if (!alreadyDone && index > activeCompleted.length) {
      const requiredAction = activeActions[activeCompleted.length];
      const message = `${patient.name}：请先完成“${requiredAction.label}”，再继续“${label}”。`;
      const nextActionLog = [`${formatTime()} ${active.label}｜顺序提示：${message}`, ...actionLog].slice(0, 8);
      setLatestMessage(message);
      setActionLog(nextActionLog);
      saveFlowSnapshot(completedActions, message, nextActionLog);
      return;
    }

    const nextCompletedActions = alreadyDone
      ? completedActions
      : {
          ...completedActions,
          [activeStage]: [...activeCompleted, label],
        };
    const message = alreadyDone ? `${patient.name}：已复核${active.label}动作“${label}”。` : `${patient.name}：${result}`;
    const nextActionLog = [`${formatTime()} ${active.label}｜${label}：${alreadyDone ? '已复核该动作。' : result}`, ...actionLog].slice(0, 8);
    setCompletedActions(nextCompletedActions);
    setLatestMessage(message);
    setActionLog(nextActionLog);
    saveFlowSnapshot(nextCompletedActions, message, nextActionLog);
  };

  const handleExportPatientFlow = () => {
    exportJSON(
      {
        exportedAt: new Date().toISOString(),
        patient,
        completedActions,
        latestMessage,
        actionLog,
      },
      `${patient.name}-围手术期业务流.json`,
    );
    const message = `已导出 ${patient.name} 的术前-术中-术后业务流结构化资料。`;
    const nextActionLog = [`${formatTime()} 全流程｜导出：${message}`, ...actionLog].slice(0, 8);
    setLatestMessage(message);
    setActionLog(nextActionLog);
    saveFlowSnapshot(completedActions, message, nextActionLog);
  };

  const handleConfirmAlert = () => {
    if (!activeAlert) return;
    window.sessionStorage.setItem(getAlertStorageKey(patient.id, activeAlert.id), '1');
    setConfirmedAlertIds((ids) => ids.includes(activeAlert.id) ? ids : [...ids, activeAlert.id]);
    const message = `${patient.name}：已确认${activeAlert.stage}报警“${activeAlert.title}”，开始按建议处理。`;
    const nextActionLog = [`${formatTime()} ${activeAlert.stage}｜报警确认：${message}`, ...actionLog].slice(0, 8);
    setLatestMessage(message);
    setActionLog(nextActionLog);
    saveFlowSnapshot(completedActions, message, nextActionLog);
    setActiveAlert(null);
  };

  const handleRegenerate = async () => {
    if (isActiveStageFuture) {
      setOnlineResult('');
      setOnlineError(`患者尚未进入${active.label}阶段，暂无可重新生成的真实记录。`);
      return;
    }

    setIsRegenerating(true);
    setOnlineResult('');
    setOnlineError('');
    const context = activeStage === 'preoperative'
      ? [
          `术前评分：${patient.preoperativeAssessment.score}`,
          `高危因素：${patient.preoperativeAssessment.factors.join('；')}`,
          `当前处置建议：${patient.preoperativeAssessment.recommendations.join('；')}`,
        ].join('\n')
      : activeStage === 'intraoperative'
        ? [
            patient.intraoperativeMonitoring.summary,
            `监测数据：${patient.intraoperativeMonitoring.vitals.map((vital) => `${vital.time} 血压${vital.bloodPressure} 心率${vital.heartRate} SpO2${vital.spo2}% 出血${vital.bleeding} 风险${vital.riskScore}`).join('；')}`,
            `报警：${patient.intraoperativeMonitoring.alerts.map((alert) => `${alert.message} 建议：${alert.recommendation}`).join('；') || '无'}`,
          ].join('\n')
        : [
            `术后评分：${patient.postoperativeAssessment.score}`,
            `并发症风险：${patient.postoperativeAssessment.complications.map((item) => `${item.name}${item.probability}`).join('；')}`,
            `检验恢复：${patient.postoperativeAssessment.labs.map((lab) => `${lab.item}${lab.value}${lab.status}`).join('；')}`,
            `当前建议：${patient.postoperativeAssessment.recommendations.join('；')}`,
          ].join('\n');

    try {
      const result = await regeneratePerioperativeSuggestion({
        patientName: patient.name,
        department: patient.department,
        surgeryName: patient.surgeryName,
        stage: active.label,
        context,
      });
      setOnlineResult(result);
      const message = `${patient.name}：已完成${active.label}在线重新推理。`;
      const nextActionLog = [`${formatTime()} ${active.label}｜在线推理：${message}`, ...actionLog].slice(0, 8);
      setLatestMessage(message);
      setActionLog(nextActionLog);
      saveFlowSnapshot(completedActions, message, nextActionLog);
    } catch {
      setOnlineError('在线生成失败，保留当前演示结果。');
    } finally {
      setIsRegenerating(false);
    }
  };

  const renderAlertCard = (alert: PerioperativeAlert) => {
    const confirmed = confirmedAlertIds.includes(alert.id) || alert.confirmed;
    const alertStateLabel = confirmed ? '已确认' : '未关闭';
    return (
      <div
        key={alert.id}
        className={`rounded-md border px-4 py-3 ${
          confirmed
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : alert.type === 'critical'
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
        }`}
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-semibold">{alert.title}</p>
            <p className="mt-1 text-sm leading-6">{alert.message}</p>
          </div>
          <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold">
            {alertStateLabel} · 风险评分 {alert.riskScore}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {alert.factors.map((factor) => (
            <span key={factor} className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold">
              {factor}
            </span>
          ))}
        </div>
        <p className="mt-3 border-t border-current/10 pt-3 text-sm font-semibold">AI处置建议：{alert.recommendation}</p>
      </div>
    );
  };

  const renderStageResult = () => {
    if (isActiveStageFuture) {
      return (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
          <p className="text-sm font-semibold text-slate-500">{active.label}阶段记录</p>
          <h4 className="mt-2 text-xl font-semibold text-slate-950">尚未进入该阶段</h4>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            当前患者真实进度为{patient.stage}，系统暂未生成{active.label}阶段的监测、报警或处置记录。
          </p>
        </div>
      );
    }

    if (activeStage === 'preoperative') {
      const assessment = patient.preoperativeAssessment;
      return (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500">术前评估生成结果</p>
              <h4 className="mt-2 text-xl font-semibold text-slate-950">{assessment.level} · {assessment.score} 分</h4>
              <p className="mt-2 text-sm text-slate-500">生成时间：{assessment.generatedAt}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setShowReasoning((value) => !value)} className="action-secondary inline-flex min-h-10 items-center justify-center rounded-md border px-3 py-2 text-sm font-semibold">
                {showReasoning ? '收起推理' : '查看推理'}
              </button>
              <button type="button" onClick={() => setShowDiscussionRecord((value) => !value)} className="action-primary inline-flex min-h-10 items-center justify-center rounded-md px-3 py-2 text-sm font-semibold">
                {showDiscussionRecord ? '收起记录' : '术前讨论记录'}
              </button>
            </div>
          </div>
          <div className="mt-5 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="text-sm font-semibold text-slate-950">高危因素</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {assessment.factors.map((factor) => (
                  <span key={factor} className="risk-chip-high rounded-full px-3 py-1 text-xs font-semibold">{factor}</span>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-950">处置建议</p>
              <div className="mt-3 grid gap-2">
                {assessment.recommendations.map((item, index) => (
                  <div key={item} className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm leading-6 text-slate-700">
                    <span className="mr-2 text-xs font-semibold text-slate-400">{index + 1}</span>{item}
                  </div>
                ))}
              </div>
            </div>
          </div>
          {showReasoning && (
            <div className="mt-5 border-t border-slate-200 pt-5">
              <p className="text-sm font-semibold text-slate-950">推理过程</p>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {assessment.reasoningSteps.map((step, index) => (
                  <div key={step.title} className="rounded-md border border-blue-100 bg-white px-4 py-3 text-sm leading-6 text-slate-700">
                    <p className="font-semibold text-blue-800">{index + 1}. {step.title}</p>
                    <p className="mt-1">{step.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          {showDiscussionRecord && (
            <div className="mt-5 rounded-md border border-slate-200 bg-white px-4 py-4">
              <p className="text-sm font-semibold text-slate-950">术前讨论记录</p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700">{assessment.discussionRecord}</p>
            </div>
          )}
        </div>
      );
    }

    if (activeStage === 'intraoperative') {
      const monitoring = patient.intraoperativeMonitoring;
      return (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500">术中监测生成结果</p>
              <h4 className="mt-2 text-xl font-semibold text-slate-950">实时监测与报警记录</h4>
              <p className="mt-2 text-sm leading-6 text-slate-600">{monitoring.summary}</p>
            </div>
            <span className="state-chip-info rounded-md border px-3 py-2 text-xs font-semibold">
              监测 {monitoring.vitals.length} 次 / 未关闭 {getOpenAlertCount(monitoring.alerts)} / 共 {monitoring.alerts.length}
            </span>
          </div>
          <div className="mt-5 overflow-hidden rounded-md border border-slate-200 bg-white">
            <div className="grid grid-cols-7 gap-2 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-500">
              <span>时间</span>
              <span>血压</span>
              <span>心率</span>
              <span>SpO2</span>
              <span>出血量</span>
              <span>尿量</span>
              <span>评分</span>
            </div>
            {monitoring.vitals.map((vital) => (
              <div key={vital.time} className="grid grid-cols-7 gap-2 border-t border-slate-100 px-3 py-2 text-sm text-slate-700">
                <span>{vital.time}</span>
                <span>{vital.bloodPressure}</span>
                <span>{vital.heartRate}</span>
                <span>{vital.spo2}%</span>
                <span>{vital.bleeding}</span>
                <span>{vital.urine}</span>
                <span className={vital.riskScore >= 80 ? 'risk-text-high font-semibold' : vital.riskScore >= 65 ? 'risk-text-warning font-semibold' : 'text-slate-600'}>{vital.riskScore}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 space-y-3">
            {monitoring.alerts.length ? monitoring.alerts.map(renderAlertCard) : (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">当前无未关闭术中报警。</div>
            )}
          </div>
        </div>
      );
    }

    const assessment = patient.postoperativeAssessment;
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-500">术后干预生成结果</p>
            <h4 className="mt-2 text-xl font-semibold text-slate-950">{assessment.level} · {assessment.score} 分</h4>
            <p className="mt-2 text-sm text-slate-500">生成时间：{assessment.generatedAt}</p>
          </div>
          <span className="state-chip-info rounded-md border px-3 py-2 text-xs font-semibold">
            并发症 {assessment.complications.length} 项 / 未关闭 {getOpenAlertCount(assessment.alerts)} / 共 {assessment.alerts.length}
          </span>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <div>
            <p className="text-sm font-semibold text-slate-950">并发症风险</p>
            <div className="mt-3 space-y-2">
              {assessment.complications.map((item) => (
                <div key={item.name} className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm leading-6 text-slate-700">
                  <p className="font-semibold text-slate-950">{item.name} · {item.probability}</p>
                  <p className="mt-1">{item.basis}</p>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-950">检验与恢复指标</p>
            <div className="mt-3 space-y-2">
              {assessment.labs.map((lab) => (
                <div key={lab.item} className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm leading-6 text-slate-700">
                  <p className="font-semibold text-slate-950">{lab.item}：{lab.value} <span className="text-slate-500">({lab.status})</span></p>
                  <p className="mt-1">{lab.recommendation}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-5">
          <p className="text-sm font-semibold text-slate-950">二次干预建议</p>
          <div className="mt-3 grid gap-2 md:grid-cols-3">
            {assessment.recommendations.map((item, index) => (
              <div key={item} className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm leading-6 text-slate-700">
                <span className="mr-2 text-xs font-semibold text-slate-400">{index + 1}</span>{item}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-5 space-y-3">
          {assessment.alerts.length ? assessment.alerts.map(renderAlertCard) : (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">当前无未关闭术后风险提醒。</div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="p-5 sm:p-6 lg:p-8">
      <section className="demo-surface rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-500">患者围手术期业务流</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">{patient.name} · {patient.surgeryName}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {patient.department} / {patient.inpatientNo} / {patient.surgeryLevel}手术 / 计划时间：{patient.plannedTime}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className={`${patient.riskLevel === '高风险' ? 'risk-panel-high risk-text-high' : 'risk-panel-warning risk-text-warning'} rounded-md border px-4 py-2 text-sm font-semibold`}>{patient.riskLevel}</span>
            <span className="state-chip-info rounded-md border px-4 py-2 text-sm font-semibold">患者当前阶段：{patient.stage}</span>
            <Link to="/worklist" className="action-secondary inline-flex min-h-11 items-center justify-center rounded-md border px-4 py-2 text-sm font-semibold">
              返回患者列表
            </Link>
            <button type="button" onClick={handleExportPatientFlow} className="action-secondary inline-flex min-h-11 items-center justify-center rounded-md border px-4 py-2 text-sm font-semibold">
              导出该患者全流程
            </button>
          </div>
        </div>
      </section>

      <section className="demo-surface mt-5 rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-950">全流程状态</p>
            <p className="mt-1 text-sm text-slate-500">先判断患者所在节点，再点击对应阶段进入具体动作。</p>
          </div>
          <span className="state-chip-info rounded-md border px-3 py-2 text-xs font-semibold">当前节点：{patient.stage}</span>
        </div>
        <div className="mt-6 flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_48px_1fr_48px_1fr] lg:items-stretch">
          {stageCards.map((stage, index) => (
            <React.Fragment key={stage.key}>
              <button
                type="button"
                onClick={() => handleStageSelect(stage)}
                className={`interactive-surface relative rounded-lg border p-5 text-left transition-colors ${
                  activeStage === stage.key
                    ? 'state-chip-info'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold ${
                    index === currentStageIndex
                      ? 'action-primary'
                      : index < currentStageIndex
                        ? 'risk-chip-low'
                        : 'bg-slate-100 text-slate-600'
                  }`}>
                    {index + 1}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    index === currentStageIndex
                      ? 'state-chip-info'
                      : index < currentStageIndex
                        ? 'risk-chip-low'
                        : 'bg-slate-100 text-slate-600'
                  }`}>
                    {index === currentStageIndex ? '当前节点' : index < currentStageIndex ? '已完成' : '待跟踪'}
                  </span>
                </div>
                <p className="mt-5 text-xl font-semibold text-slate-950">{stage.label}</p>
                <p className="mt-2 text-sm font-semibold text-slate-700">{stage.status}</p>
                <p className="mt-3 text-sm leading-6 text-slate-600">{stage.hint}</p>
                <p className="risk-text-high mt-4 border-t border-slate-100 pt-3 text-sm font-semibold">{patient.suggestions[stage.key][0]}</p>
              </button>
              {index < stageCards.length - 1 && (
                <div className="flex h-8 items-center pl-5 lg:h-full lg:pl-0" aria-hidden="true">
                  <div className={`h-full w-0.5 lg:h-0.5 lg:w-full ${index < currentStageIndex ? 'flow-connector-complete' : 'bg-slate-200'}`} />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </section>

      <section className="demo-surface mt-5 rounded-lg border border-slate-200 bg-white p-6">
        <div className="grid gap-7 xl:grid-cols-[minmax(0,1.08fr)_minmax(320px,0.92fr)]">
          <div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-500">正在查看：{active.label}阶段</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-950">{active.status}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{active.hint}</p>
              </div>
              <span className="state-chip-info rounded-md border px-3 py-2 text-xs font-semibold">{isActiveStageFuture ? '未开始' : `完成进度：${activeProgress}`}</span>
            </div>
            <div className="mt-5 border-t border-slate-200 pt-5">
              <p className="text-sm font-semibold text-slate-950">{isActiveStageFuture ? '尚未进入该阶段' : '按业务顺序推进'}</p>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {activeActions.map((action, index) => {
                  const done = activeCompleted.includes(action.label);
                  return (
                    <button
                      key={action.label}
                      type="button"
                      disabled={isActiveStageFuture}
                      onClick={() => handleAction(index, action.label, action.result)}
                      className={`clinical-action min-h-11 rounded-md border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                        isActiveStageFuture
                          ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                          : done ? 'risk-chip-low border-emerald-200' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="mr-2 text-xs text-slate-400">{String(index + 1).padStart(2, '0')}</span>
                      {!isActiveStageFuture && done ? '已完成 · ' : ''}{action.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="mt-6 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-blue-900">混合推理模式</p>
                  <p className="mt-1 text-sm leading-6 text-blue-800">默认展示固定演示结果，也可调用 APIKey.FUN 对当前阶段重新生成建议。</p>
                </div>
                <button type="button" onClick={handleRegenerate} disabled={isRegenerating || isActiveStageFuture} className="action-primary inline-flex min-h-10 items-center justify-center rounded-md px-3 py-2 text-sm font-semibold disabled:opacity-60">
                  {isRegenerating ? '生成中...' : isActiveStageFuture ? '未到阶段' : '重新推理/生成'}
                </button>
              </div>
              {onlineResult && (
                <div className="mt-3 rounded-md border border-blue-200 bg-white px-4 py-3 text-sm leading-7 text-slate-700">
                  {onlineResult}
                </div>
              )}
              {onlineError && (
                <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
                  {onlineError}
                </div>
              )}
            </div>
            <div className="mt-6">
              {renderStageResult()}
            </div>
          </div>

          <aside className="xl:border-l xl:border-slate-200 xl:pl-6">
            <p className="text-sm font-semibold text-slate-950">当前处理结果</p>
            <div key={latestMessage} className="status-line mt-3 rounded-md border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800" role="status">
              {latestMessage}
            </div>
            <p className="mt-6 text-sm font-semibold text-slate-950">操作记录</p>
            <div className="mt-3 space-y-2">
              {actionLog.map((item) => (
                <div key={item} className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm leading-6 text-slate-600">
                  {item}
                </div>
              ))}
            </div>
          </aside>
        </div>

      </section>
      {activeAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-6" role="dialog" aria-modal="true">
          <div className={`w-full max-w-2xl overflow-hidden rounded-lg border-2 bg-white shadow-2xl ${
            activeAlert.type === 'critical' ? 'border-red-500' : 'border-orange-500'
          }`}>
            <div className={`px-6 py-5 ${
              activeAlert.type === 'critical' ? 'bg-red-50 text-red-900' : 'bg-orange-50 text-orange-900'
            }`}>
              <p className="text-xl font-semibold">{activeAlert.title}</p>
              <p className="mt-2 text-sm font-semibold">{activeAlert.message}</p>
            </div>
            <div className="px-6 py-5">
              <div className="rounded-md border border-orange-100 bg-orange-50 px-4 py-4">
                <p className="text-sm font-semibold text-slate-950">{activeAlert.stage}风险提示</p>
                <p className="mt-3 text-sm leading-6 text-slate-700">检测到以下高风险并发症需要关注：</p>
                <ul className="mt-2 space-y-1 text-sm leading-6 text-slate-700">
                  {activeAlert.factors.map((factor) => (
                    <li key={factor}>- {factor}</li>
                  ))}
                </ul>
                <p className="mt-4 border-t border-orange-100 pt-3 text-sm font-semibold leading-6 text-slate-800">{activeAlert.recommendation}</p>
              </div>
              <button type="button" onClick={handleConfirmAlert} className={`mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-md px-4 text-sm font-semibold text-white ${
                activeAlert.type === 'critical' ? 'bg-red-600 hover:bg-red-700' : 'bg-orange-600 hover:bg-orange-700'
              }`}>
                已知悉，开始处理
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
