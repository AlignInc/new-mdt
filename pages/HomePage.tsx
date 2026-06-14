import React from 'react';
import { Link } from 'react-router-dom';
import { getPerioperativeAlertCount, perioperativePatients, perioperativeStageSummary } from '../lib/perioperativeData';
import { exportMarkdown } from '../lib/export';

export const HomePage: React.FC = () => {
  const [syncMessage, setSyncMessage] = React.useState('东软系统已于 10:30 同步今日 4 级手术患者。');
  const highRiskCount = perioperativePatients.filter((patient) => patient.riskLevel === '高风险').length;
  const alertCount = perioperativePatients.reduce((sum, patient) => sum + getPerioperativeAlertCount(patient), 0);
  const priorityPatients = perioperativePatients.filter((patient) => patient.riskLevel === '高风险').slice(0, 2);
  const firstPriorityPatient = priorityPatients[0] || perioperativePatients[0];
  const handleSync = () => {
    const time = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    setSyncMessage(`已于 ${time} 从东软同步 ${perioperativePatients.length} 名 4 级手术患者，发现 ${highRiskCount} 名高风险、${alertCount} 条未关闭报警。`);
  };
  const handleReport = () => {
    const content = [
      '# 围手术期风险管理日报',
      '',
      `待评估患者：${perioperativePatients.length} 人`,
      `高风险患者：${highRiskCount} 人`,
      `未关闭报警：${alertCount} 条`,
      '',
      '## 重点患者',
      ...priorityPatients.map((patient) => `- ${patient.name}｜${patient.surgeryName}｜${patient.stage}｜报警 ${getPerioperativeAlertCount(patient)} 条`),
    ].join('\n');
    exportMarkdown(content, '围手术期风险管理日报.md');
    setSyncMessage('已生成今日围手术期风险管理日报，可用于院内汇报或 PPT 材料整理。');
  };

  return (
    <div className="p-5 sm:p-6 lg:p-8">
      <section className="demo-surface rounded-lg border border-slate-200 bg-white p-6">
        <div className="grid gap-8 xl:grid-cols-[minmax(0,1.08fr)_360px] xl:items-start">
          <div>
            <p className="text-sm font-semibold text-slate-500">今日风险态势</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">2 名高风险患者需优先完成围手术期处置</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              系统已同步 {perioperativePatients.length} 名 4 级手术患者，按风险等级、报警数量和当前阶段组织工作顺序。
            </p>
            <div key={syncMessage} className="status-line mt-4 rounded-md border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800" role="status">
              {syncMessage}
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="border-l-4 border-slate-300 bg-slate-50 px-4 py-3">
                <p className="text-xs font-semibold text-slate-500">待评估患者</p>
                <p className="mt-1 text-2xl font-semibold text-slate-950">{perioperativePatients.length} 人</p>
              </div>
              <div className="risk-panel-high border-l-4 px-4 py-3">
                <p className="risk-text-high text-xs font-semibold">高风险患者</p>
                <p className="risk-text-high mt-1 text-2xl font-semibold">{highRiskCount} 人</p>
              </div>
              <div className="risk-panel-warning border-l-4 px-4 py-3">
                <p className="risk-text-warning text-xs font-semibold">未关闭报警</p>
                <p className="risk-text-warning mt-1 text-2xl font-semibold">{alertCount} 条</p>
              </div>
            </div>
            <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
              <div className="border-t border-slate-200 pt-5">
                <p className="text-sm font-semibold text-slate-950">先刷新队列，再进入患者</p>
                <p className="mt-1 text-sm text-slate-500">演示主线固定为东软同步、查看队列、进入重点患者闭环。</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleSync}
                    className="action-primary inline-flex h-11 items-center justify-center rounded-md px-4 text-sm font-semibold"
                  >
                    同步东软患者
                  </button>
                  <Link to="/worklist" className="action-primary inline-flex h-11 items-center justify-center rounded-md px-4 text-sm font-semibold">
                    查看患者队列
                  </Link>
                  <Link to={`/case/${firstPriorityPatient.id}`} className="action-secondary inline-flex h-11 items-center justify-center rounded-md border px-4 text-sm font-semibold">
                    查看重点患者业务流
                  </Link>
                </div>
              </div>
              <div className="border-t border-slate-200 pt-5">
                <p className="text-sm font-semibold text-slate-950">风险筛选与汇报输出</p>
                <p className="mt-1 text-sm text-slate-500">把领导最关心的高风险、报警和日报动作放在同一组。</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link to={`/worklist?risk=high`} className="action-secondary inline-flex h-11 items-center justify-center rounded-md border px-4 text-sm font-semibold">
                    查看高风险患者
                  </Link>
                  <Link to={`/worklist?alerts=open`} className="action-secondary inline-flex h-11 items-center justify-center rounded-md border px-4 text-sm font-semibold">
                    查看未关闭报警
                  </Link>
                  <button
                    type="button"
                    onClick={handleReport}
                    className="action-secondary inline-flex h-11 items-center justify-center rounded-md border px-4 text-sm font-semibold"
                  >
                    生成日报/汇报页
                  </button>
                </div>
              </div>
            </div>
          </div>
          <aside className="xl:border-l xl:border-slate-200 xl:pl-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-950">重点患者</p>
                <p className="mt-1 text-sm text-slate-500">优先展示可进入业务流的高风险患者。</p>
              </div>
              <span className="risk-chip-high rounded-full px-3 py-1 text-xs font-semibold">{priorityPatients.length} 人</span>
            </div>
            <div className="mt-4 divide-y divide-slate-200">
              {priorityPatients.map((patient) => (
                <div key={patient.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold text-slate-950">{patient.name}</p>
                    <span className="risk-chip-high rounded-full px-3 py-1 text-xs font-semibold">{patient.riskLevel}</span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{patient.surgeryName}</p>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <p className="text-sm text-slate-500">{patient.stage} / 报警 {getPerioperativeAlertCount(patient)} 条</p>
                    <Link to={`/case/${patient.id}`} className="text-sm font-semibold text-blue-700 hover:text-blue-800">
                      进入业务流
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </section>

      <section className="demo-surface mt-5 rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-950">术前 - 术中 - 术后闭环</p>
            <p className="mt-1 text-sm text-slate-500">按患者所在阶段展示讨论、监测和干预进展。</p>
          </div>
        </div>
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_36px_1fr_36px_1fr] lg:items-stretch">
          {perioperativeStageSummary.map((item, index) => (
            <React.Fragment key={item.stage}>
              <div className="relative rounded-lg border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">{index + 1}</span>
                    <p className="text-lg font-semibold text-slate-950">{item.stage}</p>
                  </div>
                  <span className="state-chip-info rounded-full border px-3 py-1 text-sm font-semibold">{item.count} 人</span>
                </div>
                <p className="mt-4 text-sm leading-6 text-slate-600">{item.status}</p>
              </div>
              {index < perioperativeStageSummary.length - 1 && (
                <div className="hidden items-center lg:flex" aria-hidden="true">
                  <div className="h-0.5 w-full bg-slate-200" />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </section>
    </div>
  );
};
