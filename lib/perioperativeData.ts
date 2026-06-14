export type PerioperativeStage = '术前' | '术中' | '术后';
export type PerioperativeRisk = '高风险' | '中风险' | '低风险';
export type RiskAlertType = 'critical' | 'warning';

export type ReasoningStep = {
  title: string;
  detail: string;
};

export type PreoperativeAssessment = {
  score: number;
  level: PerioperativeRisk;
  factors: string[];
  recommendations: string[];
  reasoningSteps: ReasoningStep[];
  discussionRecord: string;
  generatedAt: string;
};

export type IntraoperativeVital = {
  time: string;
  bloodPressure: string;
  heartRate: number;
  spo2: number;
  bleeding: string;
  urine: string;
  riskScore: number;
};

export type PerioperativeAlert = {
  id: string;
  type: RiskAlertType;
  stage: '术中' | '术后';
  title: string;
  message: string;
  riskScore: number;
  factors: string[];
  recommendation: string;
  confirmed: boolean;
};

export type IntraoperativeMonitoring = {
  summary: string;
  vitals: IntraoperativeVital[];
  alerts: PerioperativeAlert[];
};

export type PostoperativeAssessment = {
  score: number;
  level: PerioperativeRisk;
  complications: Array<{ name: string; probability: string; basis: string }>;
  labs: Array<{ item: string; value: string; status: string; recommendation: string }>;
  recommendations: string[];
  alerts: PerioperativeAlert[];
  generatedAt: string;
};

export type PerioperativePatient = {
  id: string;
  name: string;
  gender: '男' | '女';
  age: number;
  inpatientNo: string;
  department: string;
  bedNumber: string;
  surgeryName: string;
  surgeryLevel: string;
  plannedTime: string;
  stage: PerioperativeStage;
  riskLevel: PerioperativeRisk;
  alerts: number;
  dataSource: string;
  suggestions: {
    preoperative: string[];
    intraoperative: string[];
    postoperative: string[];
  };
  preoperativeAssessment: PreoperativeAssessment;
  intraoperativeMonitoring: IntraoperativeMonitoring;
  postoperativeAssessment: PostoperativeAssessment;
};

