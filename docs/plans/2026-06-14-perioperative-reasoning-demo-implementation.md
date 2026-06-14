# Perioperative Reasoning Demo Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a stable perioperative reasoning demo where each patient shows preoperative scores, reasoning details, intraoperative and postoperative alerts, recommendations, and optional APIKey.FUN regeneration.

**Architecture:** Extend the existing static patient dataset, then render the new stage-level results in the current `/worklist` and `/case/:patientId` pages. Keep fixed demo data as the source of truth and add a small API-backed regeneration helper that can update page state without blocking the demo.

**Tech Stack:** React 19, React Router, Vite, TypeScript, existing CSS utilities, current OpenAI-compatible `lib/ai.ts` fetch path.

---

### Task 1: Extend Perioperative Demo Data Types

**Files:**
- Modify: `lib/perioperativeData.ts`

**Step 1: Add stage data types**

Add narrow exported types in `lib/perioperativeData.ts`:

```ts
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
```

**Step 2: Extend `PerioperativePatient`**

Add these fields:

```ts
  age: number;
  gender: '男' | '女';
  bedNumber: string;
  dataSource: string;
  preoperativeAssessment: PreoperativeAssessment;
  intraoperativeMonitoring: IntraoperativeMonitoring;
  postoperativeAssessment: PostoperativeAssessment;
```

**Step 3: Run TypeScript build**

Run: `npm run build`

Expected: build fails until all patient objects include the new required fields.

**Step 4: Commit after data task is complete**

Commit only after Task 2 fills all data and build passes.

---

### Task 2: Fill Four Complete Demo Cases

**Files:**
- Modify: `lib/perioperativeData.ts`

**Step 1: Replace four current patients with complete demo cases**

Use four stable demo cases:

1. 王德福，男，78 岁，心外科，冠状动脉搭桥术，术后，高风险。
2. 孙伟，男，68 岁，泌尿外科，经尿道前列腺等离子电切术，术后，中风险。
3. 吴德明，男，58 岁，胸外科，胸腔镜右肺上叶切除术，术前，中风险。
4. 张建国，男，68 岁，普外科，腹腔镜胃癌根治术，术前，高风险。

Keep each case realistic and concise. Each case must include:

- `preoperativeAssessment.score`
- at least 3 high-risk factors
- at least 3 recommendations
- at least 4 reasoning steps
- a multiline `discussionRecord`
- at least 4 intraoperative vitals
- at least 1 intraoperative alert for high-risk or surgical/postoperative-stage cases
- at least 2 postoperative complications
- at least 3 postoperative lab/recovery rows
- at least 1 postoperative alert for 王德福

**Step 2: Update stage summary counts**

Update `perioperativeStageSummary` to match the new cases.

**Step 3: Run build**

Run: `npm run build`

Expected: build passes.

**Step 4: Commit**

```bash
git add lib/perioperativeData.ts
git commit -m "feat: add complete perioperative demo cases"
```

---

### Task 3: Update Patient List to Surface Generated Results

**Files:**
- Modify: `pages/WorklistPage.tsx`

**Step 1: Adjust list summary**

Use `preoperativeAssessment.score` and alert counts from `intraoperativeMonitoring.alerts` plus `postoperativeAssessment.alerts`.

**Step 2: Update visible row fields**

Each row should show:

- patient name, gender, age, inpatient number, department, bed
- surgery name and surgeon-level line
- planned time
- stage/risk chip
- data source chip
- preoperative score and alert count
- action link text `查看`

**Step 3: Keep existing filters**

Do not add new filters. Existing high-risk, alert, and stage filters should continue to work, but alert filtering should use the new alert arrays.

**Step 4: Run build**

Run: `npm run build`

Expected: build passes.

**Step 5: Commit**

```bash
git add pages/WorklistPage.tsx
git commit -m "feat: show reasoning outputs in patient list"
```

---

### Task 4: Render Stage Results in Case Page

**Files:**
- Modify: `pages/CasePage.tsx`

**Step 1: Add state for expanded reasoning and record preview**

Add local state:

```ts
const [showReasoning, setShowReasoning] = React.useState(true);
const [showDiscussionRecord, setShowDiscussionRecord] = React.useState(false);
```

**Step 2: Add result sections below the stage action area**

For `preoperative`, render:

