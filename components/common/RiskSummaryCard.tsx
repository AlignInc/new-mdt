import React from 'react';
import { RiskAssessment } from '../../lib/riskAssessment';

interface RiskSummaryCardProps {
  assessment: RiskAssessment;
}

const TONE_MAP: Record<RiskAssessment['level'], { badge: string; chip: string; score: string }> = {
  高: {
    badge: 'bg-red-50 text-red-700 border-red-200',
    chip: 'bg-red-50 text-red-700 border-red-100',
    score: 'text-red-600',
  },
  中: {
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    chip: 'bg-amber-50 text-amber-700 border-amber-100',
    score: 'text-amber-600',
  },
  低: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    chip: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    score: 'text-emerald-600',
  },
};

export const RiskSummaryCard: React.FC<RiskSummaryCardProps> = ({ assessment }) => {
  const tone = TONE_MAP[assessment.level];
  const isReady = assessment.ready !== false;

  return (
    <div className="rounded-[22px] border border-slate-200 bg-white p-4 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-gray-500">风险等级</p>
          <div className="mt-2 flex items-center gap-2">
            <span className={`inline-flex rounded-full border px-3 py-1 text-sm font-semibold ${tone.badge}`}>
              {isReady ? assessment.level : '待评估'}
            </span>
            <span className={`text-sm font-semibold ${tone.score}`}>{assessment.score} 分</span>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500">量化依据</p>
          <p className="mt-1 text-xs text-gray-400">基于已录入病历与关键指标</p>
        </div>
      </div>

      <p className="mt-3 text-sm leading-6 text-gray-600">{assessment.summary}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        {assessment.reasons.map((reason) => (
          <span
            key={reason}
            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${tone.chip}`}
          >
            {reason}
          </span>
        ))}
      </div>
    </div>
  );
};
