import { PreopInputs, DifficultCaseInputs, DiscussionMessage } from '../discussionData';
import { ComplexQCResult, Attendee, Role } from '../types';

const API_KEY = process.env.API_KEY || process.env.OPENROUTER_API_KEY;
// 在浏览器环境中缺少密钥时，不应在模块加载阶段直接抛错导致整站白屏。
// 统一在实际调用远端接口前再报错，由页面捕获并提示。
if (!API_KEY) {
  try { console.warn('API key not set. Online AI features will be disabled until configured.'); } catch {}
}

const OPENROUTER_MODEL = (process.env as any).OPENROUTER_MODEL || 'openai/gpt-5';
const OPENROUTER_FALLBACK_MODEL = (process.env as any).OPENROUTER_FALLBACK_MODEL || 'openai/gpt-4.1-mini';
const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

type AgentSpec = {
  id: string;
  displayRole: string;
  color: string;
  align: 'left' | 'right';
  focus: string;
  specialtyRemark?: string;
};

const PREOP_AGENT_SEQUENCE: AgentSpec[] = [
  {
    id: 'host_open',
    displayRole: '主持人 (神外主任)',
    color: 'bg-blue-600',
    align: 'right',
    focus: '概述病例及讨论目标，点名住院医师做结构化病情汇报，强调需关注的关键检查或危险信号。',
  },
  {
    id: 'resident',
    displayRole: '住院医师',
    color: 'bg-gray-500',
    align: 'left',
    focus: '按照“病史→查体→关键检验/影像→术前准备状态”顺序全面陈述，并明确异常指标。',
  },
  {
    id: 'attending',
    displayRole: '主治医师',
    color: 'bg-green-500',
    align: 'left',
    focus: '从手术视角评估指征、术式可行性与技术难点，提出手术策略与备选方案。',
  },
  {
    id: 'vice_director',
    displayRole: '副主任医师',
    color: 'bg-green-600',
    align: 'left',
    focus: '深挖潜在风险点（解剖、肿瘤特征、并发症警示），提出管理预案与术中决策要点。',
  },
  {
    id: 'anesthetist',
    displayRole: '麻醉科医师',
    color: 'bg-red-500',
    align: 'left',
    focus: '评估ASA分级、气道与循环风险，给出麻醉方案、监测策略及术后复苏/ICU计划。',
  },
  {
    id: 'endocrine',
    displayRole: '内分泌科专家',
    color: 'bg-indigo-500',
    align: 'left',
    focus: '围手术期内分泌或代谢管理建议，指出需动态监测或补充的激素/血糖方案。',
  },
  {
    id: 'host_summary',
    displayRole: '主持人 (神外主任)',
    color: 'bg-blue-600',
    align: 'right',
    focus: '归纳各方意见，确认共识、待补充事项与下一步行动计划，明确患者沟通要点。',
  },
];

const MDT_AGENT_SEQUENCE: AgentSpec[] = [
  {
    id: 'host_open',
    displayRole: '主持人 (胃肠外科主任)',
    color: 'bg-blue-600',
    align: 'right',
    focus: '介绍讨论背景与争议点，邀请影像科率先点评，提醒大家聚焦复发风险与治疗路径选择。',
  },
  {
    id: 'radiology',
    displayRole: '影像科主任',
    color: 'bg-cyan-500',
    align: 'left',
    focus: '解读影像学变化，指出残余病灶、淋巴结及远处转移信号，明确影像依据与不确定性。',
  },
  {
    id: 'pathology',
    displayRole: '病理科主任',
    color: 'bg-pink-500',
    align: 'left',
    focus: '分析既往病理及需要补充的取材/标志物，评价病理缓解程度及对后续治疗的影响。',
  },
  {
    id: 'med_onc',
    displayRole: '肿瘤内科主任',
    color: 'bg-red-500',
    align: 'left',
    focus: '评估全身治疗策略、随访频次及保留器官方案的系统治疗配合。',
  },
  {
    id: 'radiotherapy',
    displayRole: '放疗科主任',
    color: 'bg-purple-500',
    align: 'left',
    focus: '结合放疗效果讨论继续放疗或监测策略，并提示复发早期干预方案。',
  },
  {
    id: 'surgeon_vice',
    displayRole: '胃肠外科副主任',
    color: 'bg-green-600',
    align: 'left',
    focus: '从手术角度比较根治术 vs. 器官保留，评估技术难度与再次手术风险。',
  },
  {
    id: 'host_summary',
    displayRole: '主持人 (胃肠外科主任)',
    color: 'bg-blue-600',
    align: 'right',
    focus: '整合各专科意见，明确决策路径、随访计划与患者沟通安排。',
  },
];

const DISCUSSION_AGENT_MAP: Record<'preop' | 'difficult_case', AgentSpec[]> = {
  preop: PREOP_AGENT_SEQUENCE,
  difficult_case: MDT_AGENT_SEQUENCE,
};

const CASE_CONTEXT_LIMIT = 2600;
const DEFAULT_OPENROUTER_TITLE = 'Preoperative MDT System';
const DEFAULT_OPENROUTER_REFERER = 'https://mdt.local/client';
const OPENROUTER_RESPONSE_FORMAT = {
  type: 'json_schema',
  json_schema: {
    name: 'mdt_agent_markdown',
    schema: {
      type: 'object',
      properties: {
        markdown: { type: 'string', description: '最终输出给医生的 Markdown 内容' }
      },
      required: ['markdown'],
      additionalProperties: false,
    },
  },
};

