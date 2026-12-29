import { useEffect, useState } from 'react';
import { Shield, ShieldAlert, ShieldCheck, UserPlus, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  PermissionKey,
  PortalAuditLogDTO,
  RolePermissionMatrix,
  UserDTO,
  UserRole,
} from '../shared/types.ts';

export interface PermissionCatalogItem {
  key: PermissionKey;
  label: string;
  description: string;
}

interface RolesViewProps {
  currentUser: UserDTO;
  teamMembers: UserDTO[];
  roleMatrix: RolePermissionMatrix;
  permissionCatalog: PermissionCatalogItem[];
  canManageRoles: boolean;
  onUpdateRolePermission: (role: UserRole, permissions: PermissionKey[]) => Promise<void>;
  onUpdateMemberRole: (userId: number, role: UserRole) => Promise<void>;
  onInviteMember: (payload: {
    fullName: string;
    email: string;
    role: UserRole;
    phone: string;
    trainingGoal: string;
  }) => Promise<void>;
}

const ROLE_ORDER: UserRole[] = ['admin', 'coach', 'client'];

const ROLE_TITLES: Record<UserRole, { label: string; summary: string }> = {
  admin: {
    label: 'Admin',
    summary: 'Full gym control including roles, billing, and staff',
  },
  coach: {
    label: 'Coach',
    summary: 'Uploads form videos, builds plans, and coaches clients',
  },
  client: {
    label: 'Client',
    summary: 'Follows assigned workouts, books classes, and checks in',
  },
};

