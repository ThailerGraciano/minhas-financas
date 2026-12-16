export function InteractiveBackground() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 z-0 overflow-hidden bg-background pointer-events-none select-none"
    >
      {/* Iluminação ambiente Midnight Aurora (Lavanda e Periwinkle de baixa opacidade) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 28% 24%, var(--aurora-glow-lavender, rgba(167, 139, 250, 0.09)) 0%, transparent 62%)",
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 74% 72%, var(--aurora-glow-periwinkle, rgba(130, 152, 255, 0.085)) 0%, transparent 64%)",
        }}
      />
      <div className="absolute inset-0 bg-grid-pattern opacity-25 pointer-events-none" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at center, transparent 15%, var(--background) 100%)",
        }}
      />
    </div>
  );
}
