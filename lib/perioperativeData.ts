export type PerioperativeStage = '术前' | '术中' | '术后';
export type PerioperativeRisk = '高风险' | '中风险' | '低风险';

export type PerioperativePatient = {
  id: string;
  name: string;
  inpatientNo: string;
  department: string;
  surgeryName: string;
  surgeryLevel: string;
  plannedTime: string;
  stage: PerioperativeStage;
  riskLevel: PerioperativeRisk;
  alerts: number;
  suggestions: {
    preoperative: string[];
    intraoperative: string[];
    postoperative: string[];
  };
};

export const perioperativePatients: PerioperativePatient[] = [
  {
    id: 'HD-20260530-001',
    name: '张国强',
    inpatientNo: 'ZY2026053001',
    department: '肝胆外科',
    surgeryName: '胰十二指肠切除术',
    surgeryLevel: '4 级',
    plannedTime: '2026-05-31 08:30',
    stage: '术前',
    riskLevel: '高风险',
    alerts: 3,
    suggestions: {
      preoperative: ['复核黄疸、血糖和凝血指标，完成麻醉及 ICU 资源确认。', '语音识别专家讨论后，对比模型风险预测并生成术前讨论记录。'],
      intraoperative: ['重点跟踪有创血压、心率、出血量和尿量，出现循环波动时提示备血与血管活性药物处置。'],
      postoperative: ['术后重点预警胰瘘、感染和血糖波动，结合引流液和检验结果触发二次干预。'],
    },
  },
  {
    id: 'HD-20260530-002',
    name: '李秀兰',
    inpatientNo: 'ZY2026053002',
    department: '神经外科',
    surgeryName: '经鼻蝶垂体瘤切除术',
    surgeryLevel: '4 级',
    plannedTime: '2026-05-31 10:00',
    stage: '术中',
    riskLevel: '高风险',
    alerts: 2,
    suggestions: {
      preoperative: ['术前完成内分泌激素、电解质和影像关系复核，明确鼻中隔黏膜瓣修补预案。'],
      intraoperative: ['实时跟踪血压、心率、尿量和神经电生理信号，出现异常时提示暂停牵拉并复核鞍区出血。'],
      postoperative: ['术后 48 小时重点监测尿崩、低钠和视功能变化，必要时启动内分泌二次干预。'],
    },
  },
  {
    id: 'HD-20260530-003',
    name: '王建民',
    inpatientNo: 'ZY2026053003',
    department: '胸外科',
    surgeryName: '胸腔镜肺叶切除术',
    surgeryLevel: '4 级',
    plannedTime: '2026-05-31 14:00',
    stage: '术后',
    riskLevel: '中风险',
    alerts: 1,
    suggestions: {
      preoperative: ['术前完成肺功能、心电和抗凝用药复核，确认高龄患者麻醉风险。'],
      intraoperative: ['术中持续跟踪血氧、气道压力和出血量，低氧趋势出现时提示调整通气策略。'],
      postoperative: ['术后结合影像、血氧和炎症指标，提前干预肺不张、感染和疼痛影响。'],
    },
  },
  {
    id: 'HD-20260530-004',
    name: '赵明',
    inpatientNo: 'ZY2026053004',
    department: '骨科',
    surgeryName: '复杂髋关节翻修术',
    surgeryLevel: '4 级',
    plannedTime: '2026-06-01 09:00',
    stage: '术前',
    riskLevel: '中风险',
    alerts: 0,
    suggestions: {
      preoperative: ['术前确认感染指标、凝血功能和假体材料，完成血栓风险评估。'],
      intraoperative: ['术中关注失血量、体温和血压变化，必要时提示输血与保温处置。'],
      postoperative: ['术后结合疼痛、下肢肿胀和 D-二聚体结果，生成血栓预防和康复干预建议。'],
    },
  },
];

export const perioperativeStageSummary = [
  { stage: '术前', count: 2, status: '讨论与风险预测生成中' },
  { stage: '术中', count: 1, status: '实时监测与报警待处理' },
  { stage: '术后', count: 1, status: '二次干预建议已生成' },
];