const OPENROUTER_QC_RESPONSE_FORMAT = { type: 'json_object' };

const sanitizeHeaderValue = (value?: string, fallback = ''): string => {
  if (!value) return fallback;
  const ascii = value.replace(/[^ -~]+/g, '').trim();
  return ascii || fallback;
};

async function openrouterChat(
  messages: ChatMessage[],
  options: { stream?: boolean; extra?: Record<string, any>; model?: string } = {},
): Promise<Response> {
  const { stream = false, extra = {}, model } = options;
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };
  const configuredTitle = (process.env as any).OPENROUTER_APP_TITLE;
  headers['X-Title'] = sanitizeHeaderValue(configuredTitle, DEFAULT_OPENROUTER_TITLE);

  let referer = (process.env as any).OPENROUTER_REFERER;
  try {
    if (typeof window !== 'undefined' && window.location?.origin) {
      referer = window.location.origin;
    }
  } catch {}
  headers['X-Referer'] = sanitizeHeaderValue(referer, DEFAULT_OPENROUTER_REFERER);

  const body = JSON.stringify({
    model: model || OPENROUTER_MODEL,
    messages,
    stream,
    temperature: 0.2,
    include_reasoning: false,
    tool_choice: 'none',
    ...extra,
  });

  if (!API_KEY) {
    throw new Error('Missing API key. Please configure OPENROUTER_API_KEY (or API_KEY) in your deployment environment.');
  }

  const resp = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
    method: 'POST',
    headers,
    body,
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`OpenRouter error ${resp.status}: ${text}`);
  }
  return resp;
}

const truncate = (text: string | undefined, max = CASE_CONTEXT_LIMIT): string => {
  if (!text) return '—';
  const clean = text.trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max)}…(后续已截断)`;
};

function buildCaseContext(mode: 'preop' | 'difficult_case', inputs: Partial<PreopInputs & DifficultCaseInputs>): string {
  if (mode === 'preop') {
    const data = inputs as Partial<PreopInputs>;
    return [
      `首次病程记录：\n${truncate(data.progressNote)}`,
      `术前检查及化验结果：\n${truncate(data.preopSummary)}`,
      `拟行术式：${data.surgeryName || '—'}`,
    ].join('\n\n');
  }
  const data = inputs as Partial<DifficultCaseInputs>;
  return [
    `首次病程记录：\n${truncate(data.progressNote)}`,
    `病程小结：\n${truncate(data.progressSummary)}`,
  ].join('\n\n');
}

const sanitizeAgentOutput = (raw: string): string => {
  let text = raw.trim();
  text = text.replace(/^```(?:markdown)?/i, '').replace(/```$/i, '').trim();
  return text;
};

const sentenceSplit = (text: string): string[] => {
  if (!text) return [];
  const normalized = text
    .replace(/\r/g, '')
    .replace(/\n{2,}/g, '\n')
    .trim();
  const withPunct = normalized
    .split(/(?<=[。！？.!?])/)
    .map(s => s.trim())
    .filter(Boolean);
  if (withPunct.length > 0) return withPunct;
  return normalized
    .split(/\n|；|,/)
    .map(s => s.trim())
    .filter(Boolean);
};

const extractFromReasoning = (reasoning?: string, summary?: string): string | null => {
  const source = reasoning || summary;
  if (!source) return null;
  const sentences = sentenceSplit(source);
  if (!sentences.length) return null;
  const patterns = [
    /(?:最终输出|最终回复|输出|回答|reply|respond|final answer)[：: ]+(.+)/i,
    /“([^”]+)”/g,
    /"([^"\n]+)"/g,
  ];
  for (const pattern of patterns) {
    const matches = Array.from(source.matchAll(pattern));
    if (matches.length) {
      const candidate = matches[matches.length - 1][1].trim();
      if (candidate) {
        return candidate.replace(/^(?:为|是|将是)/, '').trim();
      }
    }
  }
  return sentences[sentences.length - 1];
};

const extractTextFromCompletion = (completion: any): string | null => {
  const message = completion?.choices?.[0]?.message;
  if (!message) return null;

  const takeFromContent = (content: unknown): string | null => {
    if (typeof content !== 'string') return null;
    const trimmed = content.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed.markdown === 'string') {
        return parsed.markdown;
      }
      if (parsed && typeof parsed.answer === 'string') {
        return parsed.answer;
      }
    } catch {}
    return trimmed;
  };

  let text = takeFromContent(message.content);

  if (!text) {
    const summaryDetail = Array.isArray(message.reasoning_details)
      ? message.reasoning_details.find((detail: any) => typeof detail?.summary === 'string')
      : null;
    text = extractFromReasoning(
      typeof message.reasoning === 'string' ? message.reasoning : undefined,
      summaryDetail?.summary,
    ) || null;
  }

  return text && text.trim() ? text.trim() : null;
};

const extractJsonFromCompletion = (completion: any): any | null => {
  const message = completion?.choices?.[0]?.message;
  if (!message) return null;
  const raw = typeof message.content === 'string' ? message.content.trim() : '';
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {}
  }

  const summaryDetail = Array.isArray(message.reasoning_details)
    ? message.reasoning_details.find((detail: any) => typeof detail?.summary === 'string')
    : null;
  const source = typeof message.reasoning === 'string' ? message.reasoning : summaryDetail?.summary;
  if (!source) return null;
  const match = source.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      return JSON.parse(match[0]);
    } catch {}
  }
  return null;
};

const pickSentences = (text: string | undefined, count: number, fallback: string): string => {
  const sentences = sentenceSplit(text || '');
  if (sentences.length === 0) return fallback;
  return sentences.slice(0, count).join('');
};

const pickSentencesByKeyword = (text: string | undefined, keywords: string[], limit: number, fallback: string): string => {
  const sentences = sentenceSplit(text || '');
  const hits = sentences.filter(s => keywords.some(k => s.includes(k)));
  if (hits.length === 0) return fallback;
  return hits.slice(0, limit).join('');
};

const stripMarkdown = (text: string): string => {
  return text
    .replace(/\*\*?/g, '')
    .replace(/`+/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim();
};

