
import React from 'react';
import { Role } from '../../types';
import { ROLE_DETAILS } from '../../data';

interface RoleBadgeProps {
  role: Role;
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({ role }) => {
  const { color, bg } = ROLE_DETAILS[role];

  return (
    <span className={`px-2 py-1 text-xs font-semibold rounded-full ${color} ${bg}`}>
      {role}
    </span>
  );
};
