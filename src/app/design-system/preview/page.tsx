import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PreviewIndexClient } from "./_components/preview-index-client";

export const metadata: Metadata = {
  title: "Preview Harness | Midnight Aurora",
  description: "Índice dev-only dos 16 módulos da aplicação com fixtures determinísticas",
};

export default function DesignSystemPreviewIndexPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <PreviewIndexClient />;
}
