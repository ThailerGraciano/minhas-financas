import { getWidgetFullData } from "@/app/actions/widget";
import { auth } from "@/auth";
import { LoadingState } from "@/components/ui/loading-spinner";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { WidgetClientPage } from "./widget-client-page";

export const metadata: Metadata = {
  title: "Widget Rápido | Minhas Finanças AI",
  description: "Acesso rápido a transações e gráficos para tela inicial do Android.",
};

export default async function WidgetPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login?callbackUrl=/widget");
  }

  const initialData = await getWidgetFullData();

  return (
    <Suspense fallback={<LoadingState variant="fullscreen" className="min-h-dvh bg-background" />}>
      <WidgetClientPage initialData={initialData} />
    </Suspense>
  );
}
