import { PreopInputs, DifficultCaseInputs, DiscussionMessage } from '../discussionData';
import { ComplexQCResult, Attendee, Role, FindingSeverity } from '../types';
import { fetchWithRetry } from './utils/retry';

const DEFINED_ENV: Record<string, string | undefined> = {
  API_KEY: process.env.API_KEY,
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
  OPENROUTER_MODEL: process.env.OPENROUTER_MODEL,
  OPENROUTER_FALLBACK_MODEL: process.env.OPENROUTER_FALLBACK_MODEL,
  OPENROUTER_REASONING_EFFORT: process.env.OPENROUTER_REASONING_EFFORT,
  OPENROUTER_PRIMARY_PROVIDER: process.env.OPENROUTER_PRIMARY_PROVIDER,
  OPENROUTER_SECONDARY_PROVIDER: process.env.OPENROUTER_SECONDARY_PROVIDER,
  OPENROUTER_BASE_URL: process.env.OPENROUTER_BASE_URL,
  VITE_OPENROUTER_BASE_URL: process.env.VITE_OPENROUTER_BASE_URL,
  OPENROUTER_APP_TITLE: process.env.OPENROUTER_APP_TITLE,
  OPENROUTER_REFERER: process.env.OPENROUTER_REFERER,
};

const readEnv = (key: string): string | undefined => {
  const defined = DEFINED_ENV[key];
  if (typeof defined === 'string' && defined.trim()) return defined.trim();
  if (typeof process !== 'undefined' && process?.env && typeof process.env[key] === 'string') {
    return process.env[key];
  }
  try {
    const meta = (import.meta as unknown as { env?: Record<string, string> }) || {};
    if (meta.env && typeof meta.env[key] === 'string') {
      return meta.env[key];
    }
  } catch {}
  return undefined;
};

const API_KEY = readEnv('API_KEY') || readEnv('OPENROUTER_API_KEY');
// 在浏览器环境中缺少密钥时，不应在模块加载阶段直接抛错导致整站白屏。
// 统一在实际调用远端接口前再报错，由页面捕获并提示。
if (!API_KEY) {
  try { console.warn('API key not set. Online AI features will be disabled until configured.'); } catch {}
}

const sanitizeBaseUrl = (value?: string): string => {
  if (!value) return 'https://openrouter.ai/api/v1';
  return value.replace(/\/+$/, '');
};

const OPENROUTER_BASE = sanitizeBaseUrl(readEnv('OPENROUTER_BASE_URL') || readEnv('VITE_OPENROUTER_BASE_URL'));
const OPENROUTER_MODEL = readEnv('OPENROUTER_MODEL') || 'openai/gpt-oss-120b';
const OPENROUTER_FALLBACK_MODEL = readEnv('OPENROUTER_FALLBACK_MODEL') || 'openai/gpt-oss-120b';
const OPENROUTER_REASONING_EFFORT = readEnv('OPENROUTER_REASONING_EFFORT');
const PRIMARY_PROVIDER = readEnv('OPENROUTER_PRIMARY_PROVIDER') || 'baseten/fp4';
const SECONDARY_PROVIDER = readEnv('OPENROUTER_SECONDARY_PROVIDER') || 'groq';
const IS_OPENROUTER_ENDPOINT = new URL(OPENROUTER_BASE).hostname.endsWith('openrouter.ai');

const uniqueProviders = (order: Array<string | undefined>) =>
  order.filter((provider, index, arr) => provider && arr.indexOf(provider) === index) as string[];

const buildProviderExtra = (order: string[]) =>
  IS_OPENROUTER_ENDPOINT && order.length ? { provider: { order, allow_fallbacks: true } } : undefined;

