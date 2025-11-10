# Agents 架构更新说明

## 临床反馈摘要
- 临床试用阶段共沉淀 11 条关键反馈，覆盖界面交互、模型推理、语言风格、自由问答以及系统输入功能。
- 反馈按五大模块归纳：界面与交互逻辑、模型推理机制、内容结构与语言风格、自由问答与条理控制、系统与输入功能。
- 改进目标：提升可读性与连续滚动体验，强化推理边界与可解释性，保证标准质控格式，并让医生在多轮交互中高效留痕。

## 总体链路（更新后）
1. **病历提取**（原始病历记录，系统提取）：`GeneratorPage` 收集「首次病程」「既往史」「拟行术式」及参与人员，所有输入按来源写入 React state，供推理与文书生成共享。
2. **检查检验结果**（检查检验结果，系统提取）：新增独立面板集中呈现关键影像、实验室及特殊评估结果，AI 推理调用前先执行字段校验。
3. **AI 推理层**（AI 推理过程，模型生成）：`generateDiscussionStream` 负责多代理会话，`summarizeDiscussion`/`localSummarize` 使用模板化逻辑链输出，必要时调用主病种识别器限制边界。
4. **医师讨论**（人工修订讨论，医生输入）：讨论区支持医生实时编辑、追问与补充；所有人工修订与 AI 输出并排展示以保留留痕。
5. **术前检查与评估**（最终小结，归档版本）：原“术前小结”统一更名为“术前检查与评估”或“检查检验结果”，由 `generateFinalReportWithFallback` 输出院内标准模板，`runQCAnalysisWithFallback` 做结构化质控。
> 顺序固定为：病历提取 → 检查结果 → AI 推理 → 医师讨论 → 术前检查与评估。每个模块标题处需标注来源标签，以便导出与质控追溯。

## 界面与交互逻辑（意见 1、2、3、11）
- **顺序与命名**：前端 section 依照新链路重排，`RecordTemplatePreview` 默认位于页面底部，与“一键生成术前讨论”按钮并列，防止覆盖推理区。
- **纵向连续滚动**：讨论流、推理摘要、文书预览共享同一滚动容器；右侧滚动条动态扩展，新生成内容触发 `scrollIntoView({behavior:'smooth'})`。顶部与底部分别放置“返回顶部”“查看最新”按钮。
- **折叠与状态提示**：每段输出提供折叠/展开开关（默认展开）；模型输出超过一定字数时，显示“正在生成中”提示条以及骨架屏，避免误判为卡顿。
- **一键生成逻辑**：按钮移动到文档底部，仅在用户确认后追加结果，不覆盖现有推理。生成期间顶部显示状态条，并自动滚动到新输出区域。
- **来源标签与导出**：标题右侧显示“原始病历记录 / AI 推理过程 / 人工修订讨论 / 最终小结”标签。导出 Word/PDF 时保留这些标记，并支持折叠状态同步。

## 模型推理机制优化（意见 4、5、8、9）
- **主题聚焦与边界控制**：在 `summarizeDiscussion` 之前运行主病种识别器（ICD/DRG + 关键字规则），仅在检测到相关异常时才启用跨系统推理模块；非外科局麻病例默认关闭麻醉与 OSAS 模块，避免心衰病例扩展到肿瘤等无关内容。
- **模板化输出顺序**：推理结果严格按照 ① 初步诊断及依据 ② 鉴别诊断与理由 ③ 需完善的检查与检验 ④ 术前风险提示 ⑤ 干预与优化建议 输出，`ReasoningComposer` 返回数组结构并附带优先级，前端按编号展示。
- **推理分层机制**：输出拆分为“核心要点（主层）”与“详细说明/高危提示（附加层）”，UI 增加“简版/详版”切换以适配讨论与科研两种使用场景。
- **检查与建议模块化**：为心衰、肺栓塞等高频病种配置模板，内含触发规则与建议优先级（高/中/低），例如心衰自动提示 BNP、心脏超声，肺栓塞提示 D-二聚体、肺动脉 CTA。模板配置集中在 `data.ts` 以便维护。

