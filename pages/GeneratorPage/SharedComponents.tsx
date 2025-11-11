/**
 * GeneratorPage 共享的小型组件
 */

import React from 'react';
import { Icon } from '../../components/common/Icon';
import { StatusTone } from './types';
import { HButton } from '../../components/ui/HButton';

export const IdlePlaceholder = () => (
  <div className="flex flex-col items-center justify-center h-full text-center text-gray-500 p-6">
    <Icon name="fileText" className="h-16 w-16 mb-4 opacity-30" />
    <p className="text-lg font-semibold mb-2">等待输入</p>
    <p className="text-sm">请在左侧填写相关信息后点击「开始讨论」按钮。</p>
  </div>
);

export const ScanningView: React.FC<{ message: string }> = ({ message }) => (
  <div className="flex flex-col items-center justify-center h-full text-center p-6">
    <Icon name="loader" className="h-12 w-12 text-brand-blue animate-spin mb-4" />
    <p className="text-lg font-semibold text-gray-800">{message}</p>
  </div>
);

export const StatusBadge: React.FC<{ tone?: StatusTone; children: React.ReactNode }> = ({ tone = 'neutral', children }) => {
  const toneClasses = {
    neutral: 'bg-white text-gray-700',
    info: 'bg-blue-100 text-blue-700',
    success: 'bg-green-100 text-green-700',
  };
  return <span className={`text-xs px-2.5 py-1 rounded-full font-semibold ${toneClasses[tone]}`}>{children}</span>;
};

export const ScrollControls: React.FC<{ containerRef: React.RefObject<HTMLDivElement>; visible: boolean }> = ({ containerRef, visible }) => {
  const scrollToTop = () => {
    containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToBottom = () => {
    containerRef.current?.scrollTo({ top: containerRef.current.scrollHeight, behavior: 'smooth' });
  };

  if (!visible) return null;

  return (
    <div className="absolute bottom-4 right-4 flex flex-col gap-2 z-10">
      <HButton
        onClick={scrollToTop}
        className="flex items-center gap-2 rounded-full border glass px-3 py-1.5 text-xs font-semibold text-gray-600 shadow-medium hover:shadow-strong transition-smooth"
        type="button"
      >
        <Icon name="chevronDown" className="h-3.5 w-3.5 -rotate-180" />
        顶部
      </HButton>
      <HButton
        onClick={scrollToBottom}
        className="flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-white shadow-medium transition-smooth bg-brand-blue/90 hover:bg-brand-blue shadow-glow-blue"
        type="button"
      >
        <Icon name="chevronDown" className="h-3.5 w-3.5" />
        底部
      </HButton>
    </div>
  );
};

export const MarkdownEditor: React.FC<{ value: string; onChange: (value: string) => void; disabled?: boolean }> = ({ value, onChange, disabled = false }) => {
  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
  };

  return (
    <textarea
      value={value}
      onChange={handleChange}
      disabled={disabled}
      className="w-full h-full p-4 border rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue/60 resize-none disabled:bg-white disabled:text-gray-500"
      placeholder="在此编辑推理内容（支持 Markdown）"
    />
  );
};
