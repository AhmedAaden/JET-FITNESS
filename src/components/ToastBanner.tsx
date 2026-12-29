import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  tone: 'success' | 'error';
  message: string;
}

interface ToastBannerProps {
  toast: ToastItem | null;
  onDismiss: () => void;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  if (!toast) return null;

  const isError = toast.tone === 'error';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-sm transition-all duration-150 ${
        isError
          ? 'border-red-200 bg-white text-[#991B1B]'
          : 'border-emerald-200 bg-white text-[#14532D]'
      }`}
    >
      {isError ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
      )}
      <span className="flex-1 leading-snug text-[#0F172A]">{toast.message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="text-[#64748B] hover:text-[#0F172A] whitespace-nowrap shrink-0"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
