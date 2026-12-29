import { useMemo, useState } from 'react';
import { ClipboardList, Edit3, Plus, Search, Sparkles, Trash2, UserPlus, X } from 'lucide-react';
import type { UserDTO, WorkoutPlanDTO } from '../shared/types.ts';

interface PlansAndAssignViewProps {
  plans: WorkoutPlanDTO[];
  clients: UserDTO[];
  loading: boolean;
  canEdit: boolean;
  onNewPlan: () => void;
  onOpenAiPlanner?: () => void;
  onEditPlan: (planId: number) => void;
  onDeletePlan: (planId: number) => Promise<void>;
  onAssignPlan: (payload: {
    planId: number;
    clientIds: number[];
    startDate: string;
    welcomeNote: string;
  }) => Promise<void>;
}

const GOAL_FILTERS = ['All', 'Fat Loss', 'Strength', 'Hypertrophy', 'Mobility', 'Conditioning'];

export function PlansAndAssignView({
  plans,
  clients,
  loading,
  canEdit,
  onNewPlan,
  onOpenAiPlanner,
  onEditPlan,
  onDeletePlan,
  onAssignPlan,
}: PlansAndAssignViewProps) {
  const [query, setQuery] = useState('');
  const [goalFilter, setGoalFilter] = useState('All');
  const [assignTarget, setAssignTarget] = useState<WorkoutPlanDTO | null>(null);
  const [selectedClientIds, setSelectedClientIds] = useState<number[]>([]);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [welcomeNote, setWelcomeNote] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return plans.filter((p) => {
      const matchGoal = goalFilter === 'All' || p.goal === goalFilter;
      const matchQuery =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.goal.toLowerCase().includes(q);
      return matchGoal && matchQuery;
    });
  }, [plans, query, goalFilter]);

  const openAssignModal = (plan: WorkoutPlanDTO) => {
    setAssignTarget(plan);
    setSelectedClientIds([]);
    setStartDate(new Date().toISOString().slice(0, 10));
    setWelcomeNote('Review each attached form video before your first working set.');
    setAssignError(null);
  };

  const toggleClient = (id: number) => {
    setSelectedClientIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleConfirmAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    if (selectedClientIds.length === 0) {
      setAssignError('Select at least one client.');
      return;
    }
    setAssigning(true);
    setAssignError(null);
    try {
      await onAssignPlan({
        planId: assignTarget.id,
        clientIds: selectedClientIds,
        startDate,
        welcomeNote: welcomeNote.trim(),
      });
      setAssignTarget(null);
    } catch (err) {
      setAssignError(err instanceof Error ? err.message : 'Unable to assign workout plan.');
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">Workout Plans</h1>
          <p className="mt-1 text-sm text-[#475569]">
            <span className="font-mono tabular-nums">{plans.length}</span> programs ·{' '}
            <span className="font-mono tabular-nums">
              {plans.filter((p) => p.status === 'published').length}
            </span>{' '}
            published for client assignment
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && onOpenAiPlanner && (
            <button
              type="button"
              onClick={onOpenAiPlanner}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#16A34A] hover:text-[#16A34A] px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#16A34A]" />
              AI Plan Studio
            </button>
          )}
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search workout plans..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        {GOAL_FILTERS.map((goal) => (
          <button
            key={goal}
            type="button"
            onClick={() => setGoalFilter(goal)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              goalFilter === goal
                ? 'bg-[#0F172A] text-white'
                : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {goal}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0]">
          {[1, 2, 3].map((n) => (
            <div key={n} className="p-5 flex items-center justify-between gap-4">
              <div className="space-y-2 flex-1">
                <div className="h-3 w-40 bg-[#F1F5F9] rounded animate-pulse" />
                <div className="h-5 w-64 bg-[#F1F5F9] rounded animate-pulse" />
              </div>
              <div className="h-8 w-28 bg-[#F1F5F9] rounded animate-pulse" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-12 text-center">
          <ClipboardList className="h-8 w-8 mx-auto text-[#94A3B8]" />
          <h3 className="mt-3 text-base font-semibold text-[#0F172A]">
            {plans.length === 0 ? 'Create your first workout plan' : 'No matching plans found'}
          </h3>
          <p className="mt-1 text-sm text-[#64748B] max-w-md mx-auto">
            Assemble multi-day routines, link demonstration videos from your library, and assign
            them directly to clients.
          </p>
          {canEdit && plans.length === 0 && (
            <button
              type="button"
              onClick={onNewPlan}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-4 py-2 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              New Workout Plan
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                  <th className="py-3 px-5">Plan</th>
                  <th className="py-3 px-4">Structure</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Assigned</th>
                  {canEdit && <th className="py-3 px-5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filtered.map((plan) => (
                  <tr key={plan.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-4 px-5 min-w-[260px]">
                      <p className="font-semibold text-[#0F172A]">{plan.title}</p>
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        {plan.goal} · {plan.difficulty} · {plan.durationWeeks} weeks
                      </p>
                    </td>
                    <td className="py-4 px-4 font-mono tabular-nums text-xs text-[#475569] whitespace-nowrap">
                      {plan.dayCount} days · {plan.exerciseCount} exercises
                    </td>
                    <td className="py-4 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          plan.status === 'published' ? 'text-[#16A34A]' : 'text-[#D97706]'
                        }
                      >
                        {plan.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums text-xs text-[#0F172A] whitespace-nowrap">
                      {plan.assignmentCount}
                    </td>
                    {canEdit && (
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openAssignModal(plan)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-3 py-1.5 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Assign
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditPlan(plan.id)}
                            aria-label={`Edit ${plan.title}`}
                            className="rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] p-1.5 text-[#475569] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          {confirmDeleteId === plan.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeletePlan(plan.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-lg bg-[#DC2626] px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(plan.id)}
                              aria-label={`Delete ${plan.title}`}
                              className="rounded-lg border border-[#E2E8F0] bg-white hover:bg-red-50 hover:text-[#DC2626] p-1.5 text-[#64748B] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Assign Plan Dialog */}
      {assignTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setAssignTarget(null)}
        >
          <form
            onSubmit={handleConfirmAssign}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">Assign Workout Plan</h3>
                <p className="text-xs text-[#64748B] mt-0.5">{assignTarget.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="p-1.5 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-2">
                  Select clients ({selectedClientIds.length} chosen)
                </label>
                {clients.length === 0 ? (
                  <p className="text-xs text-[#64748B] border border-[#E2E8F0] rounded-lg p-3">
                    No clients in your roster yet. Add a client from the Clients view first.
                  </p>
                ) : (
                  <div className="max-h-52 overflow-y-auto divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                    {clients.map((client) => {
                      const checked = selectedClientIds.includes(client.id);
                      return (
                        <label
                          key={client.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer hover:bg-[#F8FAFC]"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#0F172A] truncate">
                              {client.fullName}
                            </p>
                            <p className="text-xs text-[#64748B] truncate">
                              {client.trainingGoal || client.email}
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleClient(client.id)}
                            className="h-4 w-4 accent-[#16A34A] shrink-0"
                          />
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">Start date</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-[#16A34A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Welcome note to client
                </label>
                <textarea
                  rows={2}
                  value={welcomeNote}
                  onChange={(e) => setWelcomeNote(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
                />
              </div>

              {assignError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#991B1B]">
                  {assignError}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={assigning || clients.length === 0}
                className="rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 px-4 py-2 text-xs font-medium text-white cursor-pointer"
              >
                {assigning ? 'Assigning...' : 'Assign Plan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
