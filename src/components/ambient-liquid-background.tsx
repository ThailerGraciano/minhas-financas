export function AmbientLiquidBackground() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-background select-none"
    >
      {/* Iluminação ambiente superior-esquerda em Lavanda discreta */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 68% 54% at 18% 12%, var(--aurora-glow-lavender, rgba(167, 139, 250, 0.085)) 0%, transparent 72%)",
        }}
      />

      {/* Iluminação ambiente superior-direita em Periwinkle suave */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 64% 52% at 84% 22%, var(--aurora-glow-periwinkle, rgba(130, 152, 255, 0.08)) 0%, transparent 74%)",
        }}
      />

      {/* Neblina inferior muito discreta em Mint para profundidade atmosférica */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 60% 45% at 52% 94%, var(--aurora-glow-mint, rgba(117, 214, 192, 0.04)) 0%, transparent 75%)",
        }}
      />

      {/* Vinheta sutil de borda preservando o foco nos dados */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 42%, rgba(8, 9, 13, 0.72) 100%)",
        }}
      />
    </div>
  );
}
