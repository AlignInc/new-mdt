import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { perioperativePatients, type PerioperativeStage } from '../lib/perioperativeData';
import { exportJSON } from '../lib/export';

type StageFilter = '全部' | PerioperativeStage;

const getAlertCount = (patient: (typeof perioperativePatients)[number]) =>
  patient.intraoperativeMonitoring.alerts.length + patient.postoperativeAssessment.alerts.length;

export const WorklistPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [stageFilter, setStageFilter] = React.useState<StageFilter>((searchParams.get('stage') as StageFilter) || '全部');
  const [riskOnly, setRiskOnly] = React.useState(searchParams.get('risk') === 'high');
  const [alertsOnly, setAlertsOnly] = React.useState(searchParams.get('alerts') === 'open');
  const [statusMessage, setStatusMessage] = React.useState('队列按高风险和未关闭报警优先排序。');
  const highRiskCount = perioperativePatients.filter((patient) => patient.riskLevel === '高风险').length;
  const alertCount = perioperativePatients.reduce((sum, patient) => sum + getAlertCount(patient), 0);
  const visiblePatients = perioperativePatients.filter((patient) => {
    if (riskOnly && patient.riskLevel !== '高风险') return false;
    if (alertsOnly && getAlertCount(patient) === 0) return false;
    if (stageFilter !== '全部' && patient.stage !== stageFilter) return false;
    return true;
  });

  React.useEffect(() => {
    const next = new URLSearchParams();
    if (riskOnly) next.set('risk', 'high');
    if (alertsOnly) next.set('alerts', 'open');
    if (stageFilter !== '全部') next.set('stage', stageFilter);
    setSearchParams(next, { replace: true });
  }, [alertsOnly, riskOnly, setSearchParams, stageFilter]);

  const handleSync = () => {
    const time = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    setStatusMessage(`${time} 已同步东软 4 级手术患者 ${perioperativePatients.length} 人，术前评分、术中监测和术后风险数据已刷新。`);
  };

  const handleRiskRecalculate = () => {
    setStatusMessage(`已对当前筛选范围内 ${visiblePatients.length} 名患者重新计算风险等级，高风险 ${visiblePatients.filter((patient) => patient.riskLevel === '高风险').length} 人。`);
  };

  const handleBulkExport = () => {
    exportJSON(
      {
        exportedAt: new Date().toISOString(),
        filters: {
          riskOnly,
          alertsOnly,
          stageFilter,
        },
        patients: visiblePatients,
      },
      '围手术期患者队列.json',
    );
    setStatusMessage(`已导出当前队列 ${visiblePatients.length} 名患者的结构化资料。`);
  };

  const handleClearFilters = () => {
    setStageFilter('全部');
    setRiskOnly(false);
    setAlertsOnly(false);
    setStatusMessage('已清除筛选条件，显示全部 4 级手术患者。');
  };

  return (
    <div className="p-5 sm:p-6 lg:p-8">
      <section className="demo-surface rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-500">待评估人员列表</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">高风险优先的 4 级手术患者工作台</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              从东软同步患者后，按风险、报警和当前阶段确定查看顺序，医生从这里进入单患者业务流。
            </p>
            <div key={statusMessage} className="status-line mt-4 rounded-md border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800" role="status">
              {statusMessage}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">今日同步</p>
              <p className="mt-1 text-lg font-semibold text-slate-950">{perioperativePatients.length} 人</p>
            </div>
            <div className="risk-panel-high rounded-md border px-4 py-3">
              <p className="risk-text-high text-xs">高风险</p>
              <p className="risk-text-high mt-1 text-lg font-semibold">{highRiskCount} 人</p>
            </div>
            <div className="risk-panel-warning rounded-md border px-4 py-3">
              <p className="risk-text-warning text-xs">报警</p>
              <p className="risk-text-warning mt-1 text-lg font-semibold">{alertCount} 条</p>
            </div>
          </div>
        </div>
      </section>

      <section className="demo-surface mt-5 rounded-lg border border-slate-200 bg-white p-6">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <div>
            <p className="text-sm font-semibold text-slate-950">队列操作</p>
            <p className="mt-1 text-sm leading-6 text-slate-500">先同步或重算数据，再决定是否导出当前队列。</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={handleSync} className="action-primary inline-flex min-h-11 items-center justify-center rounded-md px-4 py-2 text-sm font-semibold">
                同步东软
              </button>
              <button type="button" onClick={handleRiskRecalculate} className="action-secondary inline-flex min-h-11 items-center justify-center rounded-md border px-4 py-2 text-sm font-semibold">
                风险重算
              </button>
              <button type="button" onClick={handleBulkExport} className="action-secondary inline-flex min-h-11 items-center justify-center rounded-md border px-4 py-2 text-sm font-semibold">
                批量导出
              </button>
            </div>
          </div>
          <div className="xl:border-l xl:border-slate-200 xl:pl-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-950">筛选条件</p>
                <p className="mt-1 text-sm text-slate-500">风险条件和业务阶段分开选择，避免演示时混在操作按钮里。</p>
              </div>
              <button type="button" onClick={handleClearFilters} className="action-secondary inline-flex min-h-11 items-center justify-center rounded-md border px-4 py-2 text-sm font-semibold">
                查看全部
              </button>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-[88px_minmax(0,1fr)] sm:items-center">
              <p className="text-xs font-semibold text-slate-500">风险条件</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => { setRiskOnly((value) => !value); setStatusMessage(riskOnly ? '已取消高风险筛选。' : '已筛选高风险患者。'); }} className={`inline-flex min-h-11 items-center justify-center rounded-md border px-3 py-2 text-sm font-semibold ${riskOnly ? 'risk-chip-high border-red-200' : 'action-secondary'}`}>
                  高风险筛选
                </button>
                <button type="button" onClick={() => { setAlertsOnly((value) => !value); setStatusMessage(alertsOnly ? '已取消报警筛选。' : '已筛选未关闭报警患者。'); }} className={`inline-flex min-h-11 items-center justify-center rounded-md border px-3 py-2 text-sm font-semibold ${alertsOnly ? 'risk-chip-warning border-amber-200' : 'action-secondary'}`}>
                  报警筛选
                </button>
              </div>
              <p className="text-xs font-semibold text-slate-500">当前阶段</p>
              <div className="flex flex-wrap gap-2">
                {(['全部', '术前', '术中', '术后'] as StageFilter[]).map((stage) => (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => {
                      setStageFilter(stage);
                      setStatusMessage(stage === '全部' ? '已显示全部阶段患者。' : `已筛选当前阶段为${stage}的患者。`);
                    }}
                    className={`inline-flex min-h-11 items-center justify-center rounded-md border px-3 py-2 text-sm font-semibold ${
                      stageFilter === stage ? 'state-chip-info' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {stage}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="demo-surface mt-5 rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <p className="text-sm font-semibold text-slate-950">待处理患者队列</p>
          <p className="mt-1 text-sm text-slate-500">当前显示 {visiblePatients.length} 名患者，右侧进入对应患者的围手术期业务流。</p>
        </div>
        <div className="divide-y divide-slate-100">
          {visiblePatients.map((patient) => (
            <article key={patient.id} className="grid gap-4 px-6 py-5 transition-colors hover:bg-slate-50/70 xl:grid-cols-[1.2fr_1.35fr_0.75fr_0.85fr_0.8fr_auto] xl:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-semibold text-slate-950">{patient.name}</h3>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    patient.riskLevel === '高风险'
                      ? 'risk-chip-high'
                      : patient.riskLevel === '中风险'
                        ? 'risk-chip-warning'
                        : 'risk-chip-low'
                  }`}>
                    {patient.riskLevel}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-600">{patient.gender} / {patient.age}岁 / {patient.inpatientNo}</p>
                <p className="text-sm leading-6 text-slate-500">{patient.department} / {patient.bedNumber}</p>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800">{patient.surgeryName}</p>
                <p className="mt-2 text-sm text-slate-500">{patient.surgeryLevel}手术 / {patient.plannedTime}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500">当前阶段</p>
                <p className="risk-text-low mt-2 text-sm font-semibold">{patient.stage}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500">数据来源</p>
                <span className="state-chip-info mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-semibold">{patient.dataSource}</span>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500">评分 / 报警</p>
                <p className={`mt-2 text-sm font-semibold ${patient.preoperativeAssessment.score >= 80 ? 'risk-text-high' : 'risk-text-warning'}`}>
                  术前 {patient.preoperativeAssessment.score} 分
                </p>
                <p className={`mt-1 text-sm font-semibold ${getAlertCount(patient) > 0 ? 'risk-text-high' : 'text-slate-500'}`}>
                  报警 {getAlertCount(patient)} 条
                </p>
              </div>
              <Link
                to={`/case/${patient.id}`}
                className="action-primary inline-flex h-11 items-center justify-center rounded-md px-4 text-sm font-semibold lg:justify-self-end"
              >
                查看
              </Link>
            </article>
          ))}
          {visiblePatients.length === 0 && (
            <div className="px-6 py-10 text-center">
              <p className="text-sm font-semibold text-slate-950">当前筛选下没有患者</p>
              <p className="mt-2 text-sm text-slate-500">请清除筛选或重新同步东软患者队列。</p>
              <button type="button" onClick={handleClearFilters} className="action-primary mt-4 inline-flex min-h-11 items-center justify-center rounded-md px-4 py-2 text-sm font-semibold">
                清除筛选
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
