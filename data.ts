
import { Case, CaseStatus, Role, Attendee, DiscussionNote, PreopRecord, QCResult, ActionItem, ComplexQCResult, FindingSeverity, QCFinding } from './types';

export const ROLE_DETAILS: { [key in Role]: { color: string; bg: string; } } = {
  [Role.HOST]: { color: 'text-brand-blue', bg: 'bg-blue-100' },
  [Role.SURGEON]: { color: 'text-brand-green', bg: 'bg-green-100' },
  [Role.ANESTHETIST]: { color: 'text-brand-purple', bg: 'bg-purple-100' },
  [Role.RADIOLOGIST]: { color: 'text-brand-cyan', bg: 'bg-cyan-100' },
  [Role.RADIOTHERAPY]: { color: 'text-purple-600', bg: 'bg-purple-100' },
  [Role.PATHOLOGY]: { color: 'text-pink-600', bg: 'bg-pink-100' },
  [Role.MED_ONCOLOGY]: { color: 'text-red-600', bg: 'bg-red-100' },
  [Role.NURSE]: { color: 'text-brand-orange', bg: 'bg-orange-100' },
  [Role.RECORDER]: { color: 'text-brand-gray', bg: 'bg-gray-200' },
};

export type DepartmentDictionaryItem = {
  name: string;
  shortcuts: string[];
};

export const DEPARTMENT_DICTIONARY: DepartmentDictionaryItem[] = [
  { name: '普外科', shortcuts: ['pwg', 'pwai', 'wai'] },
  { name: '神经外科', shortcuts: ['snwk', 'sjwk', 'neuro'] },
  { name: '心外科', shortcuts: ['xwk', 'card'] },
  { name: '麻醉科', shortcuts: ['mzk', 'anes'] },
  { name: '放射科', shortcuts: ['fsk', 'radio'] },
  { name: '放疗科', shortcuts: ['flk', 'rt'] },
  { name: '肿瘤内科', shortcuts: ['zlnk', 'onco'] },
  { name: '内分泌科', shortcuts: ['nfm', 'endo'] },
  { name: '手术室', shortcuts: ['sss', 'ors'] },
  { name: '病理科', shortcuts: ['blk', 'path'] },
  { name: '病案管理科', shortcuts: ['baglk', 'mr'] },
];

export const STATUS_DETAILS: { [key in CaseStatus]: { color: string; icon: string; } } = {
    [CaseStatus.PENDING]: { color: 'text-status-pending', icon: 'bell' },
    [CaseStatus.CONVENED]: { color: 'text-blue-500', icon: 'users' },
    [CaseStatus.IN_PROGRESS]: { color: 'text-status-progress', icon: 'loader' },
    [CaseStatus.SIGNED]: { color: 'text-status-signed', icon: 'checkCircle' },
};

export const MOCK_ATTENDEES: Attendee[] = [
  { userId: '1', name: '李XX', department: '普外科', title: '主任医师', role: Role.HOST },
  { userId: '2', name: '王XX', department: '普外科', title: '主治医师', role: Role.SURGEON },
  { userId: '3', name: '赵XX', department: '麻醉科', title: '副主任医师', role: Role.ANESTHETIST },
  { userId: '4', name: '陈XX', department: '放射科', title: '主治医师', role: Role.RADIOLOGIST },
  { userId: '5', name: '刘XX', department: '手术室', title: '手术室护士长', role: Role.NURSE },
  { userId: '6', name: '张XX', department: '病案管理科', title: '病案管理科', role: Role.RECORDER },
];