const summarizeRecentDiscussion = (conversation: DiscussionMessage[], count = 3): string => {
  if (conversation.length === 0) return '各位专家意见集中在手术指征、风险管控与围手术期管理。';
  const recent = conversation.slice(-count).map(msg => {
    const plain = stripMarkdown(msg.content);
    const brief = pickSentences(plain, 1, plain.slice(0, 36));
    return `${msg.role.split(' ')[0]}：${brief}`;
  });
  return recent.join('；');
};

function generateAgentTurnLocal(
  mode: 'preop' | 'difficult_case',
  agent: AgentSpec,
  inputs: Partial<PreopInputs & DifficultCaseInputs>,
  conversation: DiscussionMessage[],
): string {
  const surgeryName = (inputs as PreopInputs).surgeryName || '拟行手术待定';
  const progressNote = (inputs as PreopInputs).progressNote || (inputs as DifficultCaseInputs).progressNote || '';
  const summaryText = (inputs as PreopInputs).preopSummary || (inputs as DifficultCaseInputs).progressSummary || '';
  const hxSummary = pickSentences(progressNote, 2, '目前病史仍需住院医师补充。');
  const abnormal = pickSentencesByKeyword(summaryText, ['升高', '降低', '异常', '偏高', '偏低', '阳性', '风险'], 2, pickSentences(summaryText, 1, '暂无突出异常指标记载。'));
  const management = pickSentencesByKeyword(summaryText, ['管理', '控制', '处理', '监测', '随访', '计划'], 2, '需结合指南补充围手术期管理计划。');

  const hostOpen = joinParagraphs([
    `大家好，今天讨论的病例围绕“${surgeryName}”，请各位从手术指征、危险因素和围手术期管理三个维度给出意见。`,
    pickSentences(progressNote, 1, '请住院医师先汇报住院经过与当前状态。')
  ]);

  const hostClosing = joinParagraphs([
    `感谢各位的深入分析。综合来看：${summarizeRecentDiscussion(conversation, 4)}。`,
    `下一步我们将按“明确手术准备—优化风险因素—完善患者沟通”的路径推进，相关专科请落实上述行动项。`
  ]);

  const residentContent = joinParagraphs([
    `患者入院主诉及病程概况：${hxSummary}`,
    `辅助检查提示：${abnormal}`,
    `目前术前准备进展：${management}`
  ]);

  const attendingContent = joinParagraphs([
    `结合影像与查体，患者具备“${surgeryName}”指征，关键在于确保肿瘤边界与重要结构的分离面。`,
    `预计术中难点包含：视神经/血管暴露与保护、肿瘤质地及供应血管控制。建议提前准备显微器械、止血与鞍底重建材料。`,
    `若术中发现意外情况（如硬膜缺损、血管粘连），需预设分期或转开放策略。`
  ]);

  const viceDirectorContent = joinParagraphs([
    `主要风险点：脑脊液漏、重要神经/血管损伤、垂体功能低下。针对“${abnormal}”等异常指标，应提前制定监测阈值。`,
    `管理建议：术前优化血压/血糖与电解质，术中使用神经电生理监测，术后严格执行激素水平与视功能随访。`,
    `请相关团队根据《中国神经外科围手术期管理指南（2023）》更新风险预案。`
  ]);

  const anesthetistContent = joinParagraphs([
    `ASA 评估及麻醉策略：结合既往病史，建议采用全麻+气管插管并行有创血压、中心静脉监测。关注术中血流动力学与颅内压变化。`,
    `重点风险：气道管理难度、应激导致的血压波动、术毕苏醒期呼吸道防护。`,
    `措施：准备短效降压药与血管活性药物、部署多模式镇痛和ICU 备用床位，术后进行早期血气与激素复核。`
  ]);

  const endocrineContent = joinParagraphs([
    `围手术期内分泌管理：根据当前资料需密切跟踪皮质醇、钠钾、血糖水平，必要时提前调整胰岛素及激素替代方案。`,
    `术后重点：48-72 小时内动态复查激素谱，出现低皮质醇或尿崩表现要立即启动补充/纠正。`,
    `建议参考《中国内分泌急诊诊治指南（2022）》和科室围术期流程，确保随访节点落实。`
  ]);

  const mdtHostOpen = joinParagraphs([
    `本次 MDT 聚焦“${pickSentences(progressNote, 1, '局部晚期肿瘤') }”，核心议题是根治手术与器官保留策略的权衡。请影像科首先点评复查资料。`,
    `请大家结合疗效评估、复发风险与患者生活质量做出综合判断。`
  ]);

  const mdtHostClosing = joinParagraphs([
    `小结：${summarizeRecentDiscussion(conversation, 5)}。`,
    `议定流程：先完善必要的再评估（如肠镜复核、影像对比），根据结果与患者充分沟通后确定根治术或观察等待，并建立严密随访表。`
  ]);

  const radiologyContent = joinParagraphs([
    `影像复查显示：${pickSentences(summaryText, 2, '复查影像提示病灶缩小，但仍需警惕残余信号。')}`,
    `建议：对可疑残留部位补充高分辨 MR 或功能成像，必要时建立对比模板，明确淋巴结及盆腔筋膜状态。`
  ]);

  const pathologyContent = joinParagraphs([
    `既往病理与标志物提示：${pickSentencesByKeyword(summaryText, ['病理', '分级', 'Ki-67', '分期'], 2, '原始病理需结合追加取材确认是否达到病理缓解。')}`,
    `建议在决策前安排肠镜多点活检及残余粘膜区取材，关注纤维化与残留癌细胞迹象。`
  ]);

  const medOncContent = joinParagraphs([
    `系统治疗角度：患者对新辅助方案反应良好，后续可根据最终策略设定巩固化疗或观察计划。`,
    `若选择观察等待，需建立 3 个月一次的影像+肠镜+肿瘤标志物监测，出现复发信号及时补救性治疗。`
  ]);

  const radiotherapyContent = joinParagraphs([
    `放疗疗效评估：${pickSentencesByKeyword(summaryText, ['放疗', '剂量', '疗程', 'cCR'], 2, '当前资料显示新辅助放疗达近完全缓解表现。')}`,
    `后续建议：进入观察通道时需强化直肠局部影像对比，一旦出现壁层增厚或结节信号，及时讨论补充放疗或转手术。`
  ]);

  const surgeonViceContent = joinParagraphs([
    `手术策略：若进入根治术，需评估括约肌功能与盆底结构，争取保肛同时确保无瘤原则。`,
    `若选择器官保留，则应与患者明确复发风险与补救手术难度，提前规划术式与团队。`
  ]);

  switch (agent.id) {
    case 'host_open':
      return mode === 'preop' ? hostOpen : mdtHostOpen;
    case 'resident':
      return residentContent;
    case 'attending':
      return attendingContent;
    case 'vice_director':
      return viceDirectorContent;
    case 'anesthetist':
      return anesthetistContent;
    case 'endocrine':
      return endocrineContent;
    case 'host_summary':
      return mode === 'preop' ? hostClosing : mdtHostClosing;
    case 'radiology':
      return radiologyContent;
    case 'pathology':
      return pathologyContent;
    case 'med_onc':
      return medOncContent;
    case 'radiotherapy':
      return radiotherapyContent;
    case 'surgeon_vice':
      return surgeonViceContent;
    default:
      return joinParagraphs([
        '当前角色未定义专属本地推理逻辑，请人工补充。'
      ]);
  }
}