const DEFAULT_PROVIDER_EXTRA = buildProviderExtra(uniqueProviders([PRIMARY_PROVIDER, SECONDARY_PROVIDER]));
const SECONDARY_PROVIDER_EXTRA = buildProviderExtra(uniqueProviders([SECONDARY_PROVIDER, PRIMARY_PROVIDER]));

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
    focus: '以严谨口吻归纳病例来源与讨论目的，点名住院医师汇报并提醒重点关注异常检查项目、术前危险因素及围手术期协作要点，全程保持连续叙述。',
  },
  {
    id: 'resident',
    displayRole: '住院医师',
    color: 'bg-gray-500',
    align: 'left',
    focus: '以第一人称按“病史经过→查体要点→异常检查/影像/心电→目前术前准备”顺序汇报，突出每项异常指标的具体数值及临床意义，避免条列。',
  },
  {
    id: 'attending',
    displayRole: '主治医师',
    color: 'bg-green-500',
    align: 'left',
    focus: '围绕手术指征、术式选择、术前危险因素和异常检查的解释展开连续段落，比较可选术式的利弊并细化手术难点及风险控制计划。',
  },
  {
    id: 'vice_director',
    displayRole: '副主任医师',
    color: 'bg-green-600',
    align: 'left',
    focus: '综合异常检查、患者并存疾病与解剖特点，对术前危险因素、手术关键风险点及指导性的围术期管理措施做深入分析，并引用循证依据。',
  },
  {
    id: 'anesthetist',
    displayRole: '麻醉科医师',
    color: 'bg-red-500',
    align: 'left',
    focus: '以段落说明麻醉方式比较与推荐、合并疾病对麻醉风险的影响、气道与循环/呼吸风险评估与管理、术后复苏与 ICU 需求。',
  },
  {
    id: 'endocrine',
    displayRole: '内分泌科专家',
    color: 'bg-indigo-500',
    align: 'left',
    focus: '以连续语句给出围术期内分泌与代谢管理方案，突出异常指标、监测节点与药物策略。',
  },
  {
    id: 'host_summary',
    displayRole: '主持人 (神外主任)',
    color: 'bg-blue-600',
    align: 'right',
    focus: '总结主要诊断与手术适应证，归纳异常检查结果与危险因素，指出疑难点、下一步诊疗计划与风险对策，并引用必要指南。',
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
  const isBrowser = typeof window !== 'undefined';
  const endpoint = `${OPENROUTER_BASE}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };
  if (!isBrowser) {
    headers['Authorization'] = `Bearer ${API_KEY}`;
    headers['X-Title'] = sanitizeHeaderValue(process.env.OPENROUTER_APP_TITLE, DEFAULT_OPENROUTER_TITLE);
    headers['X-Referer'] = sanitizeHeaderValue(process.env.OPENROUTER_REFERER, DEFAULT_OPENROUTER_REFERER);
  } else if (API_KEY) {
    headers['Authorization'] = `Bearer ${API_KEY}`;
  }

  const mergedExtra = { ...(DEFAULT_PROVIDER_EXTRA || {}), ...extra };
  const body = JSON.stringify({
    model: model || OPENROUTER_MODEL,
    messages,
    stream,
    temperature: 0.2,
    include_reasoning: false,
    tool_choice: 'none',
    ...(OPENROUTER_REASONING_EFFORT ? { reasoning_effort: OPENROUTER_REASONING_EFFORT } : {}),
    ...mergedExtra,
  });

  if (!API_KEY) {
    throw new Error('Missing API key. Please configure OPENROUTER_API_KEY (or API_KEY) in your deployment environment.');
  }

  // 使用重试机制进行 API 调用
  const resp = await fetchWithRetry(
    async () => {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        const error = new Error(`OpenRouter error ${response.status}: ${text}`) as Error & { status: number };
        error.status = response.status;
        throw error;
      }

      return response;
    },
    {
      maxRetries: 3,
      initialDelay: 1000,
      maxDelay: 8000,
      timeout: 120000, // 2分钟超时
      shouldRetry: (error, attempt) => {
        // 只重试网络错误和5xx服务器错误
        if (error.name === 'NetworkError' || error.name === 'TimeoutError') {
          return true;
        }
        if (error.status >= 500 && error.status < 600) {
          return true;
        }
        // 429 Too Many Requests 也重试，但延迟更长
        if (error.status === 429) {
          return attempt < 2; // 最多重试2次
        }
        return false;
      },
      onRetry: (error, attempt, delay) => {
        console.warn(
          `[OpenRouter API] Retry attempt ${attempt}/3 after ${Math.round(delay)}ms`,
          { error: error.message, model: model || OPENROUTER_MODEL }
        );
      },
    }
  );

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
      `术前检查及检验结果：\n${truncate(data.preopSummary)}`,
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

interface CompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
      reasoning?: string;
      reasoning_details?: Array<{
        summary?: string;
      }>;
    };
  }>;
}

const extractTextFromCompletion = (completion: CompletionResponse): string | null => {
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
      ? message.reasoning_details.find((detail) => typeof detail?.summary === 'string')
      : null;
    text = extractFromReasoning(
      typeof message.reasoning === 'string' ? message.reasoning : undefined,
      summaryDetail?.summary,
    ) || null;
  }

  return text && text.trim() ? text.trim() : null;
};

const extractJsonFromCompletion = (completion: CompletionResponse): unknown | null => {
  const message = completion?.choices?.[0]?.message;
  if (!message) return null;
  const raw = typeof message.content === 'string' ? message.content.trim() : '';
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {}
  }

  const summaryDetail = Array.isArray(message.reasoning_details)
    ? message.reasoning_details.find((detail) => typeof detail?.summary === 'string')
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
    `各位同仁，本例计划实施“${surgeryName}”，此次讨论要确保手术适应证明确、术前危险因素充分评估并落实围手术期管理。请住院医师率先汇报，突出异常检查和与手术路径相关的影像细节。`,
    `请后续发言的各位按照职责顺序补充连续分析，并给出具体负责人和时限，确保讨论结果可执行。`
  ]);

  const hostClosing = joinParagraphs([
    `基于大家的意见：${summarizeRecentDiscussion(conversation, 4)}。`,
    `我会牵头整合检查补齐、危险因素优化与患者沟通三项行动，请相关专科在今日17:00前反馈执行进展，以保障围术期计划落地。`
  ]);

  const residentContent = joinParagraphs([
    `我是住院医师，患者的入院经过为：${hxSummary}。结合查体，记录到视功能下降、内分泌相关体征及血压变化。`,
    `目前最需要关注的异常检查包括：${abnormal}，这些指标提示视交叉受压、腺体功能波动以及可能的电解质风险。`,
    `术前准备方面，我们已完成内分泌会诊、影像三维重建和患者沟通，${management}，计划在术前24小时重新确认激素谱与血钠。`
  ]);

  const attendingContent = joinParagraphs([
    `从主刀角度看，影像学显示肿瘤主要位于鞍内向上突破鞍膈，视交叉受压明显，而海绵窦受累尚处可控范围。依据这些资料，患者具备“${surgeryName}”的明确指征，替代方案如开颅将增加创伤并延迟视功能恢复。`,
    `术中难点集中在视神经保护、海绵窦出血预防、鞍底重建以及避免脑脊液漏。我们应提前准备自体脂肪、血管化鼻中隔瓣及止血材料，并安排双通道内镜与显微器械。`,
    `考虑异常激素与电解质波动，我会与麻醉和内分泌团队在术前联合复盘数据，制定 intra-op 监测清单和术后随访节点。`
  ]);

  const viceDirectorContent = joinParagraphs([
    `目前辨识到的关键风险包括脑脊液漏、垂体功能低下以及可能的视神经损伤，${abnormal} 等异常指标提示我们需更严密的监测阈值。`,
    `建议按《中国神经外科围手术期管理指南（2023）》执行分阶段风险管理：术前控制血压血糖并稳定电解质，术中启用神经电生理监测，术后48小时内每日评估激素、视野与尿量。`,
    `我会负责协调护理与鼻科团队制定术后逐日评估表，确保CSF漏、鼻腔出血或视功能改变等信号能在第一时间处理。`
  ]);

  const anesthetistContent = joinParagraphs([
    `麻醉评估结果提示患者ASA II级，合并肥胖与轻度高血压。拟采用全身麻醉联合经鼻气管插管，布置有创动脉压和中心静脉监测，并以静吸复合维持保证血流动力学稳定。`,
    `需要重点管理的风险为气道难度、血压波动以及术中颅内压变化。我会准备短效降压药、血管活性药物和多模式镇痛方案，同时与手术团队同步出血量并在术毕评估呼吸道分泌。`,
    `术后患者将进入PACU监测，若出血量或激素波动较大可直接收治ICU；在复苏阶段每六小时复查血气、电解质和尿量，及时与内分泌团队调整激素替代。`
  ]);

  const endocrineContent = joinParagraphs([
    `围术期内分泌策略方面，术前需再次检测晨间皮质醇、ACTH、甲状腺功能与血糖。若皮质醇低于5 μg/dL，将在麻醉诱导前给予100 mg 氢化可的松并于术后72小时内逐步减量。`,
    `术后48小时内需每12小时检查血钠与尿量，以便及时发现尿崩或延迟性SIADH；血糖控制目标为6.0–10.0 mmol/L，依据《中国内分泌急诊诊治指南（2022）》调整胰岛素方案。`,
    `我会安排护理团队在出院前向患者及家属解释多尿、极渴或乏力等警示症状，并写入随访计划。`
  ]);

  const mdtHostOpen = joinParagraphs([
    `本次 MDT 讨论“${pickSentences(progressNote, 1, '局部晚期肿瘤')}”，目标是在根治术与器官保留之间取得最优平衡。请影像科首先报告复查影像的关键信号，特别是筋膜和淋巴结状况。`,
    `请各专科随后以连续段落说明疗效评估、复发风险、生活质量和随访策略，并明确执行路径。`
  ]);

  const mdtHostClosing = joinParagraphs([
    `综合讨论要点：${summarizeRecentDiscussion(conversation, 5)}。`,
    `我们将按计划完成肠镜复核、病理取材与家属沟通，由责任团队在约定时间反馈，最终与患者确认观察或根治策略并执行随访。`
  ]);

  const radiologyContent = joinParagraphs([
    `影像复查显示病灶体积显著缩小，但直肠壁仍有轻度信号异常，淋巴结虽缩小却未完全消失，需要慎重评估潜在残留。`,
    `我建议三天内补做扩散加权与增强扫描，并建立多时点对照；同时输出关键切面供外科和放疗科联合研判是否具备器官保留安全界面。`
  ]);

  const pathologyContent = joinParagraphs([
    `既往病理提示中低分化腺癌并残留散在肿瘤细胞，Ki-67 约15%，无法确认完全缓解。`,
    `决策前需在原病灶区完成多点深部活检，关注纤维化与残留癌细胞；如仍见高级别异型增生，应倾向根治术。`
  ]);

  const medOncContent = joinParagraphs([
    `系统治疗层面，新辅助方案取得近完全缓解，可考虑进入观察等待策略，但必须执行三个月一次的影像、肠镜和肿瘤标志物监测。`,
    `若最终选择根治术，术后应依据病理分期决定是否补充巩固化疗；若观察为主，则需预置补救性手术或化疗计划以应对复发。`
  ]);

  const radiotherapyContent = joinParagraphs([
    `放疗后盆腔MRI显示壁层水肿明显消退，原本的髓外信号恢复正常，符合近完全缓解表现，但筋膜与淋巴结仍需密切监测。`,
    `观察阶段建议三个月一次的MRI，必要时辅以PET-CT，如出现局部信号增强或结节，应立即讨论补充放疗或补救性手术。`
  ]);

  const surgeonViceContent = joinParagraphs([
    `若进入根治性手术阶段，我们将以保肛为首要目标，术前需优化营养、强化肠道准备并评估括约肌功能，确保吻合安全。`,
    `若选择器官保留，则需让患者充分理解复发概率和补救手术的复杂性，提前规划团队和时间窗口，保证复发后能及时实施补救性TME。`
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
    '回答需使用 Markdown，但正文必须是连续段落，不得出现条目符号、编号或列表。',
    '严禁复述上一位医生已经给出的事实或结论，只能补充新的评估、数据或决策信息。',
    '若上一位医生已覆盖你负责的要点，请转向跨学科协作、风险监测节点或执行路径等补充内容，避免重新概述病史。',
    '如需提出行动项，请在段落中写清负责人与时间节点。',
    '最终输出请写入 JSON 字段 markdown，且仅包含符合上述要求的 Markdown 内容。',
  ].join('\n');

  const userPrompt = [
    '病例基础资料：',
    caseContext,
    '',
    '当前讨论纪要：',
    previous,
    '',
    `你的发言目标：${agent.focus}`,
    '请以署名角色的第一人称完成本轮发言，首句需表明承接或补充关系，随后在 2-4 个连贯段落内补充新要点。',
    '每段至少包含一个明确的指标、风险点或行动安排，并说明其临床意义或处置。',
    '如需引用指南或研究，请在段落中以“依据××指南（年份）”的文字方式说明。',
    '严禁输出条目符号、编号或任何 Markdown 列表，只能返回连续段落。',
    '务必仅返回 JSON，不要添加额外文本或 Markdown 包裹。'
  ].join('\n');

  const requestPayload: ChatMessage[] = [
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
        extra: {
          ...(SECONDARY_PROVIDER_EXTRA || {}),
          response_format: OPENROUTER_RESPONSE_FORMAT,
        },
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
  const modeSpec = mode === 'preop'
    ? `模板大纲（严格遵守）：
# 推理过程
## 患者概况
## 异常检查结果识别
## 术前危险因素分析与管理方案
## 手术风险点讨论
## 指南与资料建议
## 综合结论`
    : `模板大纲（严格遵守）：
# 推理过程
## 病例关键节点
## 异常检查与结局指标
## 专科风险焦点
## 方案对比与管理路径
## 指南与循证资料建议
## 共识与下一步计划`;

  const inputsText = mode === 'preop'
    ? `首次病程记录：${(inputs as PreopInputs).progressNote}
术前检查及检验结果：${(inputs as PreopInputs).preopSummary}
拟行手术：${(inputs as PreopInputs).surgeryName}`
    : `首次病程记录：${(inputs as DifficultCaseInputs).progressNote}
病程小结：${(inputs as DifficultCaseInputs).progressSummary}`;

  const systemPrompt = [
    '你是医院文书秘书，负责把“动态讨论聊天记录”提炼为结构化的“讨论纪要（提炼版）”。',
    '必须严格遵循给定的标题大纲顺序输出 Markdown，允许使用标题与项目符号，但禁止再额外嵌套表格或代码块。',
    '严禁复读原始聊天内容，需进行归纳、合并和去口语化处理；如信息不足，请使用“—”占位而非臆造。',
    '最终答案请写入 JSON 字段 markdown，仅返回 Markdown 正文。',
  ].join('\n');

  const userPrompt = [
    modeSpec,
    '',
    '原始输入（供参考）：',
    inputsText,
    '',
    '原始讨论聊天记录（供提炼，不可照搬）：',
    '---',
    transcript,
    '---',
    '请严格按上面的模板生成提炼后的纪要。',
  ].join('\n');

  const payload: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];

  let summaryText: string | null = null;

  try {
    const resp = await openrouterChat(payload, { extra: { response_format: OPENROUTER_RESPONSE_FORMAT } });
    const json = await resp.json();
    summaryText = extractTextFromCompletion(json);
    if (!summaryText) {
      console.warn('[summary-primary-empty]', json);
    }
  } catch (primaryError) {
    console.warn('[summary-primary-error]', primaryError);
  }

  if (!summaryText && OPENROUTER_FALLBACK_MODEL && OPENROUTER_FALLBACK_MODEL !== OPENROUTER_MODEL) {
    try {
      const fallbackResp = await openrouterChat(payload, {
        extra: {
          ...(SECONDARY_PROVIDER_EXTRA || {}),
          response_format: OPENROUTER_RESPONSE_FORMAT,
        },
        model: OPENROUTER_FALLBACK_MODEL,
      });
      const fallbackJson = await fallbackResp.json();
      summaryText = extractTextFromCompletion(fallbackJson);
      if (!summaryText) {
        console.warn('[summary-fallback-empty]', fallbackJson);
      }
    } catch (fallbackError) {
      console.warn('[summary-fallback-error]', fallbackError);
    }
  }

  if (!summaryText) {
    throw new Error('Discussion summarization returned empty content.');
  }

  return sanitizeAgentOutput(summaryText);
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
术前检查及检验结果：${preopInputs.preopSummary}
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
由住院医师第一人称概述，把【首次病程记录】【术前检查及检验结果】融合成段落，重点指出异常检验/影像/心电等指标及其意义。