export const MOCK_CASES: Case[] = [
  {
    id: '123456',
    patient: { name: '张国强', gender: '男', age: 58, bedNumber: '12', inpatientId: '123456' },
    department: '普外科',
    status: CaseStatus.IN_PROGRESS,
    host: '李XX',
    scheduledAt: new Date(),
    keyPoints: '胰头癌根治术(Whipple)；合并糖尿病、高血压；高风险',
    riskTags: ['出血高风险', '胰瘘风险', '糖尿病'],
    attendees: MOCK_ATTENDEES,
  },
    {
    id: '654321',
    patient: { name: '王丽华', gender: '女', age: 67, bedNumber: '08', inpatientId: '654321' },
    department: '心外科',
    status: CaseStatus.SIGNED,
    host: '刘教授',
    scheduledAt: new Date(new Date().setDate(new Date().getDate() - 1)),
    keyPoints: '主动脉瓣重度狭窄；拟TAVR；左主干病变',
    riskTags: ['高龄', '凝血异常'],
    attendees: MOCK_ATTENDEES.slice(0, 4),
  },
  {
    id: '789012',
    patient: { name: '李明', gender: '男', age: 45, bedNumber: '21', inpatientId: '789012' },
    department: '神经外科',
    status: CaseStatus.PENDING,
    host: '孙主任',
    scheduledAt: new Date(new Date().setDate(new Date().getDate() + 1)),
    keyPoints: '鞍区占位；视力下降；垂体瘤可能',
    riskTags: [],
    attendees: [],
  }
];

export const MOCK_TIMELINE: DiscussionNote[] = [
  { id: 't1', timestamp: '09:32', attendee: MOCK_ATTENDEES[1], summary: '汇报病历摘要及手术初步方案', details: '患者，张国强，男，58岁，因“进行性皮肤巩膜黄染伴上腹部隐痛1月”入院。查体：深黄疸，上腹部轻压痛。实验室检查：总胆红素280 μmol/L，CA19-9 > 1000 U/mL。初步诊断：胰头癌，梗阻性黄疸。拟行胰十二指肠切除术（Whipple术）。术前已行ENBD减黄，目前黄疸较前好转。' },
  { id: 't2', timestamp: '09:35', attendee: MOCK_ATTENDEES[3], summary: '影像学要点及可切除性评估', details: '腹部增强CT（三期扫描）见胰头部不规则肿块，大小约3.1×3.2cm。肿瘤与肠系膜上静脉（SMV）/门静脉（PV）汇合处关系密切，但局部血管壁尚清晰，存在脂肪间隙，判断为NCCN标准“可切除”状态。未见肝脏、腹膜等远处转移征象。胆总管下段及胰管明显扩张。', attachments: [{ type: 'image', name: 'CT Scan Axial View', url: 'https://images.unsplash.com/photo-1530497610245-982158354248?q=80&w=800' }] },
  { id: 't3', timestamp: '09:40', attendee: MOCK_ATTENDEES[2], summary: '麻醉评估与风险管理计划', details: '患者ASA分级III级。主要合并症：1) 2型糖尿病10年，HbA1c 7.5%，围术期血糖波动风险高，需胰岛素泵精细调控。2) 高血压5年。心肺功能评估可耐受手术。麻醉风险：大出血、循环不稳定、低体温。方案：全麻+胸段硬膜外联合麻醉，建立有创动脉压监测。' },
  { id: 't4', timestamp: '09:46', attendee: MOCK_ATTENDEES[4], summary: '手术室及术后护理准备', details: '器械：Whipple手术器械包、能量平台、血管吻合器械均已备齐。ICU床位已确认预留。术中保温：采用充气式保温毯及液体加温器。备齐各类型引流管，并制定详细引流液观察与记录方案。准备SBAR交接单。' },
  { id: 't5', timestamp: '09:55', attendee: MOCK_ATTENDEES[0], summary: '讨论总结与最终决策', details: '综合意见：1. 诊断明确：胰头癌，可切除。2. 手术指征明确，无绝对禁忌。3. 主要风险及预案已讨论清晰：a) 出血风险（备血、自体血回输）；b) 胰瘘风险（规范吻合技术，术中应用生长抑素）；c) 血糖控制（胰岛素泵）；d) 术后管理（ICU监护）。共识：同意按计划施行胰十二指肠切除术。' },
];

export const MOCK_ACTION_ITEMS: ActionItem[] = [
  { id: 'a1', text: '与家属再次沟通胰瘘风险', assignedTo: '王XX', status: 'todo' },
  { id: 'a2', text: '预约术后ICU床位', assignedTo: '刘XX', status: 'done' },
  { id: 'a3', text: '核对备血库存', assignedTo: '张XX', status: 'todo' },
];