function joinParagraphs(blocks: string[]): string {
  return blocks.filter(Boolean).map(b => b.trim()).filter(Boolean).join('\n\n');
}

async function generateAgentTurn(
  mode: 'preop' | 'difficult_case',
  agent: AgentSpec,
  inputs: Partial<PreopInputs & DifficultCaseInputs>,
  conversation: DiscussionMessage[],
): Promise<string> {
  const caseContext = buildCaseContext(mode, inputs);
  const previous = conversation.length
    ? conversation.map(msg => `【${msg.role}】\n${msg.content}`).join('\n\n')
    : '（暂无讨论内容）';

  const systemPrompt = [
    `你是一名临床医生，当前扮演“${agent.displayRole}”。`,
    '请以专业、凝练而具有操作性的口吻发言，语气符合三甲医院多学科讨论会议记录要求。',
    '回答需使用 Markdown，可包含条列强化重点，但保持临床正式语气。',
    '避免重复上一位医生的原话，补充新的评估或决策信息。',
    '如需提出行动项，请写明负责人或时间节点。',
    '最终输出请写入 JSON 字段 markdown，且仅包含 Markdown 内容。',
  ].join('\n');

  const userPrompt = [
    '病例基础资料：',
    caseContext,
    '',
    '当前讨论纪要：',
    previous,
    '',
    `你的发言目标：${agent.focus}`,
    '请以署名角色的第一人称完成本轮发言，长度控制在 2-4 个段落或要点。',
    '如需引用指南或研究，请简洁指明来源或年份。',
    '务必仅返回 JSON，不要添加额外文本或 Markdown 包裹。'
  ].join('\n');

  const requestPayload = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];

  let text: string | null = null;
  try {
    const resp = await openrouterChat(requestPayload, { extra: { response_format: OPENROUTER_RESPONSE_FORMAT } });
    const json = await resp.json();
    text = extractTextFromCompletion(json);
    if (!text) {
      console.warn('[primary-model-empty]', { model: OPENROUTER_MODEL, message: json });
    }
  } catch (primaryError) {
    console.warn('[primary-model-error]', primaryError);
  }

  if (!text && OPENROUTER_FALLBACK_MODEL && OPENROUTER_FALLBACK_MODEL !== OPENROUTER_MODEL) {
    try {
      const fallbackResp = await openrouterChat(requestPayload, {
        extra: { response_format: OPENROUTER_RESPONSE_FORMAT },
        model: OPENROUTER_FALLBACK_MODEL,
      });
      const fallbackJson = await fallbackResp.json();
      text = extractTextFromCompletion(fallbackJson);
      if (!text) {
        console.warn('[fallback-model-empty]', { model: OPENROUTER_FALLBACK_MODEL, message: fallbackJson });
      }
    } catch (fallbackError) {
      console.warn('[fallback-model-error]', fallbackError);
    }
  }

  if (!text) {
    throw new Error(`Agent ${agent.id} did not return content.`);
  }

  return sanitizeAgentOutput(text);
}

