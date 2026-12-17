"use client";

import { updateClosingDay } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { CalendarClock, CheckCircle2, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export function SettingsForm({ initialClosingDay }: { initialClosingDay: number }) {
  const [isPending, setIsPending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsPending(true);
    setFeedback(null);

    const formData = new FormData(e.currentTarget);
    const closingDay = Number(formData.get("closingDay"));

    const result = await updateClosingDay(closingDay);

    if (result.success) {
      setFeedback({ type: "success", text: "Configurações salvas com sucesso!" });
      toast.success("Configurações salvas com sucesso!");
    } else {
      setFeedback({ type: "error", text: "Erro ao salvar as configurações." });
      toast.error("Erro ao salvar as configurações.");
    }

    setIsPending(false);
  };

  return (
    <div className="space-y-6">
      <Card variant="glass" className="w-full max-w-xl">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
              <CalendarClock className="size-4" />
            </div>
            <div className="space-y-0.5">
              <CardTitle>Preferências de Competência</CardTitle>
              <CardDescription>
                Defina como o ciclo financeiro mensal é calculado em toda a plataforma.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4 pb-5">
            <div className="surface-base rounded-2xl p-4 space-y-2.5">
              <Label htmlFor="closingDay" className="text-field-label">
                Dia de Fechamento do Mês
              </Label>
              <Input
                id="closingDay"
                name="closingDay"
                type="number"
                min="1"
                max="31"
                defaultValue={initialClosingDay}
                required
                disabled={isPending}
                className="tabular-financial max-w-[160px]"
              />
              <p className="text-helper text-text-secondary leading-relaxed">
                Usado para calcular os totais mensais baseados em quando o seu mês contábil &quot;vira&quot;
                (ex.: dia 25 para ciclos de 26 a 25).
              </p>
            </div>

            {feedback && (
              <div
                role="status"
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium",
                  feedback.type === "error"
                    ? "border-expense-border bg-expense-soft text-expense"
                    : "border-income-border bg-income-soft text-income",
                )}
              >
                {feedback.type === "error" ? (
                  <XCircle className="size-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="size-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}
          </CardContent>

          <CardFooter className="justify-end">
            <Button type="submit" isLoading={isPending} disabled={isPending} className="w-full sm:w-auto">
              {isPending ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
