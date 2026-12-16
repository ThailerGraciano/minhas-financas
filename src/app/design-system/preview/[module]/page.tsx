import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PreviewModuleRenderer } from "../_components/preview-module-renderer";
import { getPreviewModuleMeta, isPreviewModuleId } from "../_components/preview-module-registry";

export async function generateMetadata(props: {
  params: Promise<{ module: string }>;
}): Promise<Metadata> {
  const { module } = await props.params;
  if (!isPreviewModuleId(module)) {
    return { title: "Preview não encontrado | Midnight Aurora" };
  }
  const meta = getPreviewModuleMeta(module);
  return {
    title: `Preview: ${meta.title} | Midnight Aurora`,
    description: meta.subtitle,
  };
}

export default async function DesignSystemModulePreviewPage(props: {
  params: Promise<{ module: string }>;
}) {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const { module } = await props.params;
  if (!isPreviewModuleId(module)) {
    notFound();
  }

  return <PreviewModuleRenderer moduleId={module} />;
}