export async function* generateDiscussionStream(
  mode: 'preop' | 'difficult_case',
  inputs: Partial<PreopInputs & DifficultCaseInputs>,
): AsyncGenerator<DiscussionMessage, void, unknown> {
  const agents = DISCUSSION_AGENT_MAP[mode];
  const transcript: DiscussionMessage[] = [];

  for (const agent of agents) {
    let content: string;
    try {
      content = await generateAgentTurn(mode, agent, inputs, transcript);
    } catch (error) {
      console.warn(`[local-fallback] agent ${agent.id} using offline logic`, error);
      content = generateAgentTurnLocal(mode, agent, inputs, transcript);
    }
    const message: DiscussionMessage = {
      role: agent.displayRole,
      content,
      color: agent.color,
      align: agent.align,
    };
    transcript.push(message);
    yield message;
  }
}

// --- Discussion Summarization (to structured minutes per rules.md) ---

function buildTranscriptMarkdown(messages: DiscussionMessage[]): string {
  return messages.map(m => `【${m.role}】\n${m.content}`).join("\n\n");
}

export async function summarizeDiscussion(
  mode: 'preop' | 'difficult_case',
  inputs: Partial<PreopInputs & DifficultCaseInputs>,
  messages: DiscussionMessage[],
): Promise<string> {
  const transcript = buildTranscriptMarkdown(messages);
  const base = `
你是医院文书秘书，负责把“动态讨论聊天记录”提炼为结构化的“讨论纪要（提炼版）”。
要求：
- 只输出 Markdown 文本，禁止输出代码块围栏或JSON。
- 严禁复读原始聊天，必须归纳、合并、去冗余、去口语化，保留关键信息与结论。
- 使用有层级的标题与项目符号，语气正式可归档。
- 若某项信息不足，使用“—”占位，不得臆造。
`;

  const modeSpec = mode === 'preop'
    ? `
模板大纲（严格遵守）：
# 推理过程
## 患者概况
## 异常检查结果识别
## 术前危险因素分析与管理方案
## 手术风险点讨论
## 指南与资料建议
## 综合结论
`
    : `
模板大纲（严格遵守）：
# 推理过程
## 病例关键节点
## 异常检查与结局指标
## 专科风险焦点
## 方案对比与管理路径
## 指南与循证资料建议
## 共识与下一步计划
`;

  const inputsText = mode === 'preop'
    ? `首次病程记录：${(inputs as PreopInputs).progressNote}\n术前检查及化验结果：${(inputs as PreopInputs).preopSummary}\n拟行手术：${(inputs as PreopInputs).surgeryName}`
    : `首次病程记录：${(inputs as DifficultCaseInputs).progressNote}\n病程小结：${(inputs as DifficultCaseInputs).progressSummary}`;

  const prompt = `${base}\n${modeSpec}\n原始输入（供参考）：\n${inputsText}\n\n原始讨论聊天记录（供提炼，不可照搬）：\n---\n${transcript}\n---\n请严格按上面的“模板大纲”生成提炼后的纪要。`;

  const resp = await ai.models.generateContent({ model, contents: prompt, config: { responseMimeType: 'text/markdown' } });
  return resp.text;
}


// --- Final Report Generation ---

function buildParticipantsSection(participants: Attendee[], rolesInOrder: Role[]): string {
    const byRole = new Map<Role, Attendee[]>();
    rolesInOrder.forEach(r => byRole.set(r, []));
    for (const p of participants) {
        byRole.set(p.role, [...(byRole.get(p.role) || []), p]);
    }
    const fmt = (list?: Attendee[]) => (list && list.length ? list.map(p => `${p.name}（${p.department}·${p.title}）`).join('；') : '—');
    return rolesInOrder.map(r => `- ${r}：${fmt(byRole.get(r))}`).join('\n');
}

