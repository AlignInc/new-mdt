import React from 'react';
import { Icon } from './Icon';
import { HButton } from '../ui/HButton';

export interface SectionHeaderProps {
  step?: number;
  title: string;
  description?: string;
  source: string;
  actions?: React.ReactNode;
  collapsible?: boolean;
  collapsed?: boolean;
  onToggle?: () => void;
  id?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  step,
  title,
  description,
  source,
  actions,
  collapsible = false,
  collapsed = false,
  onToggle,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="flex-1 min-w-[200px]">
        <div className="flex items-center gap-3">
          {typeof step === 'number' && (
            <span className="text-xs font-semibold tracking-[0.3em] text-gray-400">
              {String(step).padStart(2, '0')}
            </span>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base sm:text-lg font-semibold text-gray-800">{title}</h3>
              <span className="inline-flex items-center rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-gray-600">
                {source}
              </span>
            </div>
            {description && <p className="text-xs text-gray-500 mt-1">{description}</p>}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {actions}
        {collapsible && (
          <HButton
            type="button"
            onClick={onToggle}
            className="p-1 rounded-full border text-gray-500 hover:text-gray-700 hover:border-gray-400 transition"
            aria-label={collapsed ? '展开内容' : '折叠内容'}
          >
            <Icon name="chevronDown" className={`h-4 w-4 transition-transform ${collapsed ? '-rotate-90' : 'rotate-0'}`} />
          </HButton>
        )}
      </div>
    </div>
  );
};