export const MOCK_PREOP_RECORD: PreopRecord = {
  header: {
    department: '普外科',
    patientName: '张国强',
    gender: '男',
    age: 58,
    bedNumber: '12床',
    inpatientId: '123456',
    discussionDate: '2025-09-04',
  },
  participants: MOCK_ATTENDEES,
  preoperativeDiagnosis: '胰头癌（cT2N0M0，伴梗阻性黄疸）；2型糖尿病（血糖控制欠佳）；高血压病2级（中危组）。',
  surgicalIndications: '1. 胰头占位诊断明确，影像学评估为可切除状态。\n2. 肿瘤导致胆道梗阻，出现严重黄疸，有手术解除梗阻指征。\n3. 患者一般情况可，心肺功能评估可耐受该复杂手术。无绝对手术禁忌证。',
  surgicalPlanAndAnesthesia: '计划术式：开腹胰十二指肠切除术（Whipple）+标准淋巴结清扫。\n麻醉方案：气管插管全身麻醉+胸段硬膜外阻滞联合麻醉。术中行有创动脉压、中心静脉压监测。',
  preoperativePreparation: '1. 减黄治疗：经ENBD引流后，总胆红素已由280μmol/L降至85μmol/L。\n2. 血糖管理：已停用口服降糖药，改用胰岛素泵控制血糖，目标空腹血糖<7.8mmol/L。\n3. 备血：交叉配血，备红细胞悬液4U，血浆400ml。\n4. 知情同意：已与患者及家属详细沟通，签署手术、麻醉、输血等相关同意书。',
  discussionOpinions: {
    surgeonReport: '患者，男，58岁，主诉“进行性黄疸1月”。查体深黄疸，总胆红素280μmol/L。CT示胰头3×3.2cm占位，考虑胰头癌，可切除。已行ENBD减黄治疗。',
    patientCondition: '合并2型糖尿病10年（HbA1c 7.5%）及高血压5年。心肺功能评估可耐受手术，ASA III级。需重点关注围术期血糖管理和心血管事件风险。',
    risksAndPrevention: '**主要风险及防范措施**：\n1. **术中大出血**：肿瘤紧邻SMV/PV，解剖复杂。对策：术中精细解剖，备好自体血回输机，备血充足。\n2. **术后胰瘘（B/C级）**：发生率高，后果严重。对策：采用规范的胰肠吻合技术（如Blumgart吻合），术中应用生长抑素类药物，术后通畅引流并严密监测引流液淀粉酶。\n3. **胆漏/胃排空延迟**：对策：确保胆肠吻合口血供良好，术后早期肠内营养支持。\n4. **围术期血糖紊乱**：对策：术前胰岛素泵调整，术中、术后（尤其ICU期间）持续监测并调整胰岛素用量。',
    nursingOpinion: '器械、耗材已按Whipple手术标准备齐。ICU床位已协调。重点关注术中保温、体位保护。已制定详细的引流管护理计划，并准备SBAR交接模板，确保与ICU的无缝交接。',
    familyCommunication: '已与家属详细沟通手术的必要性、复杂性、高风险性。重点解释了胰瘘、出血等严重并发症的可能性及应对策略，家属表示理解并同意手术。',
  },
  hostSummary: '总结：1. 诊断：胰头癌（可切除期）伴梗阻性黄疸，合并2型糖尿病、高血压。\n2. 治疗方案：一致同意行开腹胰十二指肠切除术。\n3. 关键风险及对策已明确：重点防范术中出血、术后胰瘘及血糖紊乱，并已制定详细预案。\n4. 准备工作：减黄效果满意，血糖调整中，备血、ICU床位均已落实。家属知情同意完备。综上，手术指征明确，风险可控，同意按计划手术。',
  signatures: {
    host: '李XX',
    recorder: '张XX',
  },
};

export const MOCK_QC_RESULT: QCResult = {
  completeness: [{ issue: '各项记录完整', suggestion: '', status: 'pass' }],
  normativity: [{ issue: '术语使用规范', suggestion: '', status: 'pass' }],
  logic: [{ issue: '诊疗逻辑自洽', suggestion: '', status: 'pass' }],
  risks: [{ issue: '凝血与体温监测应在麻醉卡明确', suggestion: '在麻醉记录中补充具体的监测频率和阈值。', status: 'fail' }],
  suggestions: [{ issue: '家属沟通记录可更具体', suggestion: '为“与家属沟通”段补充术后可能转ICU时长范围与镇痛方案沟通示例语句。', status: 'fail' }],
};

