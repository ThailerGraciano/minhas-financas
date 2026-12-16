import { type AccentColorConfig } from "@/components/transaction-theme";
import React from "react";

export interface AmbientGlowProps {
  accent: AccentColorConfig;
}

export const AmbientGlow = React.memo(function AmbientGlow({
  accent,
}: AmbientGlowProps) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Dynamic upper diffuse glow via pure radial-gradient (zero filter: blur) */}
      <div
        className="absolute -top-[20%] left-1/2 -translate-x-1/2 w-[920px] h-[560px] rounded-full opacity-65 pointer-events-none"
        style={{
          background: `radial-gradient(ellipse at center, ${accent.glow} 0%, transparent 70%)`,
        }}
      />
      {/* Periwinkle depth glow on the right via pure radial-gradient */}
      <div
        className="absolute top-[20%] right-[2%] w-[680px] h-[500px] rounded-full pointer-events-none opacity-60"
        style={{
          background:
            "radial-gradient(ellipse at center, var(--aurora-glow-periwinkle, rgba(130, 152, 255, 0.08)) 0%, transparent 72%)",
        }}
      />
      {/* Deep Midnight Aurora ambient vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 36%, color-mix(in srgb, var(--background) 86%, transparent) 100%)",
        }}
      />
    </div>
  );
});
