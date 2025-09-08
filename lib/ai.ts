import { PreopInputs, DifficultCaseInputs, DiscussionMessage } from '../discussionData';
import { ComplexQCResult, Attendee, Role } from '../types';

const API_KEY = process.env.API_KEY || process.env.OPENROUTER_API_KEY;
// 在浏览器环境中缺少密钥时，不应在模块加载阶段直接抛错导致整站白屏。
// 统一在实际调用远端接口前再报错，由页面捕获并提示。
if (!API_KEY) {
  try { console.warn('API key not set. Online AI features will be disabled until configured.'); } catch {}
}

const OPENROUTER_MODEL = (process.env as any).OPENROUTER_MODEL || 'x-ai/grok-code-fast-1';
const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

async function openrouterChat(messages: ChatMessage[], stream = false): Promise<Response> {
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
    'X-Title': '术前多学科讨论系统',
  };
  // Browsers自动设置 Referer，但 OpenRouter 推荐自定义头；可能被CORS忽略，忽略即可
  try { headers['HTTP-Referer'] = window.location.origin; } catch {}

  const body = JSON.stringify({
    model: OPENROUTER_MODEL,
    messages,
    stream,
    temperature: 0.2,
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

// --- Discussion Generation ---

function getDiscussionPrompt(mode: 'preop' | 'difficult_case', inputs: Partial<PreopInputs & DifficultCaseInputs>): string {
  if (mode === 'preop') {
    const preopInputs = inputs as PreopInputs;
    return `
      角色设定:
      你是一个由多名医生组成的医疗AI，负责模拟一场符合中国医疗情景的、有深度的术前讨论会。团队成员包括神经外科主任（主持人）、神经外科副主任医师、神经外科主治医师、住院医师、内分泌科专家、麻醉科医师。

      任务:
      请根据以下信息，生成一份仿真的、专业的、有深度的术前讨论。讨论不应是简单的汇报，而应体现不同级别医生间的互动、提问、甚至对方案的合理质疑与完善。

      输入信息:
      1.  **首次病程记录:** ${preopInputs.progressNote}
      2.  **术前小结:** ${preopInputs.preopSummary}
      3.  **拟行手术名称:** ${preopInputs.surgeryName}

      输出要求:
      1.  你的输出必须是流式的、newline-delimited JSON (NDJSON)。每个JSON对象代表一条发言，输出后必须跟一个换行符。
      2.  绝对禁止将所有内容包裹在一个JSON数组 ([...]) 或Markdown代码块中。
      3.  每个JSON对象必须包含 "role", "content", "color", "align" 字段。
      4.  讨论过程应体现真实性：由主持人发起，低级别医生汇报病历，高级别医生和跨科室专家针对关键难点（如脑脊液漏风险、围术期激素管理）进行提问和深入剖析，最后由主持人进行全面总结。
      5.  讨论内容必须完全基于所提供的输入信息，并进行专业的延伸。

      **输出格式示例 (严格遵守):**
      {"role": "主持人 (神外主任)","content": "内容...","color": "bg-blue-600","align": "right"}
      {"role": "住院医师","content": "内容...","color": "bg-gray-500","align": "left"}
      {"role": "主治医师","content": "内容...","color": "bg-green-500","align": "left"}
    `;
  } else {
    const difficultInputs = inputs as DifficultCaseInputs;
    return `
      角色设定:
      你是一个由多名专家组成的医疗AI，负责模拟一场符合中国医疗情景的、关于复杂病例的多学科讨论（MDT）。团队成员包括胃肠外科主任（主持人）、影像科主任、放疗科主任、病理科主任、肿瘤内科主任、胃肠外科副主任。

      任务:
      请根据以下信息，生成一场高仿真的MDT。核心要求是模拟出不同专科因专业立场不同而产生的观点碰撞（如手术根治性 vs. 器官保留生活质量），并最终通过讨论达成对患者最有利的、可能是妥协性的共识。

      输入信息:
      1.  **首次病程记录:** ${difficultInputs.progressNote}
      2.  **病程小结:** ${difficultInputs.progressSummary}

      输出要求:
      1.  你的输出必须是流式的、newline-delimited JSON (NDJSON)。每个JSON对象代表一条发言，输出后必须跟一个换行符。
      2.  绝对禁止将所有内容包裹在一个JSON数组 ([...]) 或Markdown代码块中。
      3.  每个JSON对象必须包含 "role", "content", "color", "align" 字段。
      4.  讨论过程需体现MDT的精髓：例如，外科医生可能强调手术的根治性，而内科医生会从生活质量角度提出“观察等待”策略，病理科和影像科则提供关键的决策依据。
      5.  讨论内容必须紧密围绕输入信息，引用关键概念（如 cCR, pCR, W&W），体现高水平的临床决策过程。
      
      **输出格式示例 (严格遵守):**
      {"role": "主持人 (胃肠外科主任)","content": "内容...","color": "bg-blue-600","align": "right"}
      {"role": "影像科主任","content": "内容...","color": "bg-cyan-500","align": "left"}
      {"role": "病理科主任","content": "内容...","color": "bg-pink-500","align": "left"}
    `;
  }
}

export async function* generateDiscussionStream(mode: 'preop' | 'difficult_case', inputs: Partial<PreopInputs & DifficultCaseInputs>): AsyncGenerator<DiscussionMessage, void, unknown> {
  const prompt = getDiscussionPrompt(mode, inputs);
  const resp = await openrouterChat([{ role: 'user', content: prompt }], true);

  const reader = resp.body!.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = '';
  let textBuffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    sseBuffer += decoder.decode(value, { stream: true });

    // Split Server-Sent Events on double newlines
    const events = sseBuffer.split('\n\n');
    sseBuffer = events.pop() || '';
    for (const ev of events) {
      const line = ev.split('\n').find(l => l.startsWith('data:'));
      if (!line) continue;
      const dataStr = line.replace(/^data:\s*/, '').trim();
      if (dataStr === '[DONE]') continue;
      try {
        const data = JSON.parse(dataStr);
        const delta = data.choices?.[0]?.delta?.content || '';
        if (delta) {
          textBuffer += delta;
          // Try to parse complete NDJSON lines from accumulated text
          const lines = textBuffer.split('\n');
          textBuffer = lines.pop() || '';
          for (const ln of lines) {
            const t = ln.trim().replace(/^```json/, '').replace(/```$/, '').trim();
            if (t.startsWith('{') && t.endsWith('}')) {
              try { yield JSON.parse(t); } catch {}
            }
          }
        }
      } catch {}
    }
  }

  // Flush any remaining NDJSON buffered
  const last = textBuffer.trim();
  if (last) {
    const maybe = last.split('\n').map(s => s.trim()).filter(Boolean);
    for (const t of maybe) {
      if (t.startsWith('{') && t.endsWith('}')) {
        try { yield JSON.parse(t); } catch {}
      }
    }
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
# 讨论纪要（提炼版）
## 病例摘要
## 关键信息与检查要点
## 手术方案与麻醉要点
## 主要风险与防范
## 护理与资源准备
## 医患沟通要点
## 初步结论
`
    : `
模板大纲（严格遵守）：
# MDT讨论纪要（提炼版）
## 病例摘要（含治疗经过）
## 影像/病理/放疗/内科/外科 核心意见（逐项提炼）
## 方案对比与取舍（根治性 vs 器官保留等）
## 共识与下一步计划
`;

  const inputsText = mode === 'preop'
    ? `首次病程记录：${(inputs as PreopInputs).progressNote}\n术前小结：${(inputs as PreopInputs).preopSummary}\n拟行手术：${(inputs as PreopInputs).surgeryName}`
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
请根据以下信息生成《术前讨论记录》，内容必须符合临床病案书写规范，条理清晰，包含必要的诊断、手术指征、风险评估、对策和总结。全文使用段落，禁止任何项目符号。

输入信息：
首次病程记录：${preopInputs.progressNote}
术前小结/病程小结：${preopInputs.preopSummary}
拟行手术名称：${preopInputs.surgeryName}

（供参考的讨论要点）
${discussionMd}

# 术前讨论记录

## 文首信息
请以连续语句概述科别、姓名、性别、年龄、床号、住院号、讨论时间与讨论地点。

## 参加讨论者
请按“姓名+专业技术职务”的格式，以连续语句列示：
${participantsMd}

## 主持人及记录人
以连续语句自动生成常见职务组合（如主任医师、住院医师）。

## 术前诊断
用1–2个段落阐述明确诊断与依据（影像/实验室/体征等），可包含分度/分期。

## 手术指征
说明是否具备手术适应证，并明确禁忌症排除情况，以连贯语句写出。

## 手术方案及麻醉方式
围绕“${preopInputs.surgeryName}”展开，补充常见麻醉方式与术中关键要点，用完整段落说明。

## 术前准备
以段落形式写明检查、签字、病历讨论等常规准备及必要的资源与器械准备。

## 讨论意见
发言顺序必须严格遵循：住院医师 → 主治医师 → 副主任医师 → 麻醉科医师 → 主任医师。每位医师必须单独成段，段首以加粗“姓名+职称发言：”署名（如：“**李晨 住院医师发言：**……”），并且相邻两位医师的段落之间必须空一行以便区分。需要使用参与人员名单中的真实“姓名+职称”；若某一职称在名单中缺失，可自动生成常见中文姓名。手术科室医师的段落应分别明确：手术指征是否明确；手术方式选择及利弊（可比较 ERCP 与开腹/腹腔镜等）；手术技术难点和风险；围手术期管理重点，展开到检查指标、影像依据、操作要点与监测/用药方案等细节。麻醉科医师的段落应明确：麻醉方式比较与推荐；高龄及合并疾病对麻醉风险的影响；气道与循环管理难点；术后复苏与 ICU 需求，并细化到监测参数、常用药物与处置预案。所有内容用连续语句展开，禁止任何列表或符号。

## 主持人总结发言
由主任医师发言，以段落方式明确：主要诊断与手术指征；疑难点归纳；下一步诊疗计划（明确手术方式、风险控制、术后管理）；围术期风险提示与对策。

## 签名
主持人签字：__________________  记录者签名：__________________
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
    const resp = await openrouterChat([{ role: 'user', content: prompt }], false);
    const json = await resp.json();
    const text = json.choices?.[0]?.message?.content || '';
    return String(text || '').trim();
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
  return `# 术前讨论记录\n\n## 文首信息\n本次讨论由相应科室牵头，患者信息填写于此，包括姓名、性别、年龄、床号、住院号与讨论日期。\n\n## 参加讨论者\n按“姓名+专业技术职务”的格式以连续语句列示：\n${participantsMd}\n\n## 术前诊断\n根据首次病程与术前小结概述明确诊断与依据，可包含分度与分期信息。\n\n## 手术指征\n结合病情说明具备手术适应证，并明确禁忌证排除情况。\n\n## 手术方案及麻醉方式\n拟行术式为${inputs.surgeryName || '—'}，并说明常用麻醉方式与术中关键要点。\n\n## 术前准备\n以段落形式写明检查、签字、病历讨论、资源与器械准备等。\n\n## 讨论意见\n用连续语句详细展开：首先由主治医师总结病历要点；随后说明患者全身情况与重要脏器功能评价；再就术中与术后可能意外及其防范措施逐项说明；补充护理团队的管理要点与资源协调；最后记录与患者及家属沟通内容与知情同意情况。\n\n## 主持人总结发言\n以段落方式明确：临床诊断、拟行术式、手术指征及禁忌症、主要风险与应对措施，并给出围术期与随访计划。\n\n## 签名\n主持人签字：__________________  记录者签名：__________________\n`;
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
  const resp = await openrouterChat([{ role: 'user', content: QC_PROMPT(recordText) }], false);
  const json = await resp.json();
  let text: string = json.choices?.[0]?.message?.content || '';
  text = String(text || '').trim();
  // 尝试提取 JSON
  const match = text.match(/\{[\s\S]*\}$/);
  const payload = match ? match[0] : text;
  return JSON.parse(payload) as ComplexQCResult;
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
