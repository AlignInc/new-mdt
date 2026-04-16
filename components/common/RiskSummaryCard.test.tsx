import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RiskSummaryCard } from './RiskSummaryCard';

describe('RiskSummaryCard', () => {
  it('在仪表盘中展示风险等级、分值与触发因素', () => {
    render(
      <RiskSummaryCard
        assessment={{
          ready: true,
          level: '高',
          score: 82,
          reasons: ['高龄', 'ASA III级及以上', '术中大出血风险'],
          summary: '已识别多项围术期高危因素，建议纳入重点管理。',
        }}
      />,
    );

    expect(screen.getByText('风险等级')).toBeInTheDocument();
    expect(screen.getByText('高')).toBeInTheDocument();
    expect(screen.getByText('82 分')).toBeInTheDocument();
    expect(screen.getByText('高龄')).toBeInTheDocument();
    expect(screen.getByText('ASA III级及以上')).toBeInTheDocument();
    expect(screen.getByText('已识别多项围术期高危因素，建议纳入重点管理。')).toBeInTheDocument();
  });
});
