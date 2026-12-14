export function InteractiveBackground() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 z-0 overflow-hidden bg-[#0B0B10] pointer-events-none select-none"
    >
      {/* Reflexos laranja e âmbar via CSS radial-gradient puro (sem loop rAF ou mousemove) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 62% 38%, rgba(255, 107, 0, 0.16) 0%, transparent 65%)",
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 36% 64%, rgba(255, 191, 0, 0.10) 0%, transparent 65%)",
        }}
      />
      <div className="absolute inset-0 bg-grid-pattern opacity-30 pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,#0B0B10_100%)] opacity-80 pointer-events-none" />
    </div>
  );
}
