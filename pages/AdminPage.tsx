
import React from 'react';
import { Role } from '../types';
import { RoleBadge } from '../components/common/RoleBadge';
import { Icon } from '../components/common/Icon';

const PERMISSIONS = [
  '查看病例', '录入/编辑讨论', '编辑模板文档', '生成结论', '电子签字', '发起召集'
];

const ROLE_PERMISSIONS: Record<Role, boolean[]> = {
  [Role.HOST]:         [true, true, true, true, true, true],
  [Role.SURGEON]:      [true, true, true, false, false, false],
  [Role.ANESTHETIST]:  [true, true, true, false, false, false],
  [Role.RADIOLOGIST]:  [true, true, true, false, false, false],
  [Role.RADIOTHERAPY]: [true, true, true, false, false, false],
  [Role.PATHOLOGY]:    [true, true, true, false, false, false],
  [Role.MED_ONCOLOGY]: [true, true, true, false, false, false],
  [Role.NURSE]:        [true, true, true, false, false, false],
  [Role.RECORDER]:     [true, true, true, false, true, false],
};

export const AdminPage: React.FC = () => {
  return (
    <div className="p-6">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-gray-800">角色与权限管理</h1>
        <p className="text-gray-500">配置系统中不同角色的访问权限。</p>
      </header>
      <div className="bg-white p-6 rounded-lg shadow-md border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm text-left text-gray-500">
          <thead className="text-xs text-gray-700 uppercase bg-gray-50">
            <tr>
              <th scope="col" className="px-6 py-3">角色</th>
              {PERMISSIONS.map(p => (
                <th key={p} scope="col" className="px-6 py-3 text-center">{p}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(ROLE_PERMISSIONS).map(([role, perms]) => (
              <tr key={role} className="bg-white border-b hover:bg-gray-50">
                <td className="px-6 py-4 font-medium text-gray-900 whitespace-nowrap">
                  <RoleBadge role={role as Role} />
                </td>
                {perms.map((hasPerm, index) => (
                  <td key={index} className="px-6 py-4 text-center">
                    {hasPerm ? (
                      <Icon name="check" className="h-5 w-5 text-green-500 mx-auto" />
                    ) : (
                      <span className="text-gray-300">-</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
