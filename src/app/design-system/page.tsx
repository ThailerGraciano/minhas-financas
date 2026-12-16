import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DesignSystemShowcase } from "./design-system-showcase";

export const metadata: Metadata = {
  title: "Design System Midnight Aurora | Minhas Finanças",
  description: "Catálogo vivo de tokens, superfícies Liquid Glass, componentes e gráficos Midnight Aurora",
};

export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <DesignSystemShowcase />;
}
