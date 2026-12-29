import { Dumbbell } from 'lucide-react';

interface BrandMarkProps {
  name: string;
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandMark({ name, logoUrl, size = 'md' }: BrandMarkProps) {
  const boxSize =
    size === 'lg' ? 'h-16 w-16' : size === 'sm' ? 'h-9 w-9' : 'h-11 w-11';
  const fallbackBox =
    size === 'lg' ? 'h-12 w-12' : size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const iconSize =
    size === 'lg' ? 'h-6 w-6' : size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const textSize =
    size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-sm' : 'text-base';

  return (
    <span className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
      {logoUrl ? (
        <span className={`flex ${boxSize} items-center justify-center overflow-hidden rounded-lg bg-white shrink-0`}>
          <img
            src={logoUrl}
            alt={`${name} logo`}
            className="h-full w-full object-contain mix-blend-multiply scale-110"
          />
        </span>
      ) : (
        <span
          className={`flex ${fallbackBox} items-center justify-center rounded-lg bg-[#0F172A] text-white shrink-0`}
        >
          <Dumbbell className={iconSize} />
        </span>
      )}
      <span
        className={`font-display ${textSize} font-bold tracking-[0.04em] text-[#0F172A]`}
      >
        {name}
      </span>
    </span>
  );
}
