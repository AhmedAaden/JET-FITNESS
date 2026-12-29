import { useMemo, useState } from 'react';
import {
  ExternalLink,
  ImagePlus,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { AdPlacement, GymAdDTO } from '../shared/types.ts';

interface AdsManagerViewProps {
  ads: GymAdDTO[];
  onRefresh: () => Promise<void>;
  onOpenWebsite: () => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

const PRESET_BANNERS = [
  {
    label: 'Recovery Gear',
    url: '/src/assets/images/ad_banner_recovery_gear_1798275361519.jpg',
  },
  {
    label: 'Nutrition Packs',
    url: '/src/assets/images/ad_banner_nutrition_bar_1798275363496.jpg',
  },
  {
    label: 'Overhead Strength',
    url: '/src/assets/images/thumb_overhead_press_1798273400697.jpg',
  },
  {
    label: 'Squat Rack',
    url: '/src/assets/images/thumb_barbell_squat_1798273398940.jpg',
  },
];

const PLACEMENT_LABELS = new Map<AdPlacement, string>([
  ['hero', 'Hero Banner'],
  ['website_grid', 'Website Grid'],
  ['client_player', 'Client Player Strip'],
]);

const CATEGORIES = [
  'Gear Offer',
  'Supplement Partner',
  'PT Promo',
  'Challenge',
  'Event',
  'Promotion',
];

interface AdFormState {
  title: string;
  advertiser: string;
  category: string;
  placement: AdPlacement;
  summary: string;
  promoCode: string;
  ctaLabel: string;
  ctaUrl: string;
  validUntil: string;
  status: 'active' | 'paused';
  imageUrl: string;
}

const EMPTY_FORM: AdFormState = {
  title: '',
  advertiser: '',
  category: 'Gear Offer',
  placement: 'website_grid',
  summary: '',
  promoCode: '',
  ctaLabel: 'Claim Offer',
  ctaUrl: '',
  validUntil: '',
  status: 'active',
  imageUrl: PRESET_BANNERS[0].url,
};

export function AdsManagerView({
  ads,
  onRefresh,
  onOpenWebsite,
  onNotify,
}: AdsManagerViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<GymAdDTO | null>(null);
  const [form, setForm] = useState<AdFormState>(EMPTY_FORM);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const stats = useMemo(() => {
    const activeCount = ads.filter((a) => a.status === 'active').length;
    const totalClicks = ads.reduce((sum, a) => sum + (a.clicksCount || 0), 0);
    const heroCount = ads.filter((a) => a.placement === 'hero' && a.status === 'active').length;
    const playerCount = ads.filter(
      (a) => a.placement === 'client_player' && a.status === 'active',
    ).length;
    return { activeCount, totalClicks, heroCount, playerCount };
  }, [ads]);

  const openCreateModal = () => {
    setEditingAd(null);
    setForm(EMPTY_FORM);
    setBannerFile(null);
    setModalOpen(true);
  };

  const openEditModal = (ad: GymAdDTO) => {
    setEditingAd(ad);
    setForm({
      title: ad.title,
      advertiser: ad.advertiser,
      category: ad.category,
      placement: ad.placement,
      summary: ad.summary,
      promoCode: ad.promoCode,
      ctaLabel: ad.ctaLabel,
      ctaUrl: ad.ctaUrl,
      validUntil: ad.validUntil,
      status: ad.status,
      imageUrl: ad.imageUrl.startsWith('/api/') ? '' : ad.imageUrl,
    });
    setBannerFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 2) {
      onNotify('error', 'Enter a headline of at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', form.title.trim());
      fd.append('advertiser', form.advertiser.trim() || 'Gym Partner');
      fd.append('category', form.category);
      fd.append('placement', form.placement);
      fd.append('summary', form.summary.trim());
      fd.append('promoCode', form.promoCode.trim().toUpperCase());
      fd.append('ctaLabel', form.ctaLabel.trim() || 'Claim Offer');
      fd.append('ctaUrl', form.ctaUrl.trim());
      fd.append('validUntil', form.validUntil);
      fd.append('status', form.status);
      if (bannerFile) {
        fd.append('banner', bannerFile);
      } else if (form.imageUrl) {
        fd.append('imageUrl', form.imageUrl);
      }

      const url = editingAd ? `/api/ads/${editingAd.id}` : '/api/ads';
      const method = editingAd ? 'PATCH' : 'POST';
      const res = await authFetch(url, { method, body: fd });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || 'Could not save promotion.');
      }
      onNotify('success', editingAd ? 'Ad updated.' : 'Ad published to client website.');
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to save ad.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (ad: GymAdDTO) => {
    setBusyId(ad.id);
    try {
      const nextStatus = ad.status === 'active' ? 'paused' : 'active';
      const res = await authFetch(`/api/ads/${ad.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Unable to change ad status.');
      onNotify('success', nextStatus === 'active' ? 'Ad activated.' : 'Ad paused.');
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update ad.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    try {
      const res = await authFetch(`/api/ads/${id}`, { method: 'DELETE' });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Unable to delete ad.');
      setConfirmDeleteId(null);
      onNotify('success', 'Ad removed.');
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to delete ad.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-[#0F172A]">
            Ads & Promotions
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Publish partner deals and gym announcements shown on the public website and client workout view.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenWebsite}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-sm font-medium text-[#0F172A] transition hover:bg-[#F8FAFC]"
          >
            <ExternalLink className="h-4 w-4 text-[#64748B]" />
            Open Public Website
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#16A34A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#15803D]"
          >
            <Plus className="h-4 w-4" />
            New Ad
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 min-[390px]:grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
          <p className="text-xs font-medium text-[#64748B]">Active Ads</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
            {stats.activeCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
          <p className="text-xs font-medium text-[#64748B]">Total Ad Clicks</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
            {stats.totalClicks}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
          <p className="text-xs font-medium text-[#64748B]">Hero Spotlights</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
            {stats.heroCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
          <p className="text-xs font-medium text-[#64748B]">In-Player Offers</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
            {stats.playerCount}
          </p>
        </div>
      </div>

      {/* Ads List */}
      {ads.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-10 text-center">
          <p className="text-sm font-medium text-[#0F172A]">No promotions published yet.</p>
          <p className="mt-1 text-sm text-[#64748B]">
            Create your first offer to populate the client-facing website.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#15803D]"
          >
            <Plus className="h-4 w-4" />
            Create First Ad
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#FFFFFF]">
          <div className="divide-y divide-[#E2E8F0]">
            {ads.map((ad) => (
              <div
                key={ad.id}
                className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="h-16 w-28 shrink-0 overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F1F5F9]">
                    {ad.imageUrl && (
                      <img
                        src={ad.imageUrl}
                        alt={ad.title}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h3 className="truncate font-display text-sm font-bold text-[#0F172A]">
                        {ad.title}
                      </h3>
                      <span
                        className={`text-xs font-medium ${
                          ad.status === 'active' ? 'text-[#16A34A]' : 'text-[#D97706]'
                        }`}
                      >
                        · {ad.status === 'active' ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {ad.advertiser} · {ad.category} · {PLACEMENT_LABELS.get(ad.placement) ?? ad.placement}
                    </p>
                    <p className="mt-1 font-mono text-xs text-[#475569] tabular-nums">
                      {ad.promoCode ? `Code: ${ad.promoCode} · ` : ''}
                      {ad.clicksCount} clicks
                      {ad.validUntil ? ` · Ends ${ad.validUntil}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === ad.id}
                    onClick={() => void handleToggleStatus(ad)}
                    title={ad.status === 'active' ? 'Pause ad' : 'Activate ad'}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:opacity-50"
                  >
                    {ad.status === 'active' ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        Resume
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(ad)}
                    title="Edit ad"
                    className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>

                  {confirmDeleteId === ad.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busyId === ad.id}
                        onClick={() => void handleDelete(ad.id)}
                        className="rounded-lg bg-[#DC2626] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-xs text-[#475569] hover:bg-[#F8FAFC]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(ad.id)}
                      title="Delete ad"
                      className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#64748B] transition hover:border-red-200 hover:bg-red-50 hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                {editingAd ? 'Edit Promotion' : 'Publish New Ad'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A]">
                  Ad Headline
                </label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. 20% Off Protein Refuel Packs"
                  className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#16A34A] focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Advertiser / Brand
                  </label>
                  <input
                    value={form.advertiser}
                    onChange={(e) => setForm({ ...form, advertiser: e.target.value })}
                    placeholder="e.g. Northwind Nutrition"
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#16A34A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#16A34A] focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Placement
                  </label>
                  <select
                    value={form.placement}
                    onChange={(e) =>
                      setForm({ ...form, placement: e.target.value as AdPlacement })
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#16A34A] focus:outline-none"
                  >
                    <option value="hero">Hero Banner (top of website)</option>
                    <option value="website_grid">Website Offers Grid</option>
                    <option value="client_player">Client Player Strip + Website</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as 'active' | 'paused' })
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#16A34A] focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A]">
                  Offer Description
                </label>
                <textarea
                  rows={3}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  placeholder="Describe the promotion and how clients redeem it."
                  className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#16A34A] focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Promo Code (optional)
                  </label>
                  <input
                    value={form.promoCode}
                    onChange={(e) => setForm({ ...form, promoCode: e.target.value })}
                    placeholder="e.g. SAVE20"
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono text-sm uppercase focus:border-[#16A34A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Valid Until (optional)
                  </label>
                  <input
                    type="date"
                    value={form.validUntil}
                    onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono text-sm focus:border-[#16A34A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Button Label
                  </label>
                  <input
                    value={form.ctaLabel}
                    onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                    placeholder="Claim Offer"
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#16A34A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    External Link (optional)
                  </label>
                  <input
                    value={form.ctaUrl}
                    onChange={(e) => setForm({ ...form, ctaUrl: e.target.value })}
                    placeholder="https://partner.example.com"
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#16A34A] focus:outline-none"
                  />
                </div>
              </div>

              {/* Banner upload or preset */}
              <div className="space-y-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#0F172A]">
                    Banner Image
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]">
                    <ImagePlus className="h-3.5 w-3.5 text-[#16A34A]" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        setBannerFile(file);
                      }}
                    />
                  </label>
                </div>

                {bannerFile ? (
                  <p className="text-xs text-[#16A34A]">
                    Selected file: {bannerFile.name}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {PRESET_BANNERS.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setForm({ ...form, imageUrl: preset.url })}
                        className={`overflow-hidden rounded-lg border-2 text-left transition ${
                          form.imageUrl === preset.url
                            ? 'border-[#16A34A]'
                            : 'border-transparent hover:border-[#CBD5E1]'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="h-12 w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#16A34A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingAd ? 'Save Changes' : 'Publish Ad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
