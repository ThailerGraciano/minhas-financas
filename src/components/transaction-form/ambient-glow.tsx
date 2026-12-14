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
        className="absolute -top-[20%] left-1/2 -translate-x-1/2 w-[920px] h-[560px] rounded-full opacity-75 pointer-events-none"
        style={{
          background: `radial-gradient(ellipse at center, ${accent.glow} 0%, transparent 70%)`,
        }}
      />
      {/* Electric blue depth glow on the right via pure radial-gradient */}
      <div
        className="absolute top-[20%] right-[2%] w-[680px] h-[500px] rounded-full pointer-events-none opacity-45"
        style={{
          background: "radial-gradient(ellipse at center, rgba(99, 155, 255, 0.16) 0%, transparent 70%)",
        }}
      />
      {/* Deep midnight ambient vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(11,18,32,0.85)_100%)]" />
    </div>
  );
});