- score and level
- factor chips
- recommendations
- reasoning steps when expanded
- discussion record preview when toggled

For `intraoperative`, render:

- monitoring summary
- vital-sign rows
- alert cards
- AI recommendations

For `postoperative`, render:

- score and level
- complications
- lab/recovery rows
- recommendations
- alert cards

**Step 3: Keep current action log**

Do not remove the existing ordered action buttons and log. The new result area should sit with them and make the page feel generated, not static.

**Step 4: Run build**

Run: `npm run build`

Expected: build passes.

**Step 5: Commit**

```bash
git add pages/CasePage.tsx
git commit -m "feat: render patient reasoning details"
```

---

### Task 5: Add Intraoperative and Postoperative Alert Modals

**Files:**
- Modify: `pages/CasePage.tsx`

**Step 1: Add modal state**

Find unconfirmed alerts for the patient. Use `sessionStorage` key `perioperative-alert-confirmed:${patient.id}:${alert.id}` to suppress already confirmed alerts.

**Step 2: Render modal**

Modal content:

- title from alert
- message
- factors list
- recommendation
- button `已知悉，开始处理`

Use red styling for `critical`, amber styling for `warning`.

**Step 3: Confirm behavior**

Clicking the button should:

- write the `sessionStorage` key
- close the modal
- append an action log entry
- keep the alert card visible in the stage result section

**Step 4: Run build**

Run: `npm run build`

Expected: build passes.

**Step 5: Commit**

```bash
git add pages/CasePage.tsx
git commit -m "feat: add perioperative alert modals"
```

---

### Task 6: Add Optional APIKey.FUN Regeneration

**Files:**
- Modify: `lib/ai.ts`
- Modify: `pages/CasePage.tsx`
- Modify: `env.d.ts` if needed

**Step 1: Add a small exported helper**

In `lib/ai.ts`, add:

```ts
export type PerioperativeRegenerationInput = {
  patientName: string;
  department: string;
  surgeryName: string;
  stage: '术前' | '术中' | '术后';
  context: string;
};

export async function regeneratePerioperativeSuggestion(input: PerioperativeRegenerationInput): Promise<string> {
  // call openrouterChat with a short prompt and return extracted text
}
```

Keep output as plain text. Do not introduce a new schema unless necessary.

**Step 2: Wire the button**

In `CasePage.tsx`, add `重新推理/生成` near the active stage result. On success, show the generated text in a small “在线生成结果” panel. On failure, show `在线生成失败，保留当前演示结果。`

**Step 3: Preserve fixed data**

Do not mutate the base patient object. Store online generated text in component state only.

**Step 4: Run health check and build**

Run:

```bash
npm run test:openrouter
npm run build
```

Expected: both pass.

**Step 5: Commit**

```bash
git add lib/ai.ts pages/CasePage.tsx env.d.ts
git commit -m "feat: add optional perioperative regeneration"
```

---

### Task 7: Runtime Verification

**Files:**
- No source changes unless verification finds issues.

**Step 1: Start dev server**

Run:

```bash
npm run dev -- --host 127.0.0.1 --port 5173
```

Expected: Vite serves `http://127.0.0.1:5173/`.

**Step 2: Check page response**

Run:

```bash
curl -sS -I http://127.0.0.1:5173/
```

Expected: `HTTP/1.1 200 OK`.

**Step 3: Use browser if available**

Walk through:

1. Login.
2. Open patient list.
3. Click 王德福.
4. Confirm alert modal.
5. View preoperative reasoning.
6. Open discussion record.
7. Switch to intraoperative monitoring.
8. Switch to postoperative intervention.

**Step 4: Run final checks**

Run:

```bash
npm run test:openrouter
npm run build
```

Expected: both pass.

---

### Task 8: Push Implementation to GitHub

**Files:**
- All committed implementation changes.

**Step 1: Inspect status**

Run:

```bash
git status --short
git log --oneline -5
```

Expected: no uncommitted implementation files except intentionally ignored `.env.local`.

**Step 2: Push with AlignInc account**

Run:

```bash
gh auth switch --hostname github.com --user AlignInc
git push origin main
gh auth switch --hostname github.com --user HKUST-AARON
```

Expected: push succeeds and active account returns to `HKUST-AARON`.

**Step 3: Final report**

Report:

- pushed commit hashes
- changed files
- validation commands
- local dev URL if server remains running
