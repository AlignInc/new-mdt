import { DifficultCaseInputs, PreopInputs } from '../discussionData';

export type TemplateMode = 'preop' | 'difficult_case';
export type PriorityLevel = '高' | '中' | '低';

export interface ChecklistItem {
  priority: PriorityLevel;
  title: string;
  detail: string;
  suggestions: string[];
}

export interface ReasoningBlueprint {
  primaryDisease: string;
  boundaryNotes: string[];
  checklist: ChecklistItem[];
  numberedSequence: string[];
}

const DEFAULT_SEQUENCE = [
  '① 初步诊断及依据',
  '② 鉴别诊断与理由',
  '③ 需完善的检查与检验',
  '④ 术前风险提示',
  '⑤ 干预与优化建议',
];

const DISEASE_LIBRARY = [
  {
    id: 'heart_failure',
    label: '心力衰竭/结构性心脏病',
    keywords: [/心衰/, /射血分数/, /BNP|NT-?proBNP/],
    boundaryNotes: [
      '检测到“心衰”关键词：关闭无关麻醉/神外模块，仅在存在呼吸暂停提示时再打开 OSAS 模块。',
      '跨系统推理仅限心血管/麻醉协作，避免跳转至肿瘤或神外场景。',
    ],
    checklist: [
      {
        priority: '高' as PriorityLevel,
        title: 'BNP/NT-proBNP 复测 + 超声心动',
        detail: '围术期 24h 内补齐心衰量化指标，评估射血分数与肺动脉压。',
        suggestions: ['BNP、NT-proBNP', '经胸超声心动图+三尖瓣速度', '必要时心衰团队会诊'],
      },
      {
        priority: '中' as PriorityLevel,
        title: '容量与电解质管理',
        detail: '记录近 72h 出入量，针对性评估电解质波动及利尿剂方案。',
        suggestions: ['动态电解质面板', '中心静脉压/超声评估容量', '强化利尿剂滴定表'],
      },
      {
        priority: '低' as PriorityLevel,
        title: '心衰药物时间窗',
        detail: '列出 ACEI/ARNI、β 受体阻滞剂的停用/继续策略及术晨用药。',
        suggestions: ['药物医嘱对照表', '血压/心率阈值提醒'],
      },
    ],
  },
  {
    id: 'pulmonary_embolism',
    label: '肺栓塞/血栓栓塞性疾病',
    keywords: [/肺栓塞/, /D-?二聚体/, /肺动脉CTA/i],
    boundaryNotes: [
      '检测到“肺栓塞”提醒：仅在凝血或呼吸指标异常时才扩展到心脏/重症模块。',
      '若为非外科局麻操作，自动关闭麻醉深度扩展提示。',
    ],
    checklist: [
      {
        priority: '高' as PriorityLevel,
        title: 'D-二聚体 + 肺动脉 CTA',
        detail: '确认栓塞负荷与再通情况，必要时追加下肢静脉超声。',
        suggestions: ['D-二聚体复测', '肺动脉 CTA', '下肢静脉彩超'],
      },
      {
        priority: '中' as PriorityLevel,
        title: '抗凝及桥接',
        detail: '列出术前停抗凝/桥接用药节点，提示 INR 目标。',
        suggestions: ['低分子肝素桥接方案', 'INR 监测', '麻醉沟通表'],
      },
      {
        priority: '低' as PriorityLevel,
        title: '复发风险随访',
        detail: '提示术后 90 天随访计划及复发预警指标。',
        suggestions: ['随访日历', '复发预警指标列表'],
      },
    ],
  },
  {
    id: 'neuro_tumor',
    label: '颅底/神经肿瘤',
    keywords: [/垂体|鞍区|脑膜瘤|视交叉/],
    boundaryNotes: [
      '识别为神经外科肿瘤：默认开启麻醉与内分泌模块，不主动引入消化/肿瘤内科内容。',
      '如检测到“局麻”“日间手术”字样，则关闭 OSAS/重症协作提醒。',
    ],
    checklist: [
      {
        priority: '高' as PriorityLevel,
        title: '视路/神经功能再评估',
        detail: '术前 48h 内复测视力、视野或必要的神经电生理。',
        suggestions: ['视野计', '视觉诱发电位', '神经电生理监测'],
      },
      {
        priority: '中' as PriorityLevel,
        title: '内分泌/水电解质监测',
        detail: '列出钠、水、尿量等监测频次，并提示激素桥接策略。',
        suggestions: ['血钠、尿量监测表', '激素替代流程'],
      },
      {
        priority: '低' as PriorityLevel,
        title: '鞍底重建材料准备',
        detail: '提示自体脂肪、鼻中隔瓣、止血材料备货情况。',
        suggestions: ['材料 checklist', '术前器械确认单'],
      },
    ],
  },
];

const DEFAULT_BLUEPRINT: ReasoningBlueprint = {
  primaryDisease: '未识别主病种',
  boundaryNotes: ['未命中特定病种规则：保持通用模板，必要时手动开启跨系统模块。'],
  checklist: [
    {
      priority: '高',
      title: '补齐关键检查',
      detail: '确认影像、化验、麻醉评估的缺口，优先级按异常程度排序。',
      suggestions: ['影像/化验缺项清单'],
    },
    {
      priority: '中',
      title: '围术期风险对策',
      detail: '标记主要危险因素（出血、感染、心肺功能等）并指定责任人。',
      suggestions: ['责任人+时间节点'],
    },
    {
      priority: '低',
      title: '术前宣教与随访',
      detail: '生成宣教要点与术后随访计划，确保质控留痕。',
      suggestions: ['宣教模板', '随访日历'],
    },
  ],
  numberedSequence: DEFAULT_SEQUENCE,
};

const normalizeText = (text?: string) => (text || '').replace(/\s+/g, ' ').trim();

export function buildReasoningBlueprint(
  mode: TemplateMode,
  inputs: Partial<PreopInputs & DifficultCaseInputs>,
): ReasoningBlueprint {
  const combined = [
    normalizeText((inputs as PreopInputs).progressNote),
    normalizeText((inputs as PreopInputs).preopSummary),
    normalizeText((inputs as DifficultCaseInputs).progressSummary),
  ]
    .filter(Boolean)
    .join(' ');

  if (!combined) {
    return DEFAULT_BLUEPRINT;
  }

  const template = DISEASE_LIBRARY.find((rule) => rule.keywords.some((keyword) => keyword.test(combined)));

  if (!template) {
    return DEFAULT_BLUEPRINT;
  }

  return {
    primaryDisease: template.label,
    boundaryNotes: template.boundaryNotes,
    checklist: template.checklist,
    numberedSequence: DEFAULT_SEQUENCE,
  };
}