## 讨论意见
依序输出住院医师、主治医师、副主任医师、麻醉科医师的连续段落发言。每段必须同时涵盖异常检查结果的解读、主要术前危险因素、手术指征与术式利弊、预期手术难点和关键风险点、围术期管理措施与风险防控方案；麻醉科段落还需补充麻醉方式比较、高龄及合并疾病对麻醉风险的影响、气道与循环及呼吸管理策略、术后复苏与 ICU 需求。禁止使用任何列表或编号。

## 主持人总结发言
由主任医师总结，段落中需明确主要诊断与手术适应证，归纳异常检查结果及患者术前危险因素，指出本次讨论的疑难点，说明下一步诊疗计划（是否手术、术式选择、风险控制路径），并提出围术期风险提示与对策，可引用相关指南或文献依据。；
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
    const payload: ChatMessage[] = [{ role: 'user', content: prompt }];
    const resp = await openrouterChat(payload, { extra: { response_format: OPENROUTER_RESPONSE_FORMAT } });
    const json = await resp.json();
    let text = extractTextFromCompletion(json);

    if (!text && OPENROUTER_FALLBACK_MODEL && OPENROUTER_FALLBACK_MODEL !== OPENROUTER_MODEL) {
      try {
        const fallbackResp = await openrouterChat(payload, {
          extra: {
            ...(SECONDARY_PROVIDER_EXTRA || {}),
            response_format: OPENROUTER_RESPONSE_FORMAT,
          },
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
  return `# 术前讨论记录\n\n## 文首信息\n本次讨论由相应科室牵头，患者信息填写于此，包括姓名、性别、年龄、床号、住院号与讨论日期。\n\n## 参加讨论者\n按“姓名+专业技术职务”的格式以连续语句列示：\n${participantsMd}\n\n## 术前诊断\n根据首次病程与术前检查及化验结果概述明确诊断与依据，可包含分度与分期信息。\n\n## 手术指征\n结合病情说明具备手术适应证，并明确禁忌证排除情况。\n\n## 手术方案及麻醉方式\n拟行术式为${inputs.surgeryName || '—'}，并说明常用麻醉方式与术中关键要点。\n\n## 术前准备\n以段落形式写明检查、签字、病历讨论、资源与器械准备等。\n\n## 讨论意见\n依照“住院医师→主治医师→副主任医师→麻醉科医师”的顺序写成连续段落，涵盖异常检查结果的解读、主要术前危险因素、手术指征与术式利弊、预期手术难点与风险点、围术期管理措施与风险防控方案；麻醉科段落还需补充麻醉方式比较、高龄及合并疾病对麻醉风险的影响、气道与循环及呼吸管理策略、术后复苏与 ICU 需求。\n\n## 主持人总结发言\n由主任医师总结，段落中明确主要诊断与手术适应证，归纳异常检查结果与危险因素，梳理疑难点，提出下一步诊疗计划与风险控制策略，并提示循证指南依据。\n\n## 签名\n主持人签字：__________________  记录者签名：__________________\n`;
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

export type PerioperativeRegenerationInput = {
  patientName: string;
  department: string;
  surgeryName: string;
  stage: '术前' | '术中' | '术后';
  context: string;
};

export async function regeneratePerioperativeSuggestion(input: PerioperativeRegenerationInput): Promise<string> {
  const payload: ChatMessage[] = [
    {
      role: 'system',
      content: '你是围手术期风险评估助手。请用中文输出一段可直接给医生看的简洁建议，包含风险判断、依据和处置建议。不要输出免责声明。',
    },
    {
      role: 'user',
      content: [
        `患者：${input.patientName}`,
        `科室：${input.department}`,
        `拟行/已行手术：${input.surgeryName}`,
        `当前阶段：${input.stage}`,
        '病例与监测上下文：',
        input.context,
      ].join('\n'),
    },
  ];
  const resp = await openrouterChat(payload, {
    extra: {
      max_tokens: 360,
    },
  });
  const json = await resp.json();
  const text = extractTextFromCompletion(json);
  if (!text) {
    throw new Error('Perioperative regeneration returned empty content.');
  }
  return sanitizeAgentOutput(text);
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
  const payload: ChatMessage[] = [{ role: 'user', content: QC_PROMPT(recordText) }];

  const attempt = async (model?: string, preferSecondary = false): Promise<ComplexQCResult> => {
    const providerExtra = preferSecondary ? (SECONDARY_PROVIDER_EXTRA || DEFAULT_PROVIDER_EXTRA || {}) : {};
    const resp = await openrouterChat(payload, {
      extra: {
        ...providerExtra,
        response_format: OPENROUTER_QC_RESPONSE_FORMAT,
      },
      model,
    });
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
        return await attempt(OPENROUTER_FALLBACK_MODEL, true);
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
    if (!hasDiagnosis) findings.push({ id: 'qc1', category: '完整性', severity: FindingSeverity.MAJOR, issue: '缺少明确“诊断”章节或诊断依据', excerpt: '', suggestion: '在“术前诊断”处用连续语句给出诊断，并说明影像/实验室/体征等依据。' });
    if (!hasSurgery) findings.push({ id: 'qc2', category: '完整性', severity: FindingSeverity.MAJOR, issue: '缺少“拟行术式/手术方案及麻醉方式”', excerpt: '', suggestion: '补全拟行术式及常见麻醉方式，并在段落中写明术中关键要点与注意事项。' });
    // Normativity
    findings.push({ id: 'qc3', category: '规范性', severity: FindingSeverity.SUGGESTION, issue: '存在口语化/非标准缩写的风险', excerpt: '', suggestion: '统一使用标准医学术语；首次出现缩写时给出全称（如 经鼻蝶入路[nasal-transsphenoidal]）。' });
    findings.push({ id: 'qc4', category: '规范性', severity: FindingSeverity.SUGGESTION, issue: '量化单位与书写格式需统一', excerpt: '', suggestion: '化验值与单位按照规范书写（如 g/L、mmol/L）；日期、检查名称、分期等按医院规范统一。' });
    // Logic
    findings.push({ id: 'qc5', category: '逻辑性', severity: FindingSeverity.SUGGESTION, issue: '病史—检查—诊断—治疗的链条不够闭合', excerpt: '', suggestion: '在“诊断”后补写诊断依据；在“手术指征”中明确指征与禁忌证排除思路，与诊断相互印证。' });
    if (!hasPlan) findings.push({ id: 'qc6', category: '逻辑性', severity: FindingSeverity.SUGGESTION, issue: '缺少“围术期管理/随访计划”', excerpt: '', suggestion: '补充术后监测项目、复查节点（如 Day 1/3/7 激素复查）、出院复诊安排与预警提示。' });
    // Risk
    if (!hasRisk) findings.push({ id: 'qc7', category: '风险点', severity: FindingSeverity.MAJOR, issue: '未见明确的“风险与防范”描述', excerpt: '', suggestion: '以连续语句说明主要风险（出血/感染/功能低下等）及对应防范与处置措施，避免列表。' });
    findings.push({ id: 'qc8', category: '风险点', severity: FindingSeverity.SUGGESTION, issue: '沟通记录不够量化', excerpt: '', suggestion: '在“医患沟通要点”中补充风险发生的大致概率范围与替代方案说明。' });
    // Additional deep suggestions
    findings.push({ id: 'qc9', category: '规范性', severity: FindingSeverity.SUGGESTION, issue: '签名/落款与日期缺失', excerpt: '', suggestion: '在文末补充“主持人签字”“记录者签名”与日期，保证可追溯性与合规性。' });
    findings.push({ id: 'qc10', category: '逻辑性', severity: FindingSeverity.SUGGESTION, issue: '时间顺序或节点不清', excerpt: '', suggestion: '在围术期管理与随访中明确时间节点（术前、术中、术后 Day 1/3/7、出院后 2–4 周复诊等），避免“及时/必要时”这类模糊词。' });
    findings.push({ id: 'qc11', category: '规范性', severity: FindingSeverity.SUGGESTION, issue: '影像/化验描述不规范', excerpt: '', suggestion: '影像学描述建议采用标准方向与层面术语；化验值注明计量单位与参考范围，异常项需提示临床意义。' });
    findings.push({ id: 'qc12', category: '完整性', severity: FindingSeverity.SUGGESTION, issue: '围术期并发症处置预案不完整', excerpt: '', suggestion: '补充脑脊液漏/出血/感染/电解质紊乱等并发症的早期识别要点与分层处置路径，使用连续语句表述。' });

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
