import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Calendar, Plus, UserPlus, X } from 'lucide-react';
import type {
  AttendanceLogDTO,
  CurrencyCode,
  GymClassDTO,
  MembershipPlanDTO,
  SubscriptionDTO,
  UserDTO,
} from '../shared/types.ts';
import { formatMoney } from '../lib/currency.ts';

/* ─────────────────────────── CLIENTS VIEW ─────────────────────────── */

interface ClientsViewProps {
  clients: UserDTO[];
  membershipPlans: MembershipPlanDTO[];
  currency?: CurrencyCode;
  canEdit: boolean;
  onAddClient: (payload: {
    fullName: string;
    email: string;
    phone: string;
    trainingGoal: string;
    planId?: number;
  }) => Promise<void>;
  onOpenPlans: () => void;
}

export function ClientsView({
  clients,
  membershipPlans,
  currency = 'GBP',
  canEdit,
  onAddClient,
  onOpenPlans,
}: ClientsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [trainingGoal, setTrainingGoal] = useState('');
  const [planId, setPlanId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onAddClient({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        trainingGoal: trainingGoal.trim(),
        planId: planId ? Number(planId) : undefined,
      });
      setFullName('');
      setEmail('');
      setPhone('');
      setTrainingGoal('');
      setPlanId('');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add client.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">Clients</h1>
          <p className="mt-1 text-sm text-[#475569]">
            <span className="font-mono tabular-nums">{clients.length}</span> registered members ·
            manage training goals and active program assignments
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-4 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add Client
          </button>
        )}
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        {clients.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#64748B]">
            No clients yet. Add your first client to assign workout plans and track attendance.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                  <th className="py-3 px-5">Member</th>
                  <th className="py-3 px-4">Training Goal</th>
                  <th className="py-3 px-4">Assigned Plan</th>
                  <th className="py-3 px-5">Membership</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {clients.map((client) => (
                  <tr key={client.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3.5 px-5 min-w-[200px]">
                      <div className="flex items-center gap-3">
                        {client.avatarUrl ? (
                          <img
                            src={client.avatarUrl}
                            alt={client.fullName}
                            referrerPolicy="no-referrer"
                            className="h-9 w-9 rounded-full object-cover shrink-0 bg-[#F1F5F9]"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-[#F1F5F9] text-[#475569] flex items-center justify-center text-xs font-semibold shrink-0">
                            {client.fullName
                              .split(' ')
                              .map((p) => p[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-[#0F172A] truncate">{client.fullName}</p>
                          <p className="text-xs text-[#64748B] truncate">{client.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#475569] max-w-xs">
                      {client.trainingGoal || 'General fitness'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#0F172A]">
                      {client.activePlanTitle ? (
                        client.activePlanTitle
                      ) : (
                        <button
                          type="button"
                          onClick={onOpenPlans}
                          className="text-[#16A34A] hover:underline cursor-pointer"
                        >
                          Assign a plan
                        </button>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-xs whitespace-nowrap">
                      <span className="font-medium text-[#0F172A]">
                        {client.subscriptionPlan ?? 'None'}
                      </span>
                      <span
                        className={`ml-2 ${
                          client.subscriptionStatus === 'active'
                            ? 'text-[#16A34A]'
                            : client.subscriptionStatus === 'expiring'
                              ? 'text-[#D97706]'
                              : 'text-[#64748B]'
                        }`}
                      >
                        · {client.subscriptionStatus ?? 'inactive'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h2 className="text-base font-semibold text-[#0F172A]">Add Client</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 sm:p-6 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Full name</label>
                <input
                  type="text"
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
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Training goal
                </label>
                <input
                  type="text"
                  value={trainingGoal}
                  onChange={(e) => setTrainingGoal(e.target.value)}
                  placeholder="e.g. Build upper-body strength and squat mobility"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                />
              </div>
              {membershipPlans.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">
                    Membership tier
                  </label>
                  <select
                    value={planId}
                    onChange={(e) => setPlanId(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                  >
                    <option value="">Assign later</option>
                    {membershipPlans.map((tier) => (
                      <option key={tier.id} value={tier.id}>
                        {tier.name} — {formatMoney(tier.priceCents, currency)}/mo
                      </option>
                    ))}
                  </select>
                </div>
              )}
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
                disabled={saving}
                className="rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 px-4 py-2 text-xs font-medium text-white cursor-pointer"
              >
                {saving ? 'Adding...' : 'Save Client'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────── MEMBERSHIPS VIEW ─────────────────────────── */

interface MembershipsViewProps {
  plans: MembershipPlanDTO[];
  subscriptions: SubscriptionDTO[];
  currency?: CurrencyCode;
  canEdit: boolean;
  onUpdateSubscription: (subId: number, action: 'renew' | 'pause' | 'activate') => Promise<void>;
}

export function MembershipsView({
  plans,
  subscriptions,
  currency = 'GBP',
  canEdit,
  onUpdateSubscription,
}: MembershipsViewProps) {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
          Memberships & Billing
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Manage gym tiers, renewal dates, and manual subscription updates.
        </p>
      </div>

      {/* Pricing tiers */}
      {plans.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((tier) => (
            <div
              key={tier.id}
              className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <p className="text-xs text-[#64748B]">{tier.targetAudience || 'Gym membership'}</p>
                <h2 className="mt-1 text-lg font-semibold text-[#0F172A]">{tier.name}</h2>
                <p className="mt-3 text-2xl font-semibold font-mono tabular-nums text-[#0F172A]">
                  {formatMoney(tier.priceCents, currency)}
                  <span className="text-xs font-sans font-normal text-[#64748B]">
                    {' '}
                    / {tier.durationDays} days
                  </span>
                </p>
              </div>
              <div className="pt-3 border-t border-[#E2E8F0] space-y-1.5 text-xs text-[#475569] font-mono tabular-nums">
                <p>
                  {tier.classesPerMonth >= 99 ? 'Unlimited' : tier.classesPerMonth} group classes / mo
                </p>
                <p>{tier.ptSessionsPerMonth} coach sessions / mo</p>
                <p>{tier.videoLibraryAccess ? 'Full form video access' : 'Basic access'}</p>
                <p className="text-[#0F172A] font-medium pt-1">
                  {tier.subscriberCount ?? 0} active members
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Subscriptions Ledger */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <h2 className="text-sm font-semibold text-[#0F172A]">Subscription ledger</h2>
        </div>
        {subscriptions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            No active member subscriptions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                  <th className="py-3 px-5">Member</th>
                  <th className="py-3 px-4">Tier</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Renewal Date</th>
                  <th className="py-3 px-4">Status</th>
                  {canEdit && <th className="py-3 px-5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {subscriptions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3.5 px-5 font-medium text-[#0F172A]">{sub.memberName}</td>
                    <td className="py-3.5 px-4 text-xs text-[#475569]">{sub.planName}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#0F172A]">
                      {formatMoney(sub.priceCents, currency, 2)}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#64748B]">
                      {sub.endDate}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium capitalize">
                      <span
                        className={
                          sub.status === 'active'
                            ? 'text-[#16A34A]'
                            : sub.status === 'expiring'
                              ? 'text-[#D97706]'
                              : sub.status === 'expired'
                                ? 'text-[#DC2626]'
                                : 'text-[#64748B]'
                        }
                      >
                        {sub.status}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => onUpdateSubscription(sub.id, 'renew')}
                          className="text-xs font-medium text-[#16A34A] hover:underline cursor-pointer"
                        >
                          Renew +30d
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSubscription(
                              sub.id,
                              sub.status === 'paused' ? 'activate' : 'pause',
                            )
                          }
                          className="text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                        >
                          {sub.status === 'paused' ? 'Resume' : 'Pause'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── CLASSES VIEW ─────────────────────────── */

interface ClassesViewProps {
  classes: GymClassDTO[];
  canEdit: boolean;
  onToggleBooking: (classId: number) => Promise<void>;
  onCreateClass: (payload: {
    title: string;
    category: string;
    room: string;
    dayLabel: string;
    timeLabel: string;
    durationMin: number;
    capacity: number;
  }) => Promise<void>;
}

export function ClassesView({
  classes,
  canEdit,
  onToggleBooking,
  onCreateClass,
}: ClassesViewProps) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Strength');
  const [room, setRoom] = useState('Studio A');
  const [dayLabel, setDayLabel] = useState('Tuesday');
  const [timeLabel, setTimeLabel] = useState('18:30');
  const [durationMin, setDurationMin] = useState(50);
  const [capacity, setCapacity] = useState(14);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onCreateClass({
        title: title.trim(),
        category,
        room: room.trim(),
        dayLabel,
        timeLabel,
        durationMin,
        capacity,
      });
      setTitle('');
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">Class Schedule</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Live group sessions linked to coach availability and room capacity.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-4 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            New Class
          </button>
        )}
      </div>

      {classes.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-12 text-center">
          <Calendar className="h-8 w-8 mx-auto text-[#94A3B8]" />
          <p className="mt-3 text-sm text-[#64748B]">No classes scheduled yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {classes.map((cls) => (
            <div
              key={cls.id}
              className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <p className="text-xs text-[#64748B]">
                  {cls.dayLabel} · {cls.timeLabel} · {cls.durationMin} min
                </p>
                <h2 className="mt-1 text-base font-semibold text-[#0F172A]">{cls.title}</h2>
                <p className="mt-1 text-xs text-[#475569]">
                  {cls.category} · {cls.room} · {cls.coachName}
                </p>
              </div>
              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
                <span className="text-xs font-mono tabular-nums text-[#475569]">
                  {cls.bookedCount}/{cls.capacity} spots
                </span>
                <button
                  type="button"
                  onClick={() => onToggleBooking(cls.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                    cls.isBookedByMe
                      ? 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]'
                      : 'bg-[#16A34A] hover:bg-[#15803D] text-white'
                  }`}
                >
                  {cls.isBookedByMe ? 'Cancel Spot' : 'Book Slot'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h2 className="text-base font-semibold text-[#0F172A]">Schedule Class</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 sm:p-6 space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">Day</label>
                  <select
                    value={dayLabel}
                    onChange={(e) => setDayLabel(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-sm"
                  >
                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(
                      (d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ),
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">Time</label>
                  <input
                    required
                    value={timeLabel}
                    onChange={(e) => setTimeLabel(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">Room</label>
                  <input
                    required
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="Strength">Strength</option>
                    <option value="Hypertrophy">Hypertrophy</option>
                    <option value="Mobility">Mobility</option>
                    <option value="Conditioning">Conditioning</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={180}
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value) || 45)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0F172A] mb-1">Capacity</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value) || 12)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-4 py-2 text-xs font-medium text-white cursor-pointer"
              >
                {saving ? 'Saving...' : 'Create Class'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────── QR CHECK-IN VIEW ─────────────────────────── */

interface CheckInViewProps {
  currentUser: UserDTO;
  gymName: string;
  logs: AttendanceLogDTO[];
  onCheckIn: (token: string) => Promise<void>;
}

export function CheckInView({ currentUser, gymName, logs, onCheckIn }: CheckInViewProps) {
  const [submitting, setSubmitting] = useState(false);
  const qrToken = `JET-${currentUser.id}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;

  const handleCheckIn = async () => {
    setSubmitting(true);
    try {
      await onCheckIn(qrToken);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">QR Check-In Pass</h1>
        <p className="mt-1 text-sm text-[#475569]">
          Present this daily entry code at the front desk or log a check-in directly.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-7 flex flex-col items-center text-center">
          <div className="p-4 rounded-lg border border-[#E2E8F0] bg-white">
            <QRCodeSVG value={qrToken} size={184} fgColor="#0F172A" bgColor="#FFFFFF" />
          </div>
          <p className="mt-4 text-base font-semibold text-[#0F172A]">{currentUser.fullName}</p>
          <p className="text-xs text-[#64748B] mt-0.5">
            {gymName} · <span className="capitalize">{currentUser.role}</span>
          </p>
          <p className="mt-2 font-mono tabular-nums text-xs text-[#475569]">{qrToken}</p>

          <button
            type="button"
            disabled={submitting}
            onClick={handleCheckIn}
            className="mt-5 w-full rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 px-4 py-2.5 text-xs font-medium text-white cursor-pointer"
          >
            {submitting ? 'Recording check-in...' : 'Record Check-In Now'}
          </button>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
            <h2 className="text-sm font-semibold text-[#0F172A]">Recent attendance</h2>
          </div>
          {logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#64748B]">
              No gym check-ins recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#0F172A] truncate">{log.memberName}</p>
                    <p className="text-xs font-mono tabular-nums text-[#64748B] break-all">
                      {log.checkInToken}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#475569] whitespace-nowrap">
                    {new Date(log.checkedInAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
