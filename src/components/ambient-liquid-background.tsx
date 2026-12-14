export function AmbientLiquidBackground() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-black select-none"
    >
      {/* Glow volumétrico ultravioleta via CSS radial-gradient puro (custo zero de CPU/GPU por frame) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 52% 48%, rgba(130, 10, 209, 0.22) 0%, rgba(110, 8, 179, 0.12) 35%, rgba(45, 4, 80, 0.05) 65%, rgba(0, 0, 0, 0) 100%)",
        }}
      />

      {/* Ondas líquidas estáticas em SVG leve (sem loop rAF e sem shadowBlur / feGaussianBlur) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full block"
      >
        <defs>
          <linearGradient id="secWaveGrad" x1="0%" y1="35%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(75, 12, 138, 0.12)" />
            <stop offset="50%" stopColor="rgba(25, 4, 55, 0.06)" />
            <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
          </linearGradient>

          <linearGradient id="mainWaveGrad" x1="0%" y1="35%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(130, 10, 209, 0.20)" />
            <stop offset="30%" stopColor="rgba(90, 8, 150, 0.10)" />
            <stop offset="70%" stopColor="rgba(35, 3, 60, 0.04)" />
            <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
          </linearGradient>

          <linearGradient id="crestGrad" x1="0%" y1="0%" x2="100%" y2="70%">
            <stop offset="0%" stopColor="rgba(130, 10, 209, 0)" />
            <stop offset="20%" stopColor="rgba(147, 51, 234, 0.35)" />
            <stop offset="50%" stopColor="rgba(216, 180, 254, 0.85)" />
            <stop offset="75%" stopColor="rgba(168, 85, 247, 0.45)" />
            <stop offset="100%" stopColor="rgba(130, 10, 209, 0)" />
          </linearGradient>
        </defs>

        {/* Onda secundária de profundidade */}
        <path
          d="M -50 675 C 432 558, 1008 342, 1490 378 L 1490 950 L -50 950 Z"
          fill="url(#secWaveGrad)"
        />

        {/* Onda principal líquida (curva S) */}
        <path
          d="M -60 612 C 504 378, 979 522, 1500 288 L 1500 960 L -60 960 Z"
          fill="url(#mainWaveGrad)"
        />

        {/* Crista iluminada simulada com 3 strokes sem filtro blur */}
        <path
          d="M -60 612 C 504 378, 979 522, 1500 288"
          fill="none"
          stroke="rgba(130, 10, 209, 0.14)"
          strokeWidth="22"
        />
        <path
          d="M -60 612 C 504 378, 979 522, 1500 288"
          fill="none"
          stroke="rgba(147, 51, 234, 0.26)"
          strokeWidth="9"
        />
        <path
          d="M -60 612 C 504 378, 979 522, 1500 288"
          fill="none"
          stroke="url(#crestGrad)"
          strokeWidth="2.2"
        />
      </svg>

      {/* Sutil vinheta de borda para manter o foco no centro */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(0,0,0,0.6)_100%)] pointer-events-none" />
    </div>
  );
}