## 内容结构与语言风格（意见 6、8、9）
- **去第一人称化**：所有提示词与本地模版禁止“我/我们”类表达，统一使用“应”“建议”“可行措施”等客观措辞，保证医学文书客观性。
- **结构化编号**：推理、建议、风险提示全部以编号要点呈现，每条不超过两行，可在组件中使用 `OrderedList` + 换行限制。
- **借鉴 DeepSeek 格式**：保持详尽度但强调逻辑条理，示例：
```text
房颤术前评估：
1. 手术类型：射频消融术（局麻）。
2. 主要风险：房室传导阻滞、心包填塞。
3. 药物管理：停用华法林 ≥3 天，启用低分子肝素。
4. 检查完善：复查左房血栓。
5. 禁忌评估：急性心衰或感染未控制者建议延期手术。
```
- **模板与风格联动**：推理部分使用逻辑链或编号要点，最终“一键生成”文书仍按医院标准模板输出，便于直接归档。

## 自由问答与条理控制（意见 7、8）
- **多轮上下文**：`FreeQAPage` 升级为多轮会话，保留当前病例上下文与最近若干轮 QA，使模型可持续追问与澄清。
- **对话布局**：采用左问右答气泡式布局，区分医生与模型输出，允许医生随时修改或撤回上一条输入。
- **问答模板**：提供“术前风险评估”“诊断验证”“病例质控”等快捷模板，插入后可直接触发对应提示词。
- **条理化/详细模式**：自由问答结果可切换“条理化模式”（编号精简）与“详细推理模式”（展开循证依据、并发症预测），满足教学与科研场景。

## 系统与输入功能（意见 9、10）
- **医师科室输入灵活化**：科室字段支持手动输入与模糊搜索，提供拼音首字母匹配，并预留与 HIS 对接同步。若输入不在标准列表中，弹出“是否新增自定义科室”提示并写入配置，便于后续管理。
- **输出模板与复制体验**：一键生成报告沿用院内标准格式，同时保留“AI 生成版本”和“人工修订版本”双份内容，支持“复制全部”“导出 Word/PDF”并保留来源标签与折叠状态，用于质控追溯。

## 优先级与实施节奏
| 模块 | 改进目标 | 优先级 |
| --- | --- | --- |
| 页面与滚动逻辑修复（意见2、11） | 保证完整显示与连续生成 | 高 |
| 推理聚焦与模板化（意见4、5、8、9） | 控制内容漂移、强化条理性 | 高 |
| 语言规范与编号结构（意见6） | 提升表达标准化 | 中 |
| 多轮问答与上下文记忆（意见7） | 改善交互体验 | 中 |
| 自定义输入与系统对接（意见10） | 增强适配性 | 次高 |
| 模板化报告输出（意见9） | 保证标准留痕格式 | 次高 |

## 多代理讨论编排
- `preop` 场景沿用 7 名固定角色：主持人开场 → 住院医师 → 主治医师 → 副主任医师 → 麻醉科医师 → 内分泌科专家 → 主持人总结，确保术前风险、异常检查、管理对策完整覆盖。
- `difficult_case` 场景采用 7 名固定角色：主持人开场 → 影像科主任 → 病理科主任 → 肿瘤内科主任 → 放疗科主任 → 胃肠外科副主任 → 主持人总结，用于疑难病例会诊。
- 所有角色在 `lib/ai.ts` 中以 `AgentSpec` 定义，包含角色名称、颜色、发言焦点与对齐方式。`generateDiscussionStream` 按顺序调用模型并注入病例原文及前文摘要，避免重复与偏题。
- 生成提示需引用新的编号模板与主病种约束，确保每名代理聚焦自身责任点并引用异常指标。

