import { cn } from "@/lib/utils";
import { useId } from "react";

export type BrandLogoVariant =
  | "icon"
  | "horizontal"
  | "mobile"
  | "stacked"
  | "monochrome"
  | "simplified";

interface BrandLogoProps {
  variant?: BrandLogoVariant;
  className?: string;
  iconSize?: number;
  showSubtitle?: boolean;
}

const TGF_MONOGRAM_PATH =
  "M26.66 23.24 L22.44 24.22 L19.38 25.94 L17.81 27.33 L15.69 29.76 L10.78 37.16 L10.07 38.53 L10.17 39.34 L11.12 39.58 L53.85 39.65 L54.19 39.95 L54.29 40.79 L54.33 60.14 L54.48 60.64 L54.98 61.03 L68.05 61.10 L69.26 60.78 L69.53 60.15 L69.59 59.01 L69.60 45.35 L69.83 43.80 L70.33 42.49 L71.91 40.67 L73.28 39.98 L75.35 39.62 L79.90 39.60 L103.36 39.58 L107.09 38.95 L110.13 37.20 L112.02 35.23 L113.63 32.96 L117.89 24.68 L117.91 23.85 L117.34 23.28 Z M37.59 47.38 L34.32 47.92 L29.77 49.30 L24.89 51.95 L21.48 54.68 L18.45 58.03 L15.73 62.37 L14.24 65.89 L13.08 69.96 L12.67 73.36 L12.85 78.82 L13.81 83.32 L15.10 86.80 L17.15 90.67 L19.22 93.60 L21.72 96.35 L24.91 99.08 L27.67 100.88 L30.52 102.35 L33.97 103.66 L38.50 104.58 L41.64 104.80 L59.85 104.83 L68.05 104.82 L69.13 104.61 L69.45 104.06 L69.56 102.51 L69.59 76.09 L69.53 70.86 L69.07 69.96 L68.05 69.77 L42.77 69.78 L41.98 69.95 L41.56 70.43 L41.57 71.06 L42.46 72.87 L45.35 77.50 L47.36 79.60 L48.61 80.39 L50.29 80.79 L55.74 80.88 L56.27 81.17 L56.44 81.83 L56.32 89.50 L55.95 89.82 L55.30 89.88 L40.95 89.83 L37.03 89.03 L33.82 87.44 L31.52 85.64 L29.89 83.86 L27.95 80.56 L27.03 77.63 L26.83 74.75 L27.04 72.07 L27.74 69.60 L29.01 67.23 L30.37 65.40 L32.14 63.76 L34.06 62.48 L36.48 61.51 L39.81 60.94 L49.83 60.78 L50.77 60.51 L51.02 59.69 L51.05 50.59 L50.82 47.90 L49.34 47.39 Z M84.75 47.38 L80.82 48.42 L78.65 49.68 L76.72 51.39 L74.40 54.76 L73.51 57.06 L73.03 59.06 L73.00 104.28 L73.49 104.72 L74.21 104.83 L82.17 104.68 L83.95 103.94 L85.54 102.35 L86.23 100.74 L86.55 99.09 L86.57 82.47 L86.80 81.03 L99.46 80.89 L101.33 80.58 L103.29 79.55 L105.15 77.32 L106.94 73.86 L107.93 71.24 L108.25 69.95 L108.09 69.42 L106.77 69.06 L87.02 69.04 L86.67 68.76 L86.58 68.12 L86.58 64.71 L86.82 63.32 L87.29 62.42 L87.97 61.73 L88.72 61.33 L89.90 61.10 L105.86 60.98 L108.69 60.13 L110.71 58.50 L112.99 55.09 L115.19 50.01 L115.69 48.48 L115.62 47.76 L115.12 47.38 L114.29 47.27 Z";

interface BrandMonogramProps {
  size: number;
  monochrome?: boolean;
  className?: string;
}

function BrandMonogram({ size, monochrome = false, className }: BrandMonogramProps) {
  const gradientId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      width={size}
      height={size}
      fill="none"
      role="img"
      aria-label="TGF | Minhas Finanças AI"
      className={cn("shrink-0", className)}
    >
      {!monochrome ? (
        <defs>
          <linearGradient id={gradientId} x1="112" y1="18" x2="20" y2="110" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--aurora-lavender, #A78BFA)" />
            <stop offset="52%" stopColor="var(--aurora-periwinkle, #8298FF)" />
            <stop offset="100%" stopColor="var(--aurora-mint, #75D6C0)" />
          </linearGradient>
        </defs>
      ) : null}
      <path d={TGF_MONOGRAM_PATH} fill={monochrome ? "currentColor" : `url(#${gradientId})`} />
    </svg>
  );
}

