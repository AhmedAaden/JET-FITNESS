import { useEffect, useState } from 'react';
import { Globe, ImagePlus, Lock, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { CurrencyCode, DefaultLanding, GymDTO } from '../shared/types.ts';
import { BrandMark } from './BrandMark.tsx';

interface ClubSettingsViewProps {
  gym: GymDTO | null;
  onUpdated: (gym: GymDTO) => void;
  onOpenWebsite: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function ClubSettingsView({
  gym,
  onUpdated,
  onOpenWebsite,
  onNotify,
}: ClubSettingsViewProps) {
  const [name, setName] = useState(gym?.name ?? 'JET FITNESS');
  const [city, setCity] = useState(gym?.city ?? 'London');
  const [defaultLanding, setDefaultLanding] = useState<DefaultLanding>(
    gym?.defaultLanding ?? 'website',
  );
  const [currency, setCurrency] = useState<CurrencyCode>(gym?.currency ?? 'GBP');
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    if (!gym) return;
    setName(gym.name);
    setCity(gym.city);
    setDefaultLanding(gym.defaultLanding ?? 'website');
    setCurrency(gym.currency ?? 'GBP');
  }, [gym]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/gym/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          city: city.trim(),
          defaultLanding,
          currency,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { gym?: GymDTO; error?: string };
      if (!res.ok || !payload.gym) {
        throw new Error(payload.error || 'Unable to save club settings.');
      }
      onUpdated(payload.gym);
      onNotify('Club settings saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadLogo = async (file: File) => {
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await authFetch('/api/gym/logo', {
        method: 'POST',
        body: fd,
      });
      const payload = (await res.json().catch(() => ({}))) as { gym?: GymDTO; error?: string };
      if (!res.ok || !payload.gym) {
        throw new Error(payload.error || 'Unable to upload logo.');
      }
      onUpdated(payload.gym);
      onNotify('Brand logo updated across the website and portal.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to upload logo.', 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    setUploadingLogo(true);
    try {
      const res = await authFetch('/api/gym/logo', { method: 'DELETE' });
      const payload = (await res.json().catch(() => ({}))) as { gym?: GymDTO; error?: string };
      if (!res.ok || !payload.gym) {
        throw new Error(payload.error || 'Unable to remove logo.');
      }
      onUpdated(payload.gym);
      onNotify('Reverted to default brand icon.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove logo.', 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">Club Settings</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Manage your brand logo, default visitor landing page, club identity, and currency.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenWebsite}
          className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] px-3.5 py-2 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap"
        >
          <Globe className="h-3.5 w-3.5 text-[#16A34A]" />
          Preview Website
        </button>
      </div>

      {/* Brand Logo Card */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Brand Logo</h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Upload your official PNG, SVG, JPG, or WebP logo (max 2 MB). It appears automatically
            in the sidebar, login portal, and public website.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <div className="flex items-center gap-4">
            <BrandMark name={name || 'JET FITNESS'} logoUrl={gym?.logoUrl} size="lg" />
          </div>

          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] px-3.5 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap">
              <ImagePlus className="h-3.5 w-3.5" />
              {uploadingLogo ? 'Uploading...' : gym?.logoUrl ? 'Replace Logo' : 'Upload Logo'}
              <input
                type="file"
                disabled={uploadingLogo}
                accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void handleUploadLogo(file);
                }}
              />
            </label>

            {gym?.logoUrl && (
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => void handleRemoveLogo()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-red-50 hover:border-red-200 hover:text-[#DC2626] px-3 py-2 text-xs font-medium text-[#475569] cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Default Landing Page + Identity Form */}
      <form
        onSubmit={(e) => void handleSaveSettings(e)}
        className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-6"
      >
        <div className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Default Landing Page</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Choose which screen new visitors see first when opening the main club URL.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDefaultLanding('website')}
              className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                defaultLanding === 'website'
                  ? 'border-[#16A34A] bg-[#F0FDF4]'
                  : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Globe
                  className={`h-4 w-4 ${defaultLanding === 'website' ? 'text-[#16A34A]' : 'text-[#64748B]'}`}
                />
                Public Website
              </div>
              <p className="mt-1 text-xs text-[#475569]">
                Shows About Us, Services, Ads, Memberships, Free Trial form, and a Sign In button.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setDefaultLanding('login')}
              className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                defaultLanding === 'login'
                  ? 'border-[#16A34A] bg-[#F0FDF4]'
                  : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Lock
                  className={`h-4 w-4 ${defaultLanding === 'login' ? 'text-[#16A34A]' : 'text-[#64748B]'}`}
                />
                Role-Based Sign-In Portal
              </div>
              <p className="mt-1 text-xs text-[#475569]">
                Opens directly to the Client, Coach, and Admin login screen with a website link.
              </p>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#E2E8F0] pt-5">
          <div>
            <label className="block text-xs font-medium text-[#0F172A] mb-1">Club name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#0F172A] mb-1">City</label>
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#0F172A] mb-1">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#16A34A]"
            >
              <option value="GBP">GBP (£) — British Pound</option>
              <option value="USD">USD ($) — US Dollar</option>
              <option value="EUR">EUR (€) — Euro</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 px-5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