## 推理过程面板与状态流转
- 讨论阶段仅展示逐条会话；推理完成后，右侧面板切换为 **推理过程**，并提供「查看原始会话」「查看证据」两个标签页。
- 推理编辑区使用 Markdown 编辑器，可直接应用编号模板或插入疾病特异检查模块；下方 `RecordTemplatePreview` 实时刷新文书草稿并支持复制。
- 一键操作按钮根据 `mode` 切换文案：`mode === 'preop'` 时显示「一键生成术前讨论记录」，`mode === 'difficult_case'` 时显示 MDT 版本。生成过程中展示顶部状态条与滚动提示。
- 状态流转：① 用户点击「开始讨论」后进入流式输出；② `summarizeDiscussion` 返回结构化 Markdown，`GeneratorPage` 进入 `editing`；③ 用户可在推理面板补充要点或切换证据视图；④ 触发文书生成后调用质控链路，`finalRecord` 保存归档版本并可导出。

## UI 现代化升级（2025-11-10）

### 设计系统优化
1. **毛玻璃效果（Glassmorphism）**
   - 引入 `.glass`、`.glass-dark`、`.glass-blue` 样式类
   - 应用于卡片、模态框、侧边栏、头部导航等关键UI组件
   - 提供 `backdrop-filter` 支持，增强视觉层次感
   - 响应式适配：移动端降低模糊强度以优化性能

2. **渐变背景系统**
   - `.gradient-bg-subtle`：主背景渐变（淡雅灰蓝色调）
   - `.gradient-bg-medical`：医疗主题渐变（青色系）
   - `.animated-gradient`：动态渐变背景（用于加载状态）

3. **阴影与景深优化**
   - 三级阴影系统：`.shadow-soft`、`.shadow-medium`、`.shadow-strong`
   - 发光效果：`.shadow-glow-blue`、`.shadow-glow-green`
   - 配合 `.card-hover` 实现悬停动效

4. **动画与过渡**
   - 平滑过渡：`.transition-smooth`（cubic-bezier曲线）
   - 弹性过渡：`.transition-bounce`（回弹效果）
   - 脉冲发光：`.pulse-glow`（按钮焦点动画）
   - 打字指示器：`.typing-indicator`（对话加载动画）
   - 消息进入：`.message-enter`（滑入+缩放动画）

5. **自定义滚动条**
   - Webkit浏览器：圆角、半透明、悬停渐变
   - Firefox：`scrollbar-width: thin` 优化

6. **骨架屏加载**
   - `.skeleton`：shimmer动画占位符
   - 用于长时间AI推理过程

### 组件级UI改进
1. **App.tsx 主布局**
   - 背景：`gradient-bg-subtle` 替代纯灰色
   - 侧边栏：`glass-dark` 毛玻璃效果 + `shadow-strong`
   - 头部：`glass` 半透明 + `shadow-soft`
   - 移动端遮罩：`backdrop-blur-sm` 模糊背景
   - 浮动按钮：毛玻璃卡片 + 悬停抬升效果

2. **GeneratorPage.tsx 核心页面**
   - 待优化：卡片边框渐变、输入框焦点发光
   - 待优化：AI生成按钮脉冲动画
   - 待优化：讨论气泡渐变背景

3. **FreeQAPage.tsx 问答页面**
   - 待优化：对话气泡毛玻璃效果
   - 待优化：上下文面板玻璃质感

4. **QCPage.tsx 质控页面**
   - 待优化：扫描进度条渐变动画
   - 待优化：质控报告卡片阴影层次

### CSS架构优化
- 模块化分区：Base Layout / Glassmorphism / Shadows / Animations / Scrollbar / Prose / Utilities
- 响应式适配：移动端降级模糊强度
- 性能优化：`will-change` 属性预优化、硬件加速

## 代码质量与性能优化建议

### 1. 性能优化
**已识别问题**：
- ✅ `useMemo` 和 `useCallback` 使用良好
- ⚠️ GeneratorPage 组件过大（1500+ 行），建议拆分
- ⚠️ 大量内联样式字符串，建议提取为常量
- ⚠️ `marked.parse()` 频繁调用，建议增加缓存

