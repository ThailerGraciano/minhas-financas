"use client";

import { registerUser } from "@/app/actions/auth";
import { BrandLogo } from "@/components/brand-logo";
import { InteractiveBackground } from "@/components/InteractiveBackground";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertCircle, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      const result = await registerUser({ name, email, password });

      if (!result.success) {
        setError(result.error || "Erro ao criar a conta.");
      } else {
        router.push("/login");
      }
    } catch {
      setError("Ocorreu um erro inesperado.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col bg-background text-foreground font-sans overflow-x-hidden">
      <InteractiveBackground />

      {/* Header */}
      <header className="relative z-20 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-2 flex items-center justify-between gap-3 shrink-0">
        <div className="surface-glass inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full">
          <span
            className="size-2 rounded-full bg-income shadow-[0_0_8px_var(--income)] shrink-0"
            aria-hidden="true"
          />
          <span className="text-xs font-medium text-text-secondary whitespace-nowrap">
            Sistemas Operacionais
          </span>
        </div>

        <div className="surface-glass inline-flex items-center px-3 py-1.5 rounded-full">
          <span className="text-xs font-medium text-text-secondary">PT-BR</span>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6 sm:py-8">
        <div className="w-full max-w-md">
          <Card variant="elevated" className="w-full shadow-[var(--shadow-elevation-3)]">
            <CardHeader className="space-y-3 text-center px-5 sm:px-6 pt-2 pb-1">
              <div className="mx-auto pt-1">
                <BrandLogo variant="stacked" iconSize={60} />
              </div>
              <div className="space-y-1 pt-1">
                <h1 className="font-heading text-xl font-semibold tracking-tight text-foreground">
                  Criar uma conta
                </h1>
                <CardDescription className="text-text-secondary">
                  Comece a controlar suas finanças hoje
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="px-5 sm:px-6">
              <Tabs
                value="criar"
                onValueChange={(nextValue) => {
                  if (nextValue === "entrar") {
                    router.push("/login");
                  }
                }}
                className="w-full"
              >
                <TabsList variant="default" className="grid w-full grid-cols-2">
                  <TabsTrigger value="entrar">Entrar</TabsTrigger>
                  <TabsTrigger value="criar">Criar Conta</TabsTrigger>
                </TabsList>

                <TabsContent value="criar" className="mt-5">
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="name" className="text-field-label">
                        Nome
                      </Label>
                      <div className="relative group">
                        <User
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-text-muted group-focus-within:text-primary transition-colors"
                          aria-hidden="true"
                        />
                        <Input
                          id="name"
                          type="text"
                          inputSize="lg"
                          autoComplete="name"
                          placeholder="Seu nome"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          required
                          className="pl-10"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="email" className="text-field-label">
                        E-mail
                      </Label>
                      <div className="relative group">
                        <Mail
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-text-muted group-focus-within:text-primary transition-colors"
                          aria-hidden="true"
                        />
                        <Input
                          id="email"
                          type="email"
                          inputSize="lg"
                          autoComplete="email"
                          placeholder="seu@email.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                          className="pl-10"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="password" className="text-field-label">
                        Senha
                      </Label>
                      <div className="relative group">
                        <Lock
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-text-muted group-focus-within:text-primary transition-colors"
                          aria-hidden="true"
                        />
                        <Input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          inputSize="lg"
                          autoComplete="new-password"
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                          minLength={6}
                          className="pl-10 pr-11"
                        />
                        <IconButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                          aria-pressed={showPassword}
                          tooltip={showPassword ? "Ocultar senha" : "Mostrar senha"}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 text-text-secondary hover:text-foreground"
                        >
                          {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </IconButton>
                      </div>
                      <p className="text-helper text-text-secondary">Mínimo de 6 caracteres</p>
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="flex items-center gap-2 rounded-xl border border-expense-border bg-expense-soft px-3.5 py-2.5 text-sm text-expense"
                      >
                        <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                        <span>{error}</span>
                      </div>
                    )}

                    <Button
                      type="submit"
                      size="lg"
                      className="w-full font-semibold mt-1"
                      isLoading={isLoading}
                      disabled={isLoading}
                    >
                      {isLoading ? "Criando conta..." : "Cadastrar"}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            </CardContent>

            <CardFooter className="justify-center px-5 sm:px-6 py-4">
              <p className="text-sm text-text-secondary">
                Já possui uma conta?{" "}
                <Link
                  href="/login"
                  className="font-medium text-aurora-periwinkle hover:text-primary transition-colors"
                >
                  Faça login
                </Link>
              </p>
            </CardFooter>
          </Card>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-20 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-2 pb-5 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
        <p className="text-xs text-text-secondary text-center sm:text-left">
          &copy; 2026 Minhas Finanças AI. Todos os direitos reservados.
        </p>
        <nav aria-label="Links institucionais" className="flex flex-wrap items-center justify-center gap-5">
          <Link href="#" className="text-xs text-text-secondary hover:text-aurora-periwinkle transition-colors">
            Termos de Serviço
          </Link>
          <Link href="#" className="text-xs text-text-secondary hover:text-aurora-periwinkle transition-colors">
            Privacidade
          </Link>
          <Link href="#" className="text-xs text-text-secondary hover:text-aurora-periwinkle transition-colors">
            Segurança
          </Link>
        </nav>
      </footer>
    </div>
  );
}