export const SECTION_NAV_ITEMS = [
    { id: 'header', label: '文首信息' },
    { id: 'participants', label: '参加讨论者' },
    { id: 'preoperativeDiagnosis', label: '术前诊断' },
    { id: 'surgicalIndications', label: '手术指征' },
    { id: 'surgicalPlanAndAnesthesia', label: '方案与麻醉' },
    { id: 'preoperativePreparation', label: '术前准备' },
    { id: 'discussionOpinions', label: '具体意见' },
    { id: 'hostSummary', label: '总结与签字' },
];

export const MOCK_COMPLEX_QC_RESULT: ComplexQCResult = {
  overallScore: 82,
  summary: '文档结构完整，但在风险防范措施的具体化和术语规范性上存在可改进空间。共发现4个问题点。',
  findings: [
    {
      id: 'qc1',
      category: '风险点',
      severity: FindingSeverity.MAJOR,
      issue: '胰瘘风险防范措施不够具体',
      excerpt: '对策：采用规范的胰肠吻合技术（如Blumgart吻合），术中应用生长抑素类药物...',
      suggestion: '建议补充具体吻合技术选择的依据，并明确生长抑素的使用剂量、时机和疗程。',
      reference: '《外科手术安全核查与风险管理指南》'
    },
    {
      id: 'qc2',
      category: '规范性',
      severity: FindingSeverity.SUGGESTION,
      issue: '缩写词首次出现时未提供全称',
      excerpt: '术前已行ENBD减黄，目前黄疸较前好转。',
      suggestion: '建议在“ENBD”首次出现时，标注全称“内镜下鼻胆管引流术 (Endoscopic Nasobiliary Drainage)”。',
      reference: '《病案书写基本规范》第三部分'
    },
    {
      id: 'qc3',
      category: '完整性',
      severity: FindingSeverity.MAJOR,
      issue: '缺少对合并症（高血压）的管理计划',
      excerpt: '合并2型糖尿病10年（HbA1c 7.5%）及高血压5年。',
      suggestion: '病历中提到了高血压病史，但在术前准备和风险防范中未提及围术期血压管理的具体方案（如降压药的调整、目标血压范围等）。',
    },
    {
      id: 'qc4',
      category: '逻辑性',
      severity: FindingSeverity.SUGGESTION,
      issue: '家属沟通记录可更量化',
      excerpt: '重点解释了胰瘘、出血等严重并发症的可能性及应对策略...',
      suggestion: '为使沟通记录更严谨，建议补充说明已告知并发症的大致发生概率范围（如“已告知胰瘘发生率约5-15%”）。',
    }
  ],
};

export const formatRecordToString = (record: PreopRecord): string => {
  const participants = record.participants.map(p => `${p.name}(${p.title})`).join('; ');
  return `
术前多学科讨论记录
=========================================

文首信息
-----------------------------------------
科别: ${record.header.department}
姓名: ${record.header.patientName}
性别: ${record.header.gender}
年龄: ${record.header.age}
床号: ${record.header.bedNumber}
住院号: ${record.header.inpatientId}
讨论日期: ${record.header.discussionDate}

参加讨论者
-----------------------------------------
${participants}

术前诊断
-----------------------------------------
${record.preoperativeDiagnosis}

手术指征
-----------------------------------------
${record.surgicalIndications}

手术方案及麻醉方式
-----------------------------------------
${record.surgicalPlanAndAnesthesia}

术前准备
-----------------------------------------
${record.preoperativePreparation}

具体讨论意见
-----------------------------------------
主治医师汇报：${record.discussionOpinions.surgeonReport}
全身情况：${record.discussionOpinions.patientCondition}
风险与防范：${record.discussionOpinions.risksAndPrevention}
护理意见：${record.discussionOpinions.nursingOpinion}
家属沟通：${record.discussionOpinions.familyCommunication}

主持人总结发言
-----------------------------------------
${record.hostSummary}

签字
-----------------------------------------
主持人签字: ____________
记录者签名: ____________
  `.trim();
};