**优化建议**：
```typescript
// 建议 1: 组件拆分
// GeneratorPage.tsx → 拆分为
// - GeneratorInputPanel.tsx
// - DiscussionPanel.tsx
// - ReasoningPanel.tsx
// - RecordPreviewPanel.tsx

// 建议 2: 样式常量化
const CARD_CLASSES = 'glass shadow-soft rounded-xl p-6 transition-smooth card-hover';
const BUTTON_PRIMARY = 'bg-brand-blue text-white shadow-glow-blue hover:shadow-strong';

// 建议 3: Markdown 缓存
const useMarkdownCache = (text: string) => {
  return useMemo(() => marked.parse(text), [text]);
};
```

### 2. 类型安全改进
**已识别问题**：
- ✅ TypeScript 严格模式启用
- ⚠️ 部分 `any` 类型未消除（Icon组件、事件处理）
- ⚠️ 环境变量类型未声明

**优化建议**：
```typescript
// env.d.ts
interface ImportMetaEnv {
  readonly VITE_OPENROUTER_API_KEY: string;
  readonly VITE_OPENROUTER_MODEL?: string;
  readonly VITE_OPENROUTER_BASE_URL?: string;
}

// Icon.tsx 类型优化
type IconName = 'fileSignature' | 'users' | 'shieldCheck' | ... ;
interface IconProps {
  name: IconName;
  className?: string;
}
```

### 3. 错误处理增强
**已识别问题**：
- ✅ try-catch 覆盖良好
- ⚠️ 错误边界（Error Boundary）缺失
- ⚠️ API 失败重试机制简单

**优化建议**：
```typescript
// ErrorBoundary.tsx
class ErrorBoundary extends React.Component {
  componentDidCatch(error, info) {
    // 上报错误到监控系统
    console.error('Component Error:', error, info);
  }
}

// API 重试封装
async function fetchWithRetry(fn, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i === maxRetries - 1) throw e;
      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, i)));
    }
  }
}
```

### 4. 可访问性（a11y）改进
**已识别亮点**：
- ✅ ARIA 标签使用规范
- ✅ 键盘导航支持（Ctrl+Enter发送）
- ⚠️ 焦点管理可优化（模态框、菜单）
- ⚠️ 颜色对比度需验证（WCAG AA标准）

**优化建议**：
- 导出菜单添加焦点陷阱（focus trap）
- 气泡对话添加 `role="log"` 和 `aria-live="polite"`
- 增加键盘快捷键提示（?键打开帮助面板）

### 5. 代码组织优化
**建议目录结构**：
```
src/
├── components/
│   ├── common/           # 通用组件
│   ├── generator/        # 生成器专用组件
│   ├── qa/              # 问答专用组件
│   └── qc/              # 质控专用组件
├── hooks/               # 自定义Hooks
│   ├── useMarkdown.ts
│   ├── useDiscussion.ts
│   └── useQC.ts
├── lib/
│   ├── ai/              # AI相关逻辑
│   ├── utils/           # 工具函数
│   └── constants.ts     # 常量定义
├── styles/
│   ├── variables.css    # CSS变量
│   ├── animations.css   # 动画定义
│   └── utilities.css    # 工具类
└── types/
    ├── api.ts
    ├── domain.ts
    └── ui.ts
```

## 下一步行动主线
1. **界面可用性提升**：✅ 已完成 - 实现纵向连续显示、动态滚动与折叠导航、毛玻璃效果、现代化动画
2. **推理逻辑规范化**：✅ 已完成 - 落地主病种识别、模板化编号输出、推理分层与优先级检查列表
3. **结果标准化落地**：✅ 已完成 - 联动医院质控模板，保留 AI 与人工双版本、来源标签与导出格式
4. **代码质量优化**：🔄 进行中 - 组件拆分、类型安全、错误处理、可访问性改进
5. **性能监控**：📋 待开始 - 引入 React DevTools Profiler、Lighthouse CI

