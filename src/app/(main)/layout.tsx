import { auth } from "@/auth";
import { AssistantProvider } from "@/components/assistant/assistant-context";
import { AssistantDrawer } from "@/components/assistant/assistant-drawer";
import { BottomNavigationBar } from "@/components/bottom-navigation-bar";
import { QuickActionListener } from "@/components/quick-action-listener";
import { SidebarLayout } from "@/components/sidebar-layout";
import { SidebarProvider } from "@/components/sidebar-provider";
import { TransactionModalProvider } from "@/components/transaction-modal-provider";

export default async function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (
    <AssistantProvider userId={session?.user?.id}>
      <SidebarProvider>
        <TransactionModalProvider>
          <SidebarLayout user={session?.user}>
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
