
export enum Role {
  HOST = '主持',
  SURGEON = '外科',
  ANESTHETIST = '麻醉',
  RADIOLOGIST = '放射',
  RADIOTHERAPY = '放疗',
  PATHOLOGY = '病理',
  MED_ONCOLOGY = '肿瘤内科',
  NURSE = '护理',
  RECORDER = '记录',
}

export enum CaseStatus {
  PENDING = '待召集',
  CONVENED = '已召集',
  IN_PROGRESS = '进行中',
  SIGNED = '已签字',
}

export interface Patient {
  name: string;
  gender: '男' | '女';
  age: number;
  bedNumber: string;
  inpatientId: string;
}

export interface Attendee {
  userId: string;
  name: string;
  department: string;
  title: string;
  role: Role;
}

export interface Case {
  id: string;
  patient: Patient;
  department: string;
  status: CaseStatus;
  host: string;
  scheduledAt: Date;
  keyPoints: string;
  riskTags: string[];
  attendees: Attendee[];
}

export interface DiscussionNote {
  id: string;
  timestamp: string;
  attendee: Attendee;
  summary: string;
  details?: string;
  attachments?: {
    type: 'image' | 'pdf';
    name: string;
    url: string;
  }[];
}

export interface ActionItem {
  id: string;
  text: string;
  assignedTo: string; // User name
  status: 'todo' | 'done';
}

export interface PreopRecord {
  header: {
    department: string;
    patientName: string;
    gender: string;
    age: number;
    bedNumber: string;
    inpatientId: string;
    discussionDate: string;
  };
  participants: Attendee[];
  preoperativeDiagnosis: string;
  surgicalIndications: string;
  surgicalPlanAndAnesthesia: string;
  preoperativePreparation: string;
  discussionOpinions: {
    surgeonReport: string;
    patientCondition: string;
    risksAndPrevention: string;
    nursingOpinion: string;
    familyCommunication: string;
  };
  hostSummary: string;
  signatures: {
    host: string;
    recorder: string;
  };
}

export interface QCResultItem {
  issue: string;
  suggestion: string;
  status: 'pass' | 'fail';
}

export interface QCResult {
  completeness: QCResultItem[];
  normativity: QCResultItem[];
  logic: QCResultItem[];
  risks: QCResultItem[];
  suggestions: QCResultItem[];
}

// --- New Complex QC Types for LLM integration ---

export enum FindingSeverity {
  CRITICAL = '重大缺陷',
  MAJOR = '主要缺陷',
  SUGGESTION = '改进建议',
}

export type FindingCategory = '完整性' | '规范性' | '逻辑性' | '风险点';

export interface QCFinding {
  id: string;
  category: FindingCategory;
  severity: FindingSeverity;
  issue: string;
  excerpt: string;
  suggestion: string;
  reference?: string;
}

export interface ComplexQCResult {
  overallScore: number;
  summary: string;
  findings: QCFinding[];
}
