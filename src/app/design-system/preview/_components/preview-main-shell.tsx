"use client";

import { AssistantDrawer } from "@/components/assistant/assistant-drawer";
import { AssistantProvider } from "@/components/assistant/assistant-context";
import { BottomNavigationBar } from "@/components/bottom-navigation-bar";
import { QuickActionListener } from "@/components/quick-action-listener";
import { SidebarLayout } from "@/components/sidebar-layout";
import { SidebarProvider } from "@/components/sidebar-provider";
import { TransactionModalProvider } from "@/components/transaction-modal-provider";
import type { HeaderUserData } from "@/components/navigation";
import type React from "react";

export const PREVIEW_USER: HeaderUserData = {
  id: "preview-user-aurora",
  name: "Thailer Graciano",
  email: "thailer@minhasfinancas.ai",
};

export function PreviewMainShell({ children }: { children: React.ReactNode }) {
  return (
    <AssistantProvider userId={PREVIEW_USER.id}>
      <SidebarProvider>
        <TransactionModalProvider>
          <SidebarLayout user={PREVIEW_USER}>
            <main className="flex-1 relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 md:py-8 pb-28 md:pb-10">
              {children}
              <QuickActionListener />
            </main>
            <AssistantDrawer />
            <BottomNavigationBar />
          </SidebarLayout>
        </TransactionModalProvider>
      </SidebarProvider>
    </AssistantProvider>
  );
}