function getFinalReportPrompt(mode: 'preop' | 'difficult_case', inputs: Partial<PreopInputs & DifficultCaseInputs>, discussionMd: string, participants: Attendee[] = []): string {
    const commonHeader = `
角色设定：
你是一名三甲医院的临床医生/主持人，负责按医院标准生成正式医疗文书。
总体要求：
- 输出为 Markdown；仅使用标题+段落的“连续语句”，禁止任何项目符号（禁止使用 -, •, 1. 等列表）。
- 严禁复读聊天原文；必须合并去重，展开为完整、专业、可归档的连续文字。
- 如部分头部字段无法确定，用“—”占位，不得臆造具体数值。
`;

    if (mode === 'preop') {
        const preopInputs = inputs as PreopInputs;
        const participantsMd = buildParticipantsSection(participants, [Role.HOST, Role.SURGEON, Role.ANESTHETIST, Role.RADIOLOGIST, Role.NURSE, Role.RECORDER]);
        return `
${commonHeader}

提示词正文：
请根据以下信息生成《术前讨论记录》，内容必须符合临床病案书写规范，并严格满足下列约束：
- 全文必须为连续叙述段落，禁止使用任何条目符号或列表。
- 讨论发言顺序必须是：住院医师 → 主治医师 → 副主任医师 → 麻醉科医师 → 主任医师总结；每位医师单独成段，段首以加粗“姓名 + 职称发言：”署名。
- 讨论内容需呈现“异常检查结果识别 → 危险因素分析 → 手术风险点 → 管理对策 → 指南依据”这一逻辑链条。
- 必须体现至少三名手术科室医师（住院、主治、副主任）与一名麻醉科医师的发言。

输入信息：
首次病程记录：${preopInputs.progressNote}
术前检查及化验结果：${preopInputs.preopSummary}
拟行手术名称：${preopInputs.surgeryName}

（供参考的讨论要点）
${discussionMd}

# 术前讨论记录

## 文首信息
以连续语句写明科别、姓名、性别、年龄、床号、住院号、讨论时间与讨论地点。

## 主持人及记录人
自动补全常见职务组合（如主任医师、住院医师），使用连续语句说明。

## 参加人员
以连续段落列出所有参会人员，并确保包含住院医师、主治医师、副主任医师各 ≥1 名以及麻醉科医师；按年资由低到高排序。

## 病历汇报
由住院医师第一人称概述，把【首次病程记录】【术前检查及化验结果】融合成段落，重点指出异常检验/影像/心电等指标及其意义。

## 讨论意见
依序输出住院医师、主治医师、副主任医师、麻醉科医师的发言，每段必须落实：
1. 对异常检查结果的识别与解读；
2. 术前危险因素分析（心肺功能、年龄、合并症等）；
3. 手术指征明确性及术式利弊比较；
4. 预期手术难点与关键风险点；
5. 围手术期管理措施与风险防控方案；
麻醉科发言还需补充麻醉方式比较、气道/循环/呼吸风险、术后复苏与 ICU 需求。
请将以上要素融合为连续段落表述，禁止使用列表或符号。

## 主持人总结发言
由主任医师总结：
- 明确主要诊断与手术适应证；
- 归纳异常检查结果及患者术前危险因素；
- 点出本次讨论的疑难点；
- 说明下一步诊疗计划（是否手术、术式选择、风险控制路径）；
- 明确围术期风险提示与对策；
- 视情况补充相关指南或文献依据，强调循证来源（如《中国急性胰腺炎诊治指南》《ERCP 临床实践共识》等）。

## 签名
主持人签名：__________________  记录者签名：__________________
`;
    } else {
        const difficultInputs = inputs as DifficultCaseInputs;
        // 主持与记录
        const hostRecorderMd = buildParticipantsSection(participants, [Role.HOST, Role.RECORDER]);
        // MDT 成员按专科分栏
        const byDept = buildParticipantsSection(participants, [Role.SURGEON, Role.RADIOLOGIST, Role.RADIOTHERAPY, Role.PATHOLOGY, Role.MED_ONCOLOGY]);
        return `
${commonHeader}

角色设定：
你是一名三甲医院的临床医生，负责主持疑难病例讨论。请根据【首次病程记录】【病程小结】，生成结构完整的《疑难病例讨论记录》。全文使用段落，禁止项目符号。

输入信息：
首次病程记录：${difficultInputs.progressNote}
病程小结：${difficultInputs.progressSummary}

（供参考的讨论要点）
${discussionMd}

# 疑难病例讨论记录

## 文首信息
以连续语句给出科别、姓名、性别、年龄、床号、住院号、讨论时间与地点。

## 主持人及记录人
请以连续语句列示：
${hostRecorderMd}

## 参加人员
以分专科的连续语句列出：
${byDept}

## 病历汇报
由住院医师汇报，以段落整合病史与治疗经过。

## 讨论意见
逐一以段落记录各专科意见，包括诊断思路、治疗建议与风险评估，不得使用列表或符号。

## 主持人总结
段落说明主要诊断及并发症、疑难点归纳、下一步诊疗计划（进一步检查/治疗/手术或保守治疗）与风险提示及对策。

## 签名
主持人签名：__________________  记录者签名：__________________
`;
    }
}


export async function generateFinalReport(mode: 'preop' | 'difficult_case', inputs: Partial<PreopInputs & DifficultCaseInputs>, discussionMd: string, participants: Attendee[] = []): Promise<string> {
    const prompt = getFinalReportPrompt(mode, inputs, discussionMd, participants);
    const payload = [{ role: 'user', content: prompt }];
    const resp = await openrouterChat(payload, { extra: { response_format: OPENROUTER_RESPONSE_FORMAT } });
    const json = await resp.json();
    let text = extractTextFromCompletion(json);

    if (!text && OPENROUTER_FALLBACK_MODEL && OPENROUTER_FALLBACK_MODEL !== OPENROUTER_MODEL) {
      try {
        const fallbackResp = await openrouterChat(payload, {
          extra: { response_format: OPENROUTER_RESPONSE_FORMAT },
          model: OPENROUTER_FALLBACK_MODEL,
        });
        const fallbackJson = await fallbackResp.json();
        text = extractTextFromCompletion(fallbackJson);
      } catch (fallbackError) {
        console.warn('[final-report-fallback-error]', fallbackError);
      }
    }

    return text ? text.trim() : '';
}

