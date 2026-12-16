"use client";

import { AssistantChat } from "@/components/assistant/assistant-chat";
import { useAssistant } from "@/components/assistant/assistant-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { IconButton } from "@/components/ui/icon-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { Bot, MessageSquare, MessageSquarePlus, Trash2 } from "lucide-react";

export default function AssistantPage() {
  const {
    conversations,
    activeConversationId,
    createNewConversation,
    selectConversation,
    deleteConversation,
  } = useAssistant();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/14 text-primary shadow-[var(--shadow-aurora-glow)]">
            <Bot className="size-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-page-title text-foreground truncate">Assistente Financeiro</h1>
            <p className="text-subtitle truncate">Conectado aos seus dados reais via Gemini</p>
          </div>
        </div>

        <Button
          type="button"
          variant="default"
          size="sm"
          onClick={createNewConversation}
          className="w-full sm:w-auto"
        >
          <MessageSquarePlus className="size-4" />
          Nova conversa
        </Button>
      </div>

      <GlassCard
        level="glass"
        padding="none"
        className="flex flex-col h-[calc(100dvh-15.5rem)] min-h-[420px] md:h-[calc(100dvh-13.5rem)]"
      >
        {/* Corpo: Sidebar de histórico + Chat */}
        <div className="flex flex-1 min-h-0">
          {/* Lista de conversas (desktop) */}
          <aside className="hidden md:flex w-68 flex-col border-r border-glass-border bg-surface/65 shrink-0">
            <div className="flex items-center justify-between gap-2 px-3.5 py-3 border-b border-border/60">
              <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Histórico
              </span>
              <Badge variant="secondary" className="h-5 px-2 text-xs tabular-financial">
                {conversations.length}
              </Badge>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1" role="list">
              {conversations.length === 0 ? (
                <p className="text-xs text-text-muted px-2 py-6 text-center">
                  Nenhuma conversa ainda.
                </p>
              ) : (
                conversations.map((conv) => {
                  const isActive = conv.id === activeConversationId;
                  return (
                    <div
                      key={conv.id}
                      role="listitem"
                      className={cn(
                        "group flex items-center justify-between gap-1.5 rounded-xl border px-2 py-1.5 text-xs transition-[background-color,border-color,color] duration-180",
                        isActive
                          ? "bg-primary/14 text-foreground border-glass-border-interactive shadow-[var(--shadow-aurora-glow)]"
                          : "border-transparent text-text-secondary hover:bg-surface-interactive/60 hover:text-foreground",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => selectConversation(conv.id)}
                        aria-current={isActive ? "true" : undefined}
                        className="flex flex-1 items-center gap-2 min-w-0 py-0.5 pl-1 text-left cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                      >
                        <MessageSquare
                          className={cn(
                            "size-3.5 shrink-0",
                            isActive ? "text-primary" : "text-text-muted group-hover:text-text-secondary",
                          )}
                        />
                        <span className="truncate font-medium">{conv.title}</span>
                      </button>

                      <IconButton
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => deleteConversation(conv.id)}
                        aria-label={`Excluir conversa ${conv.title}`}
                        tooltip="Excluir conversa"
                        className="text-text-muted hover:bg-expense-soft hover:text-expense"
                      >
                        <Trash2 className="size-3.5" />
                      </IconButton>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Área do chat */}
          <div className="flex-1 min-w-0 flex flex-col">
            {/* Seletor mobile com Select Midnight Aurora */}
            {conversations.length > 0 && (
              <div className="md:hidden flex items-center gap-2 px-3 py-2.5 border-b border-glass-border bg-surface/60">
                <Select value={activeConversationId ?? undefined} onValueChange={selectConversation}>
                  <SelectTrigger size="sm" className="flex-1 min-w-0" aria-label="Selecionar conversa">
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

                {activeConversationId && (
                  <IconButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteConversation(activeConversationId)}
                    aria-label="Excluir conversa atual"
                    className="text-text-secondary hover:bg-expense-soft hover:text-expense"
                  >
                    <Trash2 className="size-4" />
                  </IconButton>
                )}
              </div>
            )}

            <div className="flex-1 min-h-0">
              <AssistantChat />
            </div>
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
