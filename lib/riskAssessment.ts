import { DifficultCaseInputs, PreopInputs } from '../discussionData';
import {
  RiskAssessmentConfig,
  RiskRuleConfig,
  RiskScenarioConfig,
  RISK_ASSESSMENT_CONFIG,
  RiskThresholds,
} from './riskConfig';

export type RiskLevel = '低' | '中' | '高';

export interface RiskAssessment {
  ready: boolean;
  level: RiskLevel;
  score: number;
  reasons: string[];
  summary: string;
}

type InputPayload = Partial<PreopInputs & DifficultCaseInputs>;

const NEGATION_PATTERN = /(无|否认|未见|未诉|排除)/;

const extractAge = (text: string): number | null => {
  const match = text.match(/(\d{1,3})岁/);
  if (!match) return null;
  const age = Number(match[1]);
  return Number.isFinite(age) ? age : null;
};

const normalizeText = (text?: string): string => (text || '').replace(/\s+/g, ' ').trim();

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const hasNonNegatedTerm = (text: string, term: string): boolean => {
  const matcher = new RegExp(escapeRegExp(term), 'gi');
  for (const match of text.matchAll(matcher)) {
    const index = match.index ?? 0;
    const prefix = text.slice(Math.max(0, index - 12), index);
    if (NEGATION_PATTERN.test(prefix)) {
      continue;
    }
    return true;
  }
  return false;
};

const extractNumericAfterKeyword = (text: string, keyword: string): number | null => {
  const matcher = new RegExp(`${escapeRegExp(keyword)}[^\\d]{0,8}(\\d+(?:\\.\\d+)?)`, 'i');
  const match = text.match(matcher);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
};

const normalizeDepartment = (department?: string): string => normalizeText(department).toLowerCase();

const pickScenario = (
  inputs: InputPayload,
  combinedText: string,
  config: RiskAssessmentConfig,
): RiskScenarioConfig | undefined => {
  const department = normalizeDepartment(inputs.physicianDepartment);
  return config.scenarios.find((scenario) =>
    scenario.departmentKeywords.some((keyword) => {
      const normalizedKeyword = keyword.toLowerCase();
      return department.includes(normalizedKeyword) || combinedText.toLowerCase().includes(normalizedKeyword);
    }),
  );
};

const matchesRule = (rule: RiskRuleConfig, text: string, age: number | null): boolean => {
  if (rule.kind === 'age') {
    const meetsMin = age !== null && age >= rule.min;
    const meetsMax = rule.max === undefined || (age !== null && age <= rule.max);
    return Boolean(meetsMin && meetsMax);
  }

  if (rule.kind === 'numeric') {
    const numericValue = extractNumericAfterKeyword(text, rule.keyword);
    return numericValue !== null && numericValue >= rule.min;
  }

  if (rule.kind === 'regex') {
    return new RegExp(rule.pattern, rule.flags).test(text);
  }

  const matcher = rule.negationAware ? hasNonNegatedTerm : (source: string, keyword: string) => source.includes(keyword);
  const hits = rule.keywords.map((keyword) => matcher(text, keyword));
  return rule.matchMode === 'all' ? hits.every(Boolean) : hits.some(Boolean);
};

const resolveThresholds = (scenario?: RiskScenarioConfig): RiskThresholds =>
  scenario?.thresholds || RISK_ASSESSMENT_CONFIG.defaultThresholds;

const getSupportiveReasons = (text: string): string[] => {
  const reasons: string[] = [];
  if (/ASA\s*(I|1)/i.test(text)) {
    reasons.push('ASA I级');
  }
  if (/未见明显异常|心肺功能可|生命体征平稳/.test(text)) {
    reasons.push('基础状态稳定');
  }
  return reasons;
};

const buildSummary = (level: RiskLevel, reasons: string[], ready: boolean): string => {
  if (!ready) {
    return '录入病历摘要、检查检验和拟行术式后，系统将在此处自动量化风险等级。';
  }
  if (level === '高') {
    return `已识别 ${reasons.length} 项高危信号，建议术前重点预警并落实麻醉、用血及 ICU 资源。`;
  }
  if (level === '中') {
    return `已识别 ${reasons.length} 项需重点管理因素，建议在术前讨论中逐项确认干预与监测阈值。`;
  }
  return '当前录入信息未见显著高危信号，仍需结合专科评估动态复核。';
};

export function assessRiskLevel(inputs: InputPayload): RiskAssessment {
  const combined = [
    normalizeText(inputs.progressNote),
    normalizeText((inputs as PreopInputs).preopSummary),
    normalizeText((inputs as DifficultCaseInputs).progressSummary),
    normalizeText(inputs.surgeryName),
  ]
    .filter(Boolean)
    .join(' ');

  if (!combined) {
    return {
      ready: false,
      level: '低',
      score: 0,
      reasons: ['待录入关键指标'],
      summary: buildSummary('低', [], false),
    };
  }

  const age = extractAge(combined);
  const scenario = pickScenario(inputs, combined, RISK_ASSESSMENT_CONFIG);
  const thresholds = resolveThresholds(scenario);
  const rules = [...RISK_ASSESSMENT_CONFIG.baseRules, ...(scenario?.rules || [])];
  const matched = rules.filter((rule) => matchesRule(rule, combined, age));
  const score = Math.min(100, matched.reduce((total, rule) => total + rule.points, 0));
  const level: RiskLevel = score >= thresholds.high ? '高' : score >= thresholds.medium ? '中' : '低';
  const reasons = Array.from(new Set([...matched.map((rule) => rule.label), ...getSupportiveReasons(combined)]));

  return {
    ready: true,
    level,
    score,
    reasons,
    summary: buildSummary(level, reasons, true),
  };
}
