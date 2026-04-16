export interface RiskThresholds {
  medium: number;
  high: number;
}

export type RiskRuleConfig =
  | {
      id: string;
      label: string;
      points: number;
      kind: 'age';
      min: number;
      max?: number;
    }
  | {
      id: string;
      label: string;
      points: number;
      kind: 'keyword';
      keywords: string[];
      negationAware?: boolean;
      matchMode?: 'any' | 'all';
    }
  | {
      id: string;
      label: string;
      points: number;
      kind: 'numeric';
      keyword: string;
      min: number;
    }
  | {
      id: string;
      label: string;
      points: number;
      kind: 'regex';
      pattern: string;
      flags?: string;
    };

export interface RiskScenarioConfig {
  id: string;
  label: string;
  departmentKeywords: string[];
  thresholds?: RiskThresholds;
  rules: RiskRuleConfig[];
}

export interface RiskAssessmentConfig {
  defaultThresholds: RiskThresholds;
  baseRules: RiskRuleConfig[];
  scenarios: RiskScenarioConfig[];
}

/**
 * 院内可调风险评估配置表
 *
 * 调整方式：
 * 1. 修改 `defaultThresholds` 可整体调整低/中/高阈值
 * 2. 修改 `baseRules` 可统一调整全院通用规则及分值
 * 3. 在 `scenarios` 中按科室补充特有关键词、规则和阈值
 */
export const RISK_ASSESSMENT_CONFIG: RiskAssessmentConfig = {
  defaultThresholds: {
    medium: 35,
    high: 70,
  },
  baseRules: [
    { id: 'elderly_high', label: '高龄', points: 20, kind: 'age', min: 75 },
    { id: 'elderly_mid', label: '年龄偏高', points: 8, kind: 'age', min: 60, max: 74 },
    { id: 'asa_high', label: 'ASA III级及以上', points: 22, kind: 'regex', pattern: 'ASA\\s*(III|IV|V|3|4|5)', flags: 'i' },
    { id: 'asa_mid', label: 'ASA II级', points: 10, kind: 'regex', pattern: 'ASA\\s*(II|2)', flags: 'i' },
    { id: 'hypertension', label: '高血压', points: 12, kind: 'keyword', keywords: ['高血压'], negationAware: true },
    { id: 'diabetes', label: '糖尿病', points: 12, kind: 'keyword', keywords: ['糖尿病'], negationAware: true },
    { id: 'coronary', label: '冠心病/心功能风险', points: 14, kind: 'keyword', keywords: ['冠心病', '心衰', '心功能不全'], negationAware: true },
    { id: 'pulmonary', label: '肺功能或呼吸系统风险', points: 12, kind: 'keyword', keywords: ['慢阻肺', '肺功能差', '呼吸功能不全'], negationAware: true },
    { id: 'hba1c', label: '血糖控制欠佳', points: 10, kind: 'numeric', keyword: 'HbA1c', min: 8 },
    { id: 'bilirubin', label: '黄疸/胆红素显著升高', points: 10, kind: 'numeric', keyword: '胆红素', min: 85 },
    { id: 'coagulation', label: '凝血或出血相关指标异常', points: 10, kind: 'keyword', keywords: ['凝血异常', 'INR', '血小板低', 'D-二聚体'], negationAware: true },
    { id: 'bleeding', label: '术中大出血风险', points: 16, kind: 'keyword', keywords: ['大出血', '出血风险', '失血'], negationAware: true },
    { id: 'major_complication', label: '高危并发症风险', points: 12, kind: 'keyword', keywords: ['胰瘘', '脑脊液漏', '吻合口漏', '循环不稳定'], negationAware: true },
    { id: 'icu', label: 'ICU/重症监护需求', points: 8, kind: 'keyword', keywords: ['ICU', '重症监护'], negationAware: true },
    {
      id: 'complex_surgery',
      label: '复杂高危术式',
      points: 18,
      kind: 'regex',
      pattern: '胰十二指肠切除|whipple|开颅|主动脉|肝移植|食管癌根治|全髋翻修|复杂脊柱|联合脏器切除',
      flags: 'i',
    },
  ],
  scenarios: [
    {
      id: 'neurosurgery',
      label: '神经外科场景',
      departmentKeywords: ['神经外科', '神外'],
      rules: [
        {
          id: 'neuro_visual_pressure',
          label: '视路/颅压风险',
          points: 10,
          kind: 'keyword',
          keywords: ['视交叉压迫', '视神经损伤', '视野缺损', '颅压增高'],
          negationAware: true,
        },
        {
          id: 'neuro_endocrine',
          label: '神经内分泌波动风险',
          points: 10,
          kind: 'keyword',
          keywords: ['尿崩', '垂体功能低下', '血钠波动', '电解质紊乱'],
          negationAware: true,
        },
      ],
    },
    {
      id: 'general_surgery',
      label: '普外/胃肠场景',
      departmentKeywords: ['普外科', '胃肠外科', '肝胆外科', '胰腺外科'],
      rules: [
        {
          id: 'gi_reconstruction',
          label: '消化道/胰胆重建风险',
          points: 10,
          kind: 'keyword',
          keywords: ['胆漏', '胃排空延迟', '胰瘘', '肠瘘'],
          negationAware: true,
        },
        {
          id: 'sepsis_source',
          label: '感染与脓毒症风险',
          points: 8,
          kind: 'keyword',
          keywords: ['感染', '脓毒症', '发热', '胆道梗阻'],
          negationAware: true,
        },
      ],
    },
    {
      id: 'cardiac_surgery',
      label: '心外/结构性心脏病场景',
      departmentKeywords: ['心外科', '心脏大血管外科', '结构性心脏病'],
      rules: [
        {
          id: 'hemodynamic_support',
          label: '循环支持需求',
          points: 12,
          kind: 'keyword',
          keywords: ['低心排', '血流动力学不稳定', '瓣膜重度狭窄', '主动脉夹层'],
          negationAware: true,
        },
      ],
    },
  ],
};
