import { AmbientLiquidBackground } from "@/components/ambient-liquid-background";
import { BrandLogo } from "@/components/brand-logo";
import { LoadingState } from "@/components/ui/loading-spinner";

export default function Loading() {
  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center bg-background text-foreground px-4">
      <AmbientLiquidBackground />
      <div className="relative z-10 flex flex-col items-center gap-6 w-full max-w-sm">
        <BrandLogo variant="simplified" />
        <LoadingState
          variant="card"
          label="Carregando Minhas Finanças AI"
          description="Preparando seus dados financeiros com segurança"
          className="w-full"
        />
      </div>
    </div>
  );
}
