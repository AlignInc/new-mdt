import React, { useState, forwardRef } from 'react';
import { SectionHeader, SectionHeaderProps } from './SectionHeader';

export interface SectionCardProps extends SectionHeaderProps {
  children: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
}

export const SectionCard = forwardRef<HTMLDivElement, SectionCardProps>(
  (
    { children, defaultOpen = true, className = '', ...headerProps },
    ref,
  ) => {
    const [open, setOpen] = useState(defaultOpen);
    const collapsible = headerProps.collapsible ?? true;

    return (
      <div
        ref={ref}
        className={`bg-white/92 border border-slate-200/90 rounded-[24px] shadow-soft backdrop-blur-sm ${className}`}
      >
        <SectionHeader
          {...headerProps}
          collapsible={collapsible}
          collapsed={!open}
          onToggle={() => setOpen((prev) => !prev)}
        />
        {open && <div className="border-t border-slate-100 px-5 py-5">{children}</div>}
      </div>
    );
  },
);

SectionCard.displayName = 'SectionCard';
