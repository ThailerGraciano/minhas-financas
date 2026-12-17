"use client";

import { AssistantChat } from "@/components/assistant/assistant-chat";
import { useAssistant } from "@/components/assistant/assistant-context";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Bot, Maximize2, MessageSquarePlus, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function AssistantDrawer() {
  const {
    conversations,
    activeConversationId,
    isDrawerOpen,
    setIsDrawerOpen,
    createNewConversation,
    selectConversation,
  } = useAssistant();

  const pathname = usePathname();
  // Na página dedicada /assistant (e no seu preview), não exibe o botão flutuante nem o drawer
  if (pathname === "/assistant" || pathname === "/design-system/preview/assistant") {
    return null;
  }

  return (
    <>
      {/* Botão flutuante: canto inferior esquerdo no mobile (oposto ao FAB) e canto inferior direito no desktop */}
      <Button
        type="button"
        variant="glass"
        onClick={() => setIsDrawerOpen(true)}
        className="fixed bottom-20 left-4 md:left-auto md:bottom-6 md:right-6 z-40 h-11 rounded-full px-3.5 sm:px-4 border-glass-border-interactive shadow-[var(--shadow-aurora-glow),var(--shadow-elevation-2)]"
        aria-label="Abrir Assistente Financeiro"
      >
        <Bot className="size-4 text-primary" />
        <span className="hidden sm:inline font-medium text-foreground">Assistente</span>
      </Button>

      <Sheet open={isDrawerOpen} onOpenChange={setIsDrawerOpen}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="w-full sm:max-w-md p-0 gap-0 flex flex-col"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            if (event.currentTarget instanceof HTMLElement) {
              const input = event.currentTarget.querySelector<HTMLInputElement>("input");
              input?.focus();
            }
          }}
        >
          <SheetHeader className="flex flex-row items-center justify-between px-4 py-3 space-y-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex size-8 items-center justify-center rounded-xl bg-primary/15 border border-primary/30 shrink-0">
                <Bot className="size-4 text-primary" />
              </div>
              <SheetTitle className="text-sm font-semibold truncate">Assistente Gemini</SheetTitle>
            </div>
            <SheetDescription className="sr-only">
              Painel lateral do assistente financeiro pessoal conectado aos seus dados reais.
            </SheetDescription>
            <div className="flex items-center gap-1 shrink-0">
              <IconButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={createNewConversation}
                aria-label="Nova conversa"
                tooltip="Nova conversa"
              >
                <MessageSquarePlus className="size-4" />
              </IconButton>
              <IconButton
                variant="ghost"
                size="sm"
                asChild
                aria-label="Abrir em tela cheia"
                tooltip="Abrir em tela cheia"
              >
                <Link href="/assistant" onClick={() => setIsDrawerOpen(false)}>
                  <Maximize2 className="size-4" />
                </Link>
              </IconButton>
              <SheetClose asChild>
                <IconButton type="button" variant="ghost" size="sm" aria-label="Fechar">
                  <X className="size-4" />
                </IconButton>
              </SheetClose>
            </div>
          </SheetHeader>

          {/* Seletor rápido de histórico com Select Midnight Aurora */}
          {conversations.length > 0 && (
            <div className="px-3.5 py-2.5 border-b border-glass-border bg-surface-base/40">
              <Select
                value={activeConversationId ?? undefined}
                onValueChange={selectConversation}
              >
                <SelectTrigger size="sm" className="w-full" aria-label="Selecionar conversa">
                  <SelectValue placeholder="Selecionar conversa" />
                </SelectTrigger>
                <SelectContent>
                  {conversations.map((conv) => (
                    <SelectItem key={conv.id} value={conv.id}>
                      {conv.title} ({conv.messages.length} msgs)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Chat */}
          <div className="flex-1 min-h-0">
            <AssistantChat compact />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
