import { useState } from 'react';
import { DEFAULT_ROLE_CONFIGS, PERMISSION_LABELS, ROLE_LABELS } from '../config/roles';
import type { AssignableRoleKey, RoleConfig, RolePermissionsMap, UserProfile } from '../types/oms';

interface TeamRolesViewProps {
  users: UserProfile[];
  roleConfigs: RoleConfig[];
  onUpdateRoleConfig: (
    roleKey: AssignableRoleKey,
    label: string,
    description: string | undefined,
    permissions: RolePermissionsMap
  ) => Promise<void>;
  onUpdateUserRole: (
    targetUser: UserProfile,
    roleKey: AssignableRoleKey,
    department: string,
    isActive: boolean
  ) => Promise<void>;
}

const PERM_KEYS = Object.keys(PERMISSION_LABELS) as Array<keyof RolePermissionsMap>;

export function TeamRolesView({
  users,
  roleConfigs,
  onUpdateRoleConfig,
  onUpdateUserRole,
}: TeamRolesViewProps) {
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const effectiveRoles = DEFAULT_ROLE_CONFIGS.map((def) => {
    const live = roleConfigs.find((r) => r.roleKey === def.roleKey);
    return live ?? { ...def, id: def.roleKey };
  });

  const handleTogglePerm = async (
    role: (typeof effectiveRoles)[number],
    permKey: keyof RolePermissionsMap
  ) => {
    if (role.roleKey === 'super_admin') return;
    const nextPerms: RolePermissionsMap = {
      ...role.permissions,
      [permKey]: !role.permissions[permKey],
    };
    setSavingKey(`${role.roleKey}:${permKey}`);
    try {
      await onUpdateRoleConfig(role.roleKey, role.label, role.description, nextPerms);
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Employee Accounts */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100">
            Employee Accounts &amp; Role Assignment
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            New Google accounts land in Pending Approval until assigned a role here.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-6">Employee</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Assigned Role</th>
                <th className="py-3 px-6 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 px-6">
                    <p className="font-medium text-slate-900 dark:text-slate-100">{u.displayName}</p>
                    <p className="text-xs text-slate-500 font-mono">{u.uid.slice(0, 14)}…</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                    {u.department || 'General'}
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={u.roleKey === 'pending' ? 'order_sales' : u.roleKey}
                      onChange={(e) =>
                        onUpdateUserRole(
                          u,
                          e.target.value as AssignableRoleKey,
                          u.department || 'Operations',
                          u.isActive
                        )
                      }
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {Object.entries(ROLE_LABELS)
                        .filter(([key]) => key !== 'pending')
                        .map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td className="py-3 px-6 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateUserRole(
                          u,
                          (u.roleKey === 'pending' ? 'order_sales' : u.roleKey) as AssignableRoleKey,
                          u.department || 'Operations',
                          !u.isActive
                        )
                      }
                      className={`text-xs font-semibold cursor-pointer ${
                        u.isActive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Suspended'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Granular Permission Matrix */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100">
            Granular Role Permissions Matrix
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Toggle capabilities per role. Super Admin retains full governance and audit inspection privileges.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
                <th className="py-3 px-6 min-w-[200px]">Permission</th>
                {effectiveRoles.map((r) => (
                  <th key={r.roleKey} className="py-3 px-3 text-center whitespace-nowrap">
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {PERM_KEYS.map((permKey) => (
                <tr key={permKey}>
                  <td className="py-3 px-6 font-medium text-slate-800 dark:text-slate-200">
                    {PERMISSION_LABELS[permKey]}
                  </td>
                  {effectiveRoles.map((role) => {
                    const checked = role.permissions[permKey];
                    const locked = role.roleKey === 'super_admin';
                    return (
                      <td key={role.roleKey} className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={locked || savingKey === `${role.roleKey}:${permKey}`}
                          onChange={() => handleTogglePerm(role, permKey)}
                          className="w-4 h-4 accent-blue-700 cursor-pointer disabled:cursor-not-allowed"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