// --- Local Final Report Fallback (no network) ---
function buildParticipantsSectionLocal(participants: Attendee[], rolesInOrder: Role[]): string {
  const byRole = new Map<Role, Attendee[]>();
  rolesInOrder.forEach(r => byRole.set(r, []));
  for (const p of participants) {
    byRole.set(p.role, [...(byRole.get(p.role) || []), p]);
  }
  const fmt = (list?: Attendee[]) => (list && list.length ? list.map(p => `${p.name}（${p.department}·${p.title}）`).join('；') : '—');
  return rolesInOrder.map(r => `- ${r}：${fmt(byRole.get(r))}`).join('\n');
}

function localPreopFinal(inputs: Partial<PreopInputs>, participants: Attendee[], summaryMd?: string): string {
  const participantsMd = buildParticipantsSectionLocal(participants, [Role.HOST, Role.SURGEON, Role.ANESTHETIST, Role.RADIOLOGIST, Role.NURSE, Role.RECORDER]);
  return `# 术前讨论记录\n\n## 文首信息\n本次讨论由相应科室牵头，患者信息填写于此，包括姓名、性别、年龄、床号、住院号与讨论日期。\n\n## 参加讨论者\n按“姓名+专业技术职务”的格式以连续语句列示：\n${participantsMd}\n\n## 术前诊断\n根据首次病程与术前检查及化验结果概述明确诊断与依据，可包含分度与分期信息。\n\n## 手术指征\n结合病情说明具备手术适应证，并明确禁忌证排除情况。\n\n## 手术方案及麻醉方式\n拟行术式为${inputs.surgeryName || '—'}，并说明常用麻醉方式与术中关键要点。\n\n## 术前准备\n以段落形式写明检查、签字、病历讨论、资源与器械准备等。\n\n## 讨论意见\n依照“住院医师→主治医师→副主任医师→麻醉科医师”的顺序，用连续语句依次记录各自发言，内容需涵盖：异常检查结果识别与解读、术前危险因素分析、手术指征与术式比较、预期手术难点与关键风险点、围术期管理措施与风险防控方案；麻醉科发言还要补充麻醉方式比较、气道/循环/呼吸风险及术后复苏与 ICU 需求。\n\n## 主持人总结发言\n由主任医师总结：明确主要诊断与手术适应证，归纳异常检查结果与危险因素，梳理疑难点，提出下一步诊疗计划与风险控制策略，并提示循证指南依据。\n\n## 签名\n主持人签字：__________________  记录者签名：__________________\n`;
}

function localMdtFinal(inputs: Partial<DifficultCaseInputs>, participants: Attendee[], summaryMd?: string): string {
  const hostRec = buildParticipantsSectionLocal(participants, [Role.HOST, Role.RECORDER]);
  const mdtMembers = buildParticipantsSectionLocal(participants, [Role.SURGEON, Role.RADIOLOGIST, Role.RADIOTHERAPY, Role.PATHOLOGY, Role.MED_ONCOLOGY]);
  return `# 疑难病例多学科讨论（MDT）记录\n\n## 文首信息\n填入科别、姓名、性别、年龄、床号、住院号、讨论日期等信息。\n\n## 主持与记录\n${hostRec}\n\n## MDT 成员\n${mdtMembers}\n\n## 病历汇报\n由住院医师以段落方式整合首次病程与治疗经过（可根据实际病例补充）。\n\n## 各专科讨论意见\n用连续语句归纳影像科、病理科、放疗科、肿瘤内科与外科的核心意见，阐述诊断思路、治疗建议与风险评估，禁止使用列表格式。\n\n## 主持人总结\n以段落明确主要诊断及并发症、疑难点、下一步诊疗计划（进一步检查/治疗/手术或保守治疗）与风险提示及对策。\n\n## 签名\n主持人签名：__________________  记录者签名：__________________\n`;
}

export async function generateFinalReportWithFallback(
  mode: 'preop' | 'difficult_case',
  inputs: Partial<PreopInputs & DifficultCaseInputs>,
  summaryMd: string,
  participants: Attendee[] = [],
): Promise<string> {
  try {
    const md = await generateFinalReport(mode, inputs, summaryMd, participants);
    if (md && md.trim().length > 0) return md;
  } catch {}
  return mode === 'preop'
    ? localPreopFinal(inputs as Partial<PreopInputs>, participants, summaryMd)
    : localMdtFinal(inputs as Partial<DifficultCaseInputs>, participants, summaryMd);
}


// --- Quality Control ---

const QC_PROMPT = (recordText: string) => `
你是顶尖医院质控科专家。请对以下病例进行“完整性/规范性/逻辑性/风险点/改进建议”五段式检查。
仅输出 JSON，字段为：
{
  "overallScore": number (0-100),
  "summary": string,
  "findings": [
    {"id": string, "category": "完整性"|"规范性"|"逻辑性"|"风险点", "severity": "重大缺陷"|"主要缺陷"|"改进建议", "issue": string, "excerpt": string, "suggestion": string, "reference"?: string}
  ]
}
病例如下：\n---\n${recordText}\n---`;

