import { PluggyClient } from "pluggy-sdk";

function resolvePluggyCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = (process.env.PLUGGY_CLIENT_ID || process.env.CLIENT_ID || "").trim();
  const clientSecret = (process.env.PLUGGY_CLIENT_SECRET || process.env.CLIENT_SECRET || "").trim();

  if (!clientId || !clientSecret) {
    return null;
  }

  return { clientId, clientSecret };
}

export function isPluggyConfigured(): boolean {
  return resolvePluggyCredentials() !== null;
}

export function getPluggyClient(): PluggyClient {
  const credentials = resolvePluggyCredentials();
  if (!credentials) {
    throw new Error(
      "Credenciais do Pluggy não configuradas. Defina PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no arquivo .env.local.",
    );
  }

  return new PluggyClient({
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
  });
}

export function getPluggyWebhookSecrets(): string[] {
  const raw = process.env.PLUGGY_WEBHOOK_SECRET || "";
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function getPluggyWebhookUrl(): string | undefined {
  const raw = (process.env.PLUGGY_WEBHOOK_URL || "").trim();
  if (raw.startsWith("https://")) {
    return raw;
  }
  return undefined;
}

export interface PluggyEnvDiagnostics {
  hasClientId: boolean;
  hasClientSecret: boolean;
  isConfigured: boolean;
  hasWebhookSecret: boolean;
  webhookSecretCount: number;
  webhookUrl: string | null;
  includeSandbox: boolean;
  nodeEnv: string;
}

export function shouldIncludePluggySandbox(): boolean {
  const explicit = (process.env.PLUGGY_INCLUDE_SANDBOX || "").trim().toLowerCase();
  if (explicit === "true") return true;
  if (explicit === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export function getPluggyEnvDiagnostics(): PluggyEnvDiagnostics {
  const clientId = (process.env.PLUGGY_CLIENT_ID || process.env.CLIENT_ID || "").trim();
  const clientSecret = (process.env.PLUGGY_CLIENT_SECRET || process.env.CLIENT_SECRET || "").trim();
  const webhookSecrets = getPluggyWebhookSecrets();
  const webhookUrl = getPluggyWebhookUrl() ?? null;

  return {
    hasClientId: clientId.length > 0,
    hasClientSecret: clientSecret.length > 0,
    isConfigured: clientId.length > 0 && clientSecret.length > 0,
    hasWebhookSecret: webhookSecrets.length > 0,
    webhookSecretCount: webhookSecrets.length,
    webhookUrl,
    includeSandbox: shouldIncludePluggySandbox(),
    nodeEnv: process.env.NODE_ENV || "development",
  };
}

