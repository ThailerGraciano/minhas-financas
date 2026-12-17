"use client";

import { useAssistant } from "@/components/assistant/assistant-context";
import { Badge } from "@/components/ui/badge";
import { GlassCard } from "@/components/ui/glass-card";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Bot, Send, Sparkles, User, Wrench } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";

const QUICK_PROMPTS = [
  "Qual é o meu saldo total nas contas?",
  "Como está meu resumo financeiro deste mês?",
  "Quais são os meus cartões de crédito?",
  "Busque meus gastos recentes no mercado",
];

interface AssistantChatProps {
  compact?: boolean;
}

export function AssistantChat({ compact = false }: AssistantChatProps) {
  const { activeConversation, isLoading, sendMessage } = useAssistant();
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const messages = activeConversation?.messages ?? [];

  useEffect(() => {
    if (messages.length === 0 && !isLoading) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, isLoading]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    const text = input;
    setInput("");
    await sendMessage(text);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Área de mensagens */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-8 px-2">
            <div className="size-12 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center mb-4 shadow-[var(--shadow-aurora-glow)]">
              <Sparkles className="size-6 text-primary" />
            </div>
            <h3 className="text-section-title text-foreground mb-1">Assistente Minhas Finanças</h3>
            <p className="text-xs text-text-secondary max-w-xs mb-6 leading-relaxed">
              Pergunte sobre saldos, faturas de cartão, competência atual ou busque lançamentos reais do seu banco.
            </p>
            <div className={`grid gap-2.5 w-full ${compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2 max-w-lg"}`}>
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="surface-glass-interactive relative overflow-hidden rounded-2xl p-3.5 sm:p-4 w-full text-left text-xs text-foreground cursor-pointer transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
                >
                  <div className="glass-rim-top" aria-hidden="true" />
                  <span className="relative z-10">{prompt}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="size-7 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="size-4 text-primary" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap leading-relaxed ${
                    isUser
                      ? "bg-primary/18 border border-glass-border-interactive text-foreground rounded-tr-sm shadow-[var(--shadow-elevation-1)]"
                      : msg.isError
                        ? "bg-expense-soft border border-expense-border text-expense rounded-tl-sm"
                        : "surface-base text-foreground rounded-tl-sm"
                  }`}
                >
                  {msg.text}
                  {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-glass-border flex flex-wrap gap-1.5">
                      {msg.toolsUsed.map((tool) => (
                        <Badge
                          key={tool}
                          variant="glass"
                          className="h-5 px-2 text-xs font-mono gap-1 text-text-secondary"
                        >
                          <Wrench className="size-2.5 text-aurora-mint" />
                          {tool}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                {isUser && (
                  <div className="size-7 rounded-lg surface-base flex items-center justify-center shrink-0 mt-0.5">
                    <User className="size-4 text-text-secondary" />
                  </div>
                )}
              </div>
            );
          })
        )}

        {isLoading && (
          <div className="flex gap-3 justify-start">
            <div className="size-7 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0">
              <Bot className="size-4 text-primary" />
            </div>
            <GlassCard level="base" padding="none" className="rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2 text-xs text-text-secondary">
              <LoadingSpinner size={14} />
              <span>Consultando seus dados...</span>
            </GlassCard>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-glass-border bg-surface/80 flex items-center gap-2"
      >
        <Input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pergunte sobre suas finanças..."
          disabled={isLoading}
          className="flex-1"
        />
        <IconButton
          type="submit"
          variant="default"
          disabled={!input.trim() || isLoading}
          aria-label="Enviar mensagem"
          tooltip="Enviar"
        >
          <Send className="size-4" />
        </IconButton>
      </form>
    </div>
  );
}
