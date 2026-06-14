/**
 * GeneratorPage 共享类型定义
 */

import { PreopInputs, DifficultCaseInputs, DiscussionMessage } from '../../discussionData';
import { ComplexQCResult, Attendee } from '../../types';

export type TemplateType = 'preop' | 'difficult_case';
export type GenerationStep = 'idle' | 'discussing' | 'editing' | 'finalizing' | 'finished';
export type ReasoningViewMode = 'concise' | 'detailed';
export type StatusTone = 'neutral' | 'info' | 'success';

export interface PageProps {
  mode: TemplateType;
}

export interface PageConfig {
  title: string;
  description: string;
}

export const PAGE_CONFIG: Record<TemplateType, PageConfig> = {
  preop: {
    title: '术前讨论记录',
    description: '提供病历及参与人员，AI 按多角色逐条发言、推理、质控，最终生成规范文书。',
  },
  difficult_case: {
    title: '疑难病例 MDT 记录',
    description: '仅需首次病程和小结，AI 组织影像、病理、肿瘤、放疗各科专家观点。',
  },
};

export const enforceObjectiveTone = (text: string): string => {
  return text
    .replace(/\b我们?\b/g, '本团队')
    .replace(/\b认为\b/g, '判断为')
    .replace(/\b建议\b/g, '应')
    .replace(/\b可以\b/g, '可')
    .replace(/\b需要\b/g, '须')
    .replace(/\b觉得\b/g, '评估')
    .replace(/\b感觉\b/g, '观察');
};

export const priorityTone: Record<'高' | '中' | '低', string> = {
  高: 'text-red-700 bg-red-100',
  中: 'text-yellow-700 bg-yellow-100',
  低: 'text-blue-700 bg-blue-100',
};