export function RolesView({
  currentUser,
  teamMembers,
  roleMatrix,
  permissionCatalog,
  canManageRoles,
  onUpdateRolePermission,
  onUpdateMemberRole,
  onInviteMember,
}: RolesViewProps) {
  const [savingCell, setSavingCell] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('coach');
  const [phone, setPhone] = useState('');
  const [trainingGoal, setTrainingGoal] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<PortalAuditLogDTO[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  useEffect(() => {
    if (!canManageRoles) return;
    let active = true;
    setLoadingLogs(true);
    authFetch('/api/roles/audit-logs')
      .then(async (res) => (res.ok ? ((await res.json()) as { logs?: PortalAuditLogDTO[] }) : null))
      .then((payload) => {
        if (!active || !payload?.logs) return;
        setAuditLogs(payload.logs);
      })
      .catch(() => {
        // Non-blocking audit panel load
      })
      .finally(() => {
        if (active) setLoadingLogs(false);
      });
    return () => {
      active = false;
    };
  }, [canManageRoles]);

  const togglePrivilege = async (targetRole: UserRole, permKey: PermissionKey) => {
    if (!canManageRoles) return;
    if (targetRole === 'admin' && permKey === 'manage_roles') return; // Lockout guard
    const currentList = roleMatrix[targetRole] ?? [];
    const exists = currentList.includes(permKey);
    const nextList = exists
      ? currentList.filter((k) => k !== permKey)
      : [...currentList, permKey];

    const cellId = `${targetRole}:${permKey}`;
    setSavingCell(cellId);
    try {
      await onUpdateRolePermission(targetRole, nextList);
    } finally {
      setSavingCell(null);
    }
  };

  const handleRoleChange = async (userId: number, nextRole: UserRole) => {
    setSavingUserId(userId);
    try {
      await onUpdateMemberRole(userId, nextRole);
    } finally {
      setSavingUserId(null);
    }
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      await onInviteMember({
        fullName: fullName.trim(),
        email: email.trim(),
        role,
        phone: phone.trim(),
        trainingGoal: trainingGoal.trim(),
      });
      setFullName('');
      setEmail('');
      setPhone('');
      setTrainingGoal('');
      setRole('coach');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add member.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
            Roles & Privileges
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Control who can upload videos, edit workout plans, manage billing, and change roles.
          </p>
        </div>

        {canManageRoles && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-4 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add Staff / Member
          </button>
        )}
      </div>

      {/* Your active privilege summary */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Shield className="h-5 w-5 text-[#16A34A] shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-[#0F172A]">
              {currentUser.fullName} ·{' '}
              <span className="capitalize">{currentUser.role}</span>
              {currentUser.isOwner ? ' (Owner)' : ''}
            </p>
            <p className="text-xs text-[#64748B] mt-0.5">
              {canManageRoles
                ? 'You can assign roles and configure privileges for every role in this gym.'
                : 'Read-only access. Contact a gym Admin to modify role privileges.'}
            </p>
          </div>
        </div>
        <span className="font-mono tabular-nums text-xs text-[#475569]">
          {teamMembers.length} total accounts
        </span>
      </div>

      {/* Role Privileges Matrix */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <h2 className="text-sm font-semibold text-[#0F172A]">Permission matrix</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Changes save immediately to PostgreSQL and are enforced by the backend API.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs text-[#64748B]">
                <th className="py-3 px-5 font-medium min-w-[260px]">Privilege</th>
                {ROLE_ORDER.map((r) => (
                  <th key={r} className="py-3 px-4 font-medium text-center min-w-[120px]">
                    <span className="text-[#0F172A] font-semibold">{ROLE_TITLES[r].label}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {permissionCatalog.map((perm) => (
                <tr key={perm.key} className="hover:bg-[#F8FAFC]">
                  <td className="py-3.5 px-5">
                    <p className="font-medium text-[#0F172A]">{perm.label}</p>
                    <p className="text-xs text-[#64748B] mt-0.5">{perm.description}</p>
                  </td>
                  {ROLE_ORDER.map((targetRole) => {
                    const checked = (roleMatrix[targetRole] ?? []).includes(perm.key);
                    const locked =
                      !canManageRoles ||
                      (targetRole === 'admin' && perm.key === 'manage_roles');
                    const busy = savingCell === `${targetRole}:${perm.key}`;
                    return (
                      <td key={targetRole} className="py-3.5 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={locked || busy}
                          onChange={() => togglePrivilege(targetRole, perm.key)}
                          aria-label={`${ROLE_TITLES[targetRole].label} can ${perm.label}`}
                          className="h-4 w-4 accent-[#16A34A] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Member Role Assignment Table */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <h2 className="text-sm font-semibold text-[#0F172A]">Member & staff role assignments</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Promote clients to coaches, assign gym admins, or keep members scoped to client access.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                <th className="py-3 px-5">Member</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Account Type</th>
                <th className="py-3 px-5 text-right">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {teamMembers.map((member) => {
                const locked = !canManageRoles || Boolean(member.isOwner);
                return (
                  <tr key={member.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3.5 px-5 font-medium text-[#0F172A] whitespace-nowrap">
                      {member.fullName}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#475569]">{member.email}</td>
                    <td className="py-3.5 px-4 text-xs text-[#64748B] whitespace-nowrap">
                      {member.isOwner ? 'Gym Owner' : 'Member account'}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <select
                        value={member.role}
                        disabled={locked || savingUserId === member.id}
                        onChange={(e) => handleRoleChange(member.id, e.target.value as UserRole)}
                        aria-label={`Role for ${member.fullName}`}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] focus:outline-none focus:border-[#16A34A] disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                      >
                        <option value="admin">Admin</option>
                        <option value="coach">Coach</option>
                        <option value="client">Client</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Portal Access Audit Log */}
      {canManageRoles && (
        <section className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
            <h2 className="text-sm font-semibold text-[#0F172A]">Portal access audit log</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Recent server-verified sign-ins and blocked cross-portal attempts.
            </p>
          </div>

          {loadingLogs ? (
            <div className="px-5 py-6 text-xs text-[#64748B]">Loading access logs...</div>
          ) : auditLogs.length === 0 ? (
            <div className="px-5 py-6 text-xs text-[#64748B]">
              No portal verification events recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                    <th className="py-3 px-5">Result</th>
                    <th className="py-3 px-4">Account</th>
                    <th className="py-3 px-4">Registered Portal</th>
                    <th className="py-3 px-4">Attempted Portal</th>
                    <th className="py-3 px-5 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {auditLogs.map((log) => {
                    const denied = log.eventType === 'PORTAL_ACCESS_DENIED';
                    return (
                      <tr key={log.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 font-medium ${
                              denied ? 'text-[#DC2626]' : 'text-[#16A34A]'
                            }`}
                          >
                            {denied ? (
                              <ShieldAlert className="h-3.5 w-3.5" />
                            ) : (
                              <ShieldCheck className="h-3.5 w-3.5" />
                            )}
                            {denied ? 'Blocked' : 'Verified'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#0F172A]">{log.email}</td>
                        <td className="py-3 px-4 capitalize text-[#475569]">
                          {log.registeredPortal}
                        </td>
                        <td className="py-3 px-4 capitalize text-[#475569]">
                          {log.attemptedPortal}
                        </td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Add Staff / Member Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleCreateMember}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h2 className="text-base font-semibold text-[#0F172A]">Add Staff or Member</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Full name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Assigned role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                >
                  <option value="coach">Coach — plans, videos, clients</option>
                  <option value="admin">Admin — full privileges</option>
                  <option value="client">Client — workouts, classes, check-in</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Phone (optional)
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Notes / training goal (optional)
                </label>
                <input
                  value={trainingGoal}
                  onChange={(e) => setTrainingGoal(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                />
              </div>
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#991B1B]">
                  {error}
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 px-4 py-2 text-xs font-medium text-white cursor-pointer"
              >
                {creating ? 'Adding...' : 'Save Account'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