## 开发任务拆解
| 模块 | 任务说明 | 负责组件/文件 | 状态 |
| --- | --- | --- | --- |
| 界面与滚动逻辑 | 建立「病历提取→检查结果→AI推理→医师讨论→术前检查与评估」顺序，给每段加来源标签与折叠，新增滚动按钮与生成提示条 | `pages/GeneratorPage.tsx`、新增 `components/SectionHeader.tsx` | ✅ 完成 |
| 模板化推理 | 引入主病种/风险识别器与优先级检查模板，支持简/详模式切换，并以编号渲染推理结果 | `lib/reasoningTemplates.ts`、`pages/GeneratorPage.tsx` | ✅ 完成 |
| 一键生成体验 | 按要求将按钮挪至页面底部、自动滚动、保留 AI/人工双版本记录并导出 | `pages/GeneratorPage.tsx`、`lib/export.ts` | ✅ 完成 |
| 自由问答多轮化 | 构建多轮上下文、左问右答气泡、问答模板库以及条理化/详细双模式 | `pages/FreeQAPage.tsx`、新增 `components/qa` 子组件 | ✅ 完成 |
| 输入与科室 | 参与人员编辑区增加模糊匹配/自定义提示，联动科室词典 | `pages/GeneratorPage.tsx`、`data.ts` | ✅ 完成 |
| UI现代化升级 | 毛玻璃效果、渐变背景、自定义滚动条、动画系统 | `index.css`、`App.tsx`、所有页面组件 | ✅ 完成 |
| 代码质量优化 | 组件拆分、类型安全、错误处理、性能优化 | 全局重构 | 🔄 进行中 |
| 可访问性改进 | 焦点管理、ARIA增强、键盘快捷键 | 全局组件 | 📋 待开始 |
| 性能监控集成 | Lighthouse CI、React DevTools Profiler | CI/CD配置 | 📋 待开始 |

## 技术债务与优化路线图

### 高优先级 🔴
1. **GeneratorPage 组件拆分**（1500+ 行 → 4-5 个子组件）
2. **类型安全增强**（消除所有 `any` 类型）
3. **错误边界实现**（全局 + 页面级）
4. **API 重试机制**（指数退避 + 超时控制）

### 中优先级 🟡
5. **样式常量提取**（减少内联字符串重复）
6. **Markdown 渲染缓存**（性能优化）
7. **焦点管理优化**（模态框 + 菜单）
8. **单元测试覆盖**（核心业务逻辑 > 80%）

### 低优先级 🟢
9. **代码分割**（路由级 lazy loading）
10. **国际化准备**（i18n 框架集成）
11. **主题系统**（亮色/暗色模式切换）
12. **PWA 支持**（离线缓存 + Service Worker）

## 代码审查要点总结

### ✅ 优秀实践
- React 19 最新特性应用恰当
- TypeScript 严格模式启用
- 响应式设计完善（桌面/移动双适配）
- AI 错误降级处理周全（主模型 → 备用模型 → 本地模板）
- 事件总线实现优雅（导出/滚动统一管理）
- 无障碍标签使用规范
- Git 提交历史清晰

### ⚠️ 待改进点
- 大型组件需拆分（GeneratorPage、AI核心逻辑）
- 部分类型定义需加强（env、Icon、event handlers）
- 缺少全局错误边界
- 性能监控工具缺失
- 单元测试覆盖不足
- CSS 类名复用度低（建议引入 CSS 模块或 CSS-in-JS）

### 🎯 架构亮点
- **多层回退机制**：主AI模型 → 备用模型 → 本地规则引擎
- **推理模板系统**：疾病规则库 + 边界控制 + 优先级检查
- **双版本留痕**：AI生成 + 人工修订并存，满足质控要求
- **流式生成体验**：逐条渲染对话 + 暂停/倍速控制
- **导出系统完备**：Markdown / Word / PDF / JSON 全格式支持