export function BrandLogo({
  variant = "horizontal",
  className,
  iconSize,
  showSubtitle = true,
}: BrandLogoProps) {
  if (variant === "icon") {
    const size = iconSize ?? 40;
    return (
      <div
        className={cn(
          "surface-glass-elevated relative flex items-center justify-center overflow-hidden rounded-xl border-glass-border-interactive shadow-[var(--shadow-aurora-glow)] select-none shrink-0",
          className,
        )}
        style={{ width: size, height: size }}
      >
        <div className="glass-rim-top" aria-hidden="true" />
        <BrandMonogram size={Math.round(size * 0.72)} />
      </div>
    );
  }

  if (variant === "monochrome") {
    const size = iconSize ?? 36;
    return (
      <div className={cn("relative flex items-center justify-center text-foreground select-none shrink-0", className)}>
        <BrandMonogram size={size} monochrome />
      </div>
    );
  }

  if (variant === "simplified") {
    return (
      <div className={cn("flex items-center gap-3 select-none", className)}>
        <div className="h-8 w-[1.5px] rounded-full bg-gradient-to-b from-aurora-lavender/25 via-aurora-periwinkle/80 to-aurora-mint/25 shrink-0" />
        <div className="flex flex-col justify-center">
          <span className="font-heading text-lg font-bold tracking-[0.26em] text-foreground leading-none">
            TGF
          </span>
          {showSubtitle && (
            <span className="text-[10px] font-semibold tracking-[0.22em] text-text-secondary uppercase mt-1 leading-none whitespace-nowrap">
              Minhas Finanças AI
            </span>
          )}
        </div>
      </div>
    );
  }

  if (variant === "mobile") {
    const size = iconSize ?? 36;
    return (
      <div className={cn("flex items-center gap-2.5 select-none shrink-0", className)}>
        <div
          className="surface-glass-elevated relative flex items-center justify-center overflow-hidden rounded-xl border-glass-border-interactive shadow-[var(--shadow-aurora-glow)] shrink-0"
          style={{ width: size, height: size }}
        >
          <div className="glass-rim-top" aria-hidden="true" />
          <BrandMonogram size={Math.round(size * 0.72)} />
        </div>
        <span className="font-heading text-sm font-bold tracking-[0.22em] text-foreground leading-none">
          TGF
        </span>
      </div>
    );
  }

  if (variant === "stacked") {
    const size = iconSize ?? 68;
    const badgeSize = Math.round(size * 1.15);
    return (
      <div className={cn("flex flex-col items-center justify-center text-center select-none", className)}>
        <div className="relative flex items-center justify-center mb-3.5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-4 rounded-full"
            style={{
              background:
                "radial-gradient(circle, var(--aurora-glow-lavender, rgba(167, 139, 250, 0.14)) 0%, transparent 72%)",
            }}
          />
          <div
            className="surface-glass-elevated relative flex items-center justify-center overflow-hidden rounded-2xl border-glass-border-interactive shadow-[var(--shadow-aurora-glow)]"
            style={{ width: badgeSize, height: badgeSize }}
          >
            <div className="glass-rim-top" aria-hidden="true" />
            <BrandMonogram size={Math.round(size * 0.8)} />
          </div>
        </div>

        <span className="font-heading text-2xl sm:text-[1.75rem] font-bold tracking-[0.34em] pl-[0.34em] text-foreground leading-none">
          TGF
        </span>

        {showSubtitle && (
          <div className="flex items-center justify-center gap-3 mt-2.5 w-full">
            <span className="h-px w-7 sm:w-9 bg-gradient-to-r from-transparent via-aurora-lavender/65 to-aurora-periwinkle/80" />
            <span className="text-[11px] font-semibold tracking-[0.26em] pl-[0.26em] text-text-secondary uppercase whitespace-nowrap">
              Minhas Finanças AI
            </span>
            <span className="h-px w-7 sm:w-9 bg-gradient-to-l from-transparent via-aurora-lavender/65 to-aurora-periwinkle/80" />
          </div>
        )}
      </div>
    );
  }

  // Default: "horizontal" (Sidebar Desktop & Full Header lockup)
  const size = iconSize ?? 40;
  return (
    <div className={cn("flex items-center gap-3 select-none min-w-0", className)}>
      <div
        className="surface-glass-elevated relative flex items-center justify-center overflow-hidden rounded-xl border-glass-border-interactive shadow-[var(--shadow-aurora-glow)] shrink-0"
        style={{ width: size, height: size }}
      >
        <div className="glass-rim-top" aria-hidden="true" />
        <BrandMonogram size={Math.round(size * 0.72)} />
      </div>

      <div className="h-7 w-[1.5px] rounded-full bg-gradient-to-b from-aurora-lavender/20 via-aurora-periwinkle/75 to-aurora-mint/20 shrink-0" />

      <div className="flex flex-col min-w-0 justify-center">
        <span className="font-heading text-base font-bold tracking-[0.26em] text-foreground leading-none truncate">
          TGF
        </span>
        {showSubtitle && (
          <span className="text-[10px] font-semibold tracking-[0.16em] text-text-secondary uppercase mt-1.5 leading-none truncate">
            Minhas Finanças AI
          </span>
        )}
      </div>
    </div>
  );
}
