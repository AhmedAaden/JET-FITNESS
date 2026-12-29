import { useMemo, useState } from 'react';
import { Inbox, Mail, Phone, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { ClubLeadDTO, LeadStatus } from '../shared/types.ts';

interface LeadsViewProps {
  leads: ClubLeadDTO[];
  onRefresh: () => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

const STATUS_TABS: Array<{ value: 'all' | LeadStatus; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'converted', label: 'Converted' },
  { value: 'archived', label: 'Archived' },
];

export function LeadsView({ leads, onRefresh, onNotify }: LeadsViewProps) {
  const [filter, setFilter] = useState<'all' | LeadStatus>('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const visibleLeads = useMemo(() => {
    if (filter === 'all') return leads;
    return leads.filter((l) => l.status === filter);
  }, [leads, filter]);

  const newCount = leads.filter((l) => l.status === 'new').length;

  const handleStatusChange = async (leadId: number, status: LeadStatus) => {
    setBusyId(leadId);
    try {
      const res = await authFetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Unable to update lead.');
      onNotify(`Lead marked as ${status}.`);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update lead.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (leadId: number) => {
    setBusyId(leadId);
    try {
      const res = await authFetch(`/api/leads/${leadId}`, { method: 'DELETE' });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Unable to delete lead.');
      setConfirmDeleteId(null);
      onNotify('Inquiry removed.');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete lead.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">Trial Leads</h1>
          <p className="mt-1 text-sm text-[#475569]">
            <span className="font-mono tabular-nums">{leads.length}</span> website inquiries ·{' '}
            <span className="font-mono tabular-nums text-[#16A34A]">{newCount}</span> new awaiting follow-up
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white p-1">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFilter(tab.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab.value
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        {visibleLeads.length === 0 ? (
          <div className="p-12 text-center">
            <Inbox className="h-8 w-8 mx-auto text-[#94A3B8]" />
            <p className="mt-3 text-sm font-medium text-[#0F172A]">No trial inquiries yet</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Submissions from the Free Trial form on the public website appear here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {visibleLeads.map((lead) => (
              <div
                key={lead.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#0F172A]">{lead.fullName}</h3>
                    <span className="text-xs text-[#64748B]">· {lead.interest}</span>
                    <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                      · {new Date(lead.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569]">
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-[#64748B]" />
                      {lead.email}
                    </span>
                    {lead.phone ? (
                      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <Phone className="h-3.5 w-3.5 text-[#64748B]" />
                        {lead.phone}
                      </span>
                    ) : null}
                  </div>

                  {lead.message ? (
                    <p className="text-xs text-[#334155] leading-relaxed max-w-2xl">
                      {lead.message}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label="Lead status"
                    disabled={busyId === lead.id}
                    value={lead.status}
                    onChange={(e) => void handleStatusChange(lead.id, e.target.value as LeadStatus)}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] focus:outline-none focus:border-[#16A34A]"
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="converted">Converted</option>
                    <option value="archived">Archived</option>
                  </select>

                  {confirmDeleteId === lead.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busyId === lead.id}
                        onClick={() => void handleDelete(lead.id)}
                        className="rounded-lg bg-[#DC2626] px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs text-[#475569] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(lead.id)}
                      aria-label="Delete inquiry"
                      className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#64748B] hover:border-red-200 hover:bg-red-50 hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