export const perioperativePatients: PerioperativePatient[] = [
  {
    id: 'HD-20260613-006',
    name: '王德福',
    gender: '男',
    age: 78,
    inpatientNo: 'ZY20260613006',
    department: '心外科',
    bedNumber: '06床',
    surgeryName: '冠状动脉搭桥术',
    surgeryLevel: '4 级',
    plannedTime: '2026-06-13 08:30',
    stage: '术后',
    riskLevel: '高风险',
    alerts: 3,
    dataSource: 'Oracle同步',
    suggestions: {
      preoperative: ['术前复核心功能、凝血和肾功能，完成麻醉、ICU、备血和血管活性药预案。', '围绕冠心病、高龄和低蛋白状态生成术前讨论记录，并明确术后出血与低心排监测阈值。'],
      intraoperative: ['术中持续跟踪有创血压、心率、血氧、出血量和尿量，出现低血压或出血趋势时立即提示麻醉医师确认。'],
      postoperative: ['术后重点预警出血、低心排综合征、急性肾损伤和肺部感染，结合引流量、血压、乳酸和尿量触发二次干预。'],
    },
    preoperativeAssessment: {
      score: 91,
      level: '高风险',
      factors: ['78岁高龄', '冠心病三支病变', '左室射血分数 42%', '白蛋白 31g/L', '合并高血压和糖尿病'],
      recommendations: ['术前完成 ICU 床位和 4U 红细胞备血确认。', '麻醉科术前复核有创动脉压和中心静脉通路方案。', '术后 24 小时重点监测胸腔引流量、尿量、乳酸和血钾。'],
      reasoningSteps: [
        { title: '基础风险识别', detail: '年龄 78 岁且拟行 4 级心外科手术，基础分进入高危区间。' },
        { title: '心功能叠加', detail: '冠心病三支病变合并 LVEF 42%，提示术中循环波动和术后低心排风险升高。' },
        { title: '营养和代谢校正', detail: '白蛋白 31g/L、糖尿病病史提示切口愈合、感染和容量管理风险增加。' },
        { title: '处置路径生成', detail: '系统将备血、ICU、血流动力学监测和术后引流阈值列为必须确认项。' },
      ],
      discussionRecord: '术前讨论记录：患者王德福，男，78岁，因冠心病拟行冠状动脉搭桥术。术前评估提示患者为4级手术，高龄，合并高血压、糖尿病，左室射血分数约42%，白蛋白31g/L，围术期主要风险为术中循环不稳定、术后出血、低心排综合征及肺部感染。经心外科、麻醉科、ICU及护理讨论，认为手术指征明确，但需在术前完成备血、ICU床位、有创监测和血糖控制方案。建议术后进入ICU监护，动态复核胸腔引流量、乳酸、尿量、电解质及心功能变化。与家属沟通手术必要性及高风险并发症后，拟按计划手术。',
      generatedAt: '2026-06-12 17:20',
    },
    intraoperativeMonitoring: {
      summary: '术中体外循环结束后出现短时低血压和胸腔引流增多趋势，系统判定为术中高风险报警。',
      vitals: [
        { time: '08:45', bloodPressure: '132/76', heartRate: 72, spo2: 99, bleeding: '120ml', urine: '60ml', riskScore: 42 },
        { time: '10:10', bloodPressure: '108/64', heartRate: 86, spo2: 98, bleeding: '350ml', urine: '45ml', riskScore: 66 },
        { time: '11:35', bloodPressure: '86/52', heartRate: 104, spo2: 96, bleeding: '760ml', urine: '20ml', riskScore: 88 },
        { time: '12:20', bloodPressure: '96/58', heartRate: 96, spo2: 97, bleeding: '910ml', urine: '25ml', riskScore: 82 },
      ],
      alerts: [
        {
          id: 'wd-intra-bleeding',
          type: 'critical',
          stage: '术中',
          title: '术中异常警报',
          message: '出血量快速增加并伴平均动脉压下降，需要麻醉医师立即确认。',
          riskScore: 88,
          factors: ['累计出血量 760ml', '血压 86/52mmHg', '尿量下降至 20ml', '心率升至 104次/分'],
          recommendation: '立即复核手术野止血，启动备血复核，评估血管活性药和容量复苏，并记录处置时间。',
          confirmed: false,
        },
      ],
    },
    postoperativeAssessment: {
      score: 89,
      level: '高风险',
      complications: [
        { name: '术后出血', probability: '高风险', basis: '术中出血量增多，术后早期引流仍偏多。' },
        { name: '低心排综合征', probability: '高风险', basis: '术前 LVEF 42%，术后血压和尿量需持续观察。' },
        { name: '肺部感染', probability: '中风险', basis: '高龄、心外术后卧床和低蛋白状态叠加。' },
      ],
      labs: [
        { item: '胸腔引流量', value: '260ml/2h', status: '偏高', recommendation: '每 30 分钟复核趋势，必要时通知心外科床旁评估。' },
        { item: '乳酸', value: '3.2mmol/L', status: '升高', recommendation: '结合血压、尿量和血气评估灌注状态。' },
        { item: '尿量', value: '0.4ml/kg/h', status: '偏低', recommendation: '复核容量状态和肾功能，必要时调整血管活性药。' },
      ],
      recommendations: ['ICU 持续监护 24-48 小时，动态记录引流量和血流动力学。', '床旁复核凝血、血红蛋白、血气和乳酸，必要时启动输血和止血流程。', '护理侧重点记录疼痛、咳痰、肺部听诊和早期康复耐受情况。'],
      alerts: [
        {
          id: 'wd-post-bleeding',
          type: 'critical',
          stage: '术后',
          title: '术后风险提醒',
          message: '系统检测到术后出血和低心排综合征并发风险，需要持续关注。',
          riskScore: 89,
          factors: ['胸腔引流量 260ml/2h', '乳酸 3.2mmol/L', '尿量偏低', '术前 LVEF 42%'],
          recommendation: '请 ICU、心外科和麻醉科联合复核，优先排查活动性出血、容量不足和心功能低下。',
          confirmed: false,
        },
      ],
      generatedAt: '2026-06-13 18:40',
    },
  },
  {
    id: 'HD-20260612-004',
    name: '孙伟',
    gender: '男',
    age: 68,
    inpatientNo: 'ZY20260612004',
    department: '泌尿外科',
    bedNumber: '10床',
    surgeryName: '经尿道前列腺等离子电切术',
    surgeryLevel: '4 级',
    plannedTime: '2026-06-12 14:00',
    stage: '术中',
    riskLevel: '中风险',
    alerts: 1,
    dataSource: 'Oracle同步',
    suggestions: {
      preoperative: ['术前复核凝血、尿培养、前列腺体积和抗凝用药史，明确冲洗液管理方案。'],
      intraoperative: ['术中关注冲洗液出入量、血压、血钠和出血量，出现低钠或出血趋势时立即报警。'],
      postoperative: ['术后观察血尿、膀胱冲洗通畅度、尿潴留和感染指标，必要时调整抗感染及止血方案。'],
    },
    preoperativeAssessment: {
      score: 72,
      level: '中风险',
      factors: ['68岁', '前列腺体积约85ml', '尿潴留病史', '术前尿白细胞升高'],
      recommendations: ['术前复核尿培养结果并完成抗感染覆盖。', '明确术中冲洗液和电解质监测节点。', '术后保持膀胱冲洗通畅并记录血尿颜色变化。'],
      reasoningSteps: [
        { title: '术式风险', detail: '经尿道电切术存在出血、低钠和冲洗液吸收风险。' },
        { title: '感染风险', detail: '尿白细胞升高提示术前感染风险需控制。' },
        { title: '出血风险', detail: '腺体体积大且高龄，系统将出血风险评为需重点管理。' },
        { title: '管理建议', detail: '推理结果指向术中电解质、冲洗液和术后血尿监测。' },
      ],
      discussionRecord: '术前讨论记录：患者孙伟，男，68岁，因前列腺增生并反复尿潴留拟行经尿道前列腺等离子电切术。术前评估提示腺体体积较大，尿白细胞升高，需关注感染、出血、低钠血症和术后尿潴留风险。泌尿外科、麻醉科和护理讨论后认为手术指征明确，术前需完成尿培养复核和抗感染准备，术中记录冲洗液出入量并监测血压、电解质和出血量。家属已知情，拟按计划手术。',
      generatedAt: '2026-06-11 16:10',
    },
    intraoperativeMonitoring: {
      summary: '术中冲洗液使用量增加，血钠较术前下降，系统提示警告报警。',
      vitals: [
        { time: '14:10', bloodPressure: '138/80', heartRate: 76, spo2: 99, bleeding: '60ml', urine: '冲洗中', riskScore: 36 },
        { time: '14:45', bloodPressure: '126/74', heartRate: 82, spo2: 98, bleeding: '180ml', urine: '冲洗中', riskScore: 55 },
        { time: '15:20', bloodPressure: '116/70', heartRate: 88, spo2: 98, bleeding: '260ml', urine: '冲洗中', riskScore: 69 },
        { time: '15:50', bloodPressure: '120/72', heartRate: 84, spo2: 99, bleeding: '300ml', urine: '冲洗中', riskScore: 63 },
      ],
      alerts: [
        {
          id: 'sw-intra-sodium',
          type: 'warning',
          stage: '术中',
          title: '术中预警',
          message: '冲洗液使用量增加并伴风险评分升高，需关注低钠和出血风险。',
          riskScore: 69,
          factors: ['冲洗液使用量增加', '出血量 260ml', '血压较基础下降', '手术时间延长'],
          recommendation: '复核血钠和冲洗液出入量，控制切除深度，必要时短暂停止操作并评估出血点。',
          confirmed: false,
        },
      ],
    },
    postoperativeAssessment: {
      score: 68,
      level: '中风险',
      complications: [
        { name: '术后出血', probability: '中风险', basis: '术中出血量中等，需观察血尿颜色。' },
        { name: '泌尿系感染', probability: '中风险', basis: '术前尿白细胞升高，需继续抗感染。' },
      ],
      labs: [
        { item: '血钠', value: '134mmol/L', status: '轻度偏低', recommendation: '复查电解质，限制低渗液体输入。' },
        { item: '尿色', value: '淡红色', status: '需观察', recommendation: '保持冲洗通畅，记录颜色和血块。' },
        { item: '体温', value: '37.6°C', status: '临界', recommendation: '结合血常规和尿培养调整抗感染方案。' },
      ],
      recommendations: ['术后 24 小时持续膀胱冲洗，观察尿色和血块。', '复查血钠、血红蛋白和感染指标。', '拔管前评估排尿通畅度和残余尿量。'],
      alerts: [],
      generatedAt: '2026-06-12 18:30',
    },
  },
  {
    id: 'HD-20260613-003',
    name: '吴德明',
    gender: '男',
    age: 58,
    inpatientNo: 'ZY20260613003',
    department: '胸外科',
    bedNumber: '03床',
    surgeryName: '胸腔镜右肺上叶切除术',
    surgeryLevel: '4 级',
    plannedTime: '2026-06-13 10:30',
    stage: '术前',
    riskLevel: '中风险',
    alerts: 0,
    dataSource: 'Oracle同步',
    suggestions: {
      preoperative: ['术前复核肺功能、心电图、凝血和影像定位，明确单肺通气风险和术后肺不张预防。'],
      intraoperative: ['术中监测血氧、气道压力和出血量，低氧趋势出现时提示调整通气策略。'],
      postoperative: ['术后结合影像、血氧、咳痰和炎症指标，提前干预肺不张、感染和疼痛影响。'],
    },
    preoperativeAssessment: {
      score: 66,
      level: '中风险',
      factors: ['右上肺占位', 'FEV1 预计值 68%', '吸烟史 30年', '术后肺不张风险'],
      recommendations: ['术前完成呼吸训练和雾化排痰指导。', '麻醉科确认单肺通气方案和低氧处理预案。', '术后早期下床、镇痛和肺康复任务同步下达。'],
      reasoningSteps: [
        { title: '肺功能识别', detail: 'FEV1 预计值 68%，提示单肺通气和术后肺康复需重点管理。' },
        { title: '术式匹配', detail: '胸腔镜肺叶切除属于 4 级手术，存在出血、漏气和肺不张风险。' },
        { title: '生活史叠加', detail: '长期吸烟增加痰液潴留和感染概率。' },
        { title: '建议生成', detail: '系统将呼吸训练、单肺通气预案和术后肺康复列入关键动作。' },
      ],
      discussionRecord: '术前讨论记录：患者吴德明，男，58岁，因右上肺占位拟行胸腔镜右肺上叶切除术。术前肺功能提示 FEV1 预计值约68%，合并长期吸烟史，围术期主要风险为单肺通气耐受差、术后肺不张、肺部感染、漏气及出血。胸外科、麻醉科和护理讨论认为手术指征明确，需术前加强呼吸训练，术中关注血氧和气道压力，术后落实镇痛、排痰和早期活动。患者及家属知情后同意手术。',
      generatedAt: '2026-06-12 15:40',
    },
    intraoperativeMonitoring: {
      summary: '模拟术中单肺通气后血氧短时下降，调整通气参数后恢复。',
      vitals: [
        { time: '10:45', bloodPressure: '128/78', heartRate: 74, spo2: 99, bleeding: '50ml', urine: '40ml', riskScore: 34 },
        { time: '11:20', bloodPressure: '122/74', heartRate: 82, spo2: 95, bleeding: '120ml', urine: '35ml', riskScore: 56 },
        { time: '12:05', bloodPressure: '118/70', heartRate: 86, spo2: 93, bleeding: '180ml', urine: '30ml', riskScore: 64 },
        { time: '12:40', bloodPressure: '124/72', heartRate: 80, spo2: 97, bleeding: '220ml', urine: '40ml', riskScore: 48 },
      ],
      alerts: [],
    },
    postoperativeAssessment: {
      score: 61,
      level: '中风险',
      complications: [
        { name: '肺不张', probability: '中风险', basis: '肺功能储备下降和吸烟史。' },
        { name: '肺部感染', probability: '中风险', basis: '术后咳痰能力和疼痛影响排痰。' },
      ],
      labs: [
        { item: '血氧饱和度', value: '95%', status: '可接受', recommendation: '继续吸氧和呼吸训练。' },
        { item: '胸管气漏', value: '少量', status: '需观察', recommendation: '记录咳嗽后气漏变化。' },
        { item: '白细胞', value: '10.8×10^9/L', status: '轻度升高', recommendation: '结合体温和影像动态复查。' },
      ],
      recommendations: ['术后加强镇痛，促进有效咳嗽和排痰。', '每日评估胸管引流和气漏情况。', '早期下床活动并复查胸片。'],
      alerts: [],
      generatedAt: '2026-06-13 17:30',
    },
  },
  {
    id: 'HD-20260614-001',
    name: '张建国',
    gender: '男',
    age: 68,
    inpatientNo: 'ZY20260614001',
    department: '普外科',
    bedNumber: '12床',
    surgeryName: '腹腔镜胃癌根治术',
    surgeryLevel: '4 级',
    plannedTime: '2026-06-14 09:00',
    stage: '术前',
    riskLevel: '高风险',
    alerts: 1,
    dataSource: 'Oracle同步',
    suggestions: {
      preoperative: ['术前复核贫血、低蛋白、凝血和营养状态，完成麻醉评估和备血确认。'],
      intraoperative: ['术中关注出血量、体温、血压和吻合口灌注，必要时提示输血和保温处置。'],
      postoperative: ['术后结合体温、腹痛、引流液和炎症指标，重点预警吻合口漏、感染和营养不良。'],
    },
    preoperativeAssessment: {
      score: 84,
      level: '高风险',
      factors: ['68岁', '胃癌根治术', '血红蛋白 92g/L', '白蛋白 29g/L', '体重下降 6kg'],
      recommendations: ['术前营养支持并复核白蛋白和血红蛋白。', '完成备血、凝血、麻醉风险和深静脉血栓预防确认。', '术后重点监测引流液性质、体温、腹痛和炎症指标。'],
      reasoningSteps: [
        { title: '肿瘤手术风险', detail: '胃癌根治术为 4 级手术，存在出血、感染和吻合口并发症风险。' },
        { title: '贫血低蛋白', detail: '血红蛋白 92g/L、白蛋白 29g/L 提示耐受性和愈合能力下降。' },
        { title: '营养下降', detail: '近期体重下降 6kg，系统判定术前营养干预为关键事项。' },
        { title: '闭环建议', detail: '建议围绕备血、营养、DVT 预防和术后引流监测形成术前讨论记录。' },
      ],
      discussionRecord: '术前讨论记录：患者张建国，男，68岁，因胃癌拟行腹腔镜胃癌根治术。术前评估提示贫血、低蛋白、近期体重下降，围术期主要风险为术中出血、吻合口漏、感染、营养不良及血栓事件。普外科、麻醉科和护理讨论认为手术指征明确，需术前完成营养支持、备血、凝血复核和DVT预防方案，术后严密观察腹痛、体温、引流液及炎症指标。家属已充分知情，同意按计划手术。',
      generatedAt: '2026-06-13 16:30',
    },
    intraoperativeMonitoring: {
      summary: '模拟术中分离胃周组织时出血量上升，经止血和补液后趋于稳定。',
      vitals: [
        { time: '09:20', bloodPressure: '130/78', heartRate: 78, spo2: 99, bleeding: '80ml', urine: '50ml', riskScore: 38 },
        { time: '10:15', bloodPressure: '116/70', heartRate: 88, spo2: 98, bleeding: '300ml', urine: '35ml', riskScore: 62 },
        { time: '11:00', bloodPressure: '104/66', heartRate: 96, spo2: 97, bleeding: '520ml', urine: '28ml', riskScore: 74 },
        { time: '11:45', bloodPressure: '112/68', heartRate: 90, spo2: 98, bleeding: '600ml', urine: '35ml', riskScore: 66 },
      ],
      alerts: [
        {
          id: 'zjg-intra-bleeding',
          type: 'warning',
          stage: '术中',
          title: '术中预警',
          message: '出血量和心率同步上升，建议复核止血和容量管理。',
          riskScore: 74,
          factors: ['累计出血量 520ml', '心率 96次/分', '尿量下降', '术前贫血'],
          recommendation: '复核胃周出血点，启动血红蛋白快速评估，必要时提前使用备血。',
          confirmed: false,
        },
      ],
    },
    postoperativeAssessment: {
      score: 78,
      level: '高风险',
      complications: [
        { name: '吻合口漏', probability: '中高风险', basis: '低蛋白和肿瘤根治术后组织愈合风险增加。' },
        { name: '腹腔感染', probability: '中风险', basis: '根治术后需结合体温、腹痛和引流液判断。' },
        { name: '营养不良', probability: '高风险', basis: '术前白蛋白低且体重下降。' },
      ],
      labs: [
        { item: '白蛋白', value: '28g/L', status: '低', recommendation: '营养科会诊，制定肠内/肠外营养过渡方案。' },
        { item: 'CRP', value: '62mg/L', status: '升高', recommendation: '结合体温、腹痛和引流液动态复查。' },
        { item: '腹腔引流液', value: '淡血性 120ml/d', status: '需观察', recommendation: '记录颜色、量和气味，警惕吻合口漏。' },
      ],
      recommendations: ['术后每日复核腹部体征、体温、引流液和感染指标。', '营养科参与制定 7 天营养支持计划。', '早期活动并执行血栓预防。'],
      alerts: [],
      generatedAt: '2026-06-14 17:20',
    },
  },
];

export const perioperativeStageSummary = [
  { stage: '术前', count: 2, status: '讨论与风险预测生成中' },
  { stage: '术中', count: 1, status: '实时监测与报警待处理' },
  { stage: '术后', count: 1, status: '二次干预建议已生成' },
];