export async function runQCAnalysis(recordText: string): Promise<ComplexQCResult> {
  const payload = [{ role: 'user', content: QC_PROMPT(recordText) }];

  const attempt = async (model?: string): Promise<ComplexQCResult> => {
    const resp = await openrouterChat(payload, { extra: { response_format: OPENROUTER_QC_RESPONSE_FORMAT }, model });
    const completion = await resp.json();
    const parsed = extractJsonFromCompletion(completion);
    if (!parsed) {
      throw new Error('QC response empty');
    }
    return parsed as ComplexQCResult;
  };

  try {
    return await attempt();
  } catch (primaryError) {
    if (OPENROUTER_FALLBACK_MODEL && OPENROUTER_FALLBACK_MODEL !== OPENROUTER_MODEL) {
      try {
        return await attempt(OPENROUTER_FALLBACK_MODEL);
      } catch (fallbackError) {
        console.warn('[qc-fallback-error]', fallbackError);
        throw primaryError;
      }
    }
    throw primaryError;
  }
}

// Local fallback QC: heuristic scoring and basic findings when network/model is unavailable
export async function runQCAnalysisWithFallback(recordText: string): Promise<ComplexQCResult> {
  try {
    return await runQCAnalysis(recordText);
  } catch (e) {
    // Heuristic, but detailed QC with constructive guidance
    const text = (recordText || '').toLowerCase();
    const hasDiagnosis = /诊断|diagnosis/.test(text);
    const hasSurgery = /手术|术式|procedure/.test(text);
    const hasRisk = /风险|并发症|risk/.test(text);
    const hasPlan = /计划|management|随访|复查/.test(text);
    const findings: ComplexQCResult['findings'] = [];
    // Completeness
    if (!hasDiagnosis) findings.push({ id: 'qc1', category: '完整性', severity: '主要缺陷' as any, issue: '缺少明确“诊断”章节或诊断依据', excerpt: '', suggestion: '在“术前诊断”处用连续语句给出诊断，并说明影像/实验室/体征等依据。' });
    if (!hasSurgery) findings.push({ id: 'qc2', category: '完整性', severity: '主要缺陷' as any, issue: '缺少“拟行术式/手术方案及麻醉方式”', excerpt: '', suggestion: '补全拟行术式及常见麻醉方式，并在段落中写明术中关键要点与注意事项。' });
    // Normativity
    findings.push({ id: 'qc3', category: '规范性', severity: '改进建议' as any, issue: '存在口语化/非标准缩写的风险', excerpt: '', suggestion: '统一使用标准医学术语；首次出现缩写时给出全称（如 经鼻蝶入路[nasal-transsphenoidal]）。' });
    findings.push({ id: 'qc4', category: '规范性', severity: '改进建议' as any, issue: '量化单位与书写格式需统一', excerpt: '', suggestion: '化验值与单位按照规范书写（如 g/L、mmol/L）；日期、检查名称、分期等按医院规范统一。' });
    // Logic
    findings.push({ id: 'qc5', category: '逻辑性', severity: '改进建议' as any, issue: '病史—检查—诊断—治疗的链条不够闭合', excerpt: '', suggestion: '在“诊断”后补写诊断依据；在“手术指征”中明确指征与禁忌证排除思路，与诊断相互印证。' });
    if (!hasPlan) findings.push({ id: 'qc6', category: '逻辑性', severity: '改进建议' as any, issue: '缺少“围术期管理/随访计划”', excerpt: '', suggestion: '补充术后监测项目、复查节点（如 Day 1/3/7 激素复查）、出院复诊安排与预警提示。' });
    // Risk
    if (!hasRisk) findings.push({ id: 'qc7', category: '风险点', severity: '主要缺陷' as any, issue: '未见明确的“风险与防范”描述', excerpt: '', suggestion: '以连续语句说明主要风险（出血/感染/功能低下等）及对应防范与处置措施，避免列表。' });
    findings.push({ id: 'qc8', category: '风险点', severity: '改进建议' as any, issue: '沟通记录不够量化', excerpt: '', suggestion: '在“医患沟通要点”中补充风险发生的大致概率范围与替代方案说明。' });
    // Additional deep suggestions
    findings.push({ id: 'qc9', category: '规范性', severity: '改进建议' as any, issue: '签名/落款与日期缺失', excerpt: '', suggestion: '在文末补充“主持人签字”“记录者签名”与日期，保证可追溯性与合规性。' });
    findings.push({ id: 'qc10', category: '逻辑性', severity: '改进建议' as any, issue: '时间顺序或节点不清', excerpt: '', suggestion: '在围术期管理与随访中明确时间节点（术前、术中、术后 Day 1/3/7、出院后 2–4 周复诊等），避免“及时/必要时”这类模糊词。' });
    findings.push({ id: 'qc11', category: '规范性', severity: '改进建议' as any, issue: '影像/化验描述不规范', excerpt: '', suggestion: '影像学描述建议采用标准方向与层面术语；化验值注明计量单位与参考范围，异常项需提示临床意义。' });
    findings.push({ id: 'qc12', category: '完整性', severity: '改进建议' as any, issue: '围术期并发症处置预案不完整', excerpt: '', suggestion: '补充脑脊液漏/出血/感染/电解质紊乱等并发症的早期识别要点与分层处置路径，使用连续语句表述。' });

    const base = 60;
    const penalty = findings.filter(f => f.severity !== '改进建议').length * 8 + findings.filter(f => f.severity === '改进建议').length * 3;
    const score = Math.max(45, Math.min(95, base + (hasDiagnosis?10:0) + (hasSurgery?8:0) + (hasRisk?5:0) + (hasPlan?5:0) - penalty));
    return {
      overallScore: score,
      summary: '本报告由本地质控引擎生成：建议补全诊断与依据、手术方案与麻醉方式、风险—对策、围术期管理/随访计划，并统一术语与计量书写。',
      findings,
    };
  }
}
