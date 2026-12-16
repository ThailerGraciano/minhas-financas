export type TransactionTab = "expense" | "income" | "transfer";

export interface AccentColorConfig {
  name: string;
  primary: string;
  hover: string;
  active: string;
  foreground: string;
  softBg: string;
  elevatedBg: string;
  border: string;
  rgb: string;
  glow: string;
  subtleGlow: string;
}

export interface MidnightBaseTokens {
  bgPrincipal: string;
  bgSecundario: string;
  surface: string;
  surfaceElevated: string;
  hover: string;
  active: string;
  input: string;
  border: string;
  textPrincipal: string;
  textSecundario: string;
  textAuxiliar: string;
  textDesabilitado: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  midnight: MidnightBaseTokens;
  accents: Record<TransactionTab, AccentColorConfig>;
}

/**
 * Tokens oficiais do Design System Midnight Aurora (referência tipada em TS).
 * Valores correspondentes ficam centralizados como CSS Custom Properties em src/app/globals.css.
 */
export const MIDNIGHT_AURORA_TOKENS = {
  structure: {
    background: "#08090D",
    surface: "#11131A",
    surfaceElevated: "#191C26",
    surfaceInteractive: "#202431",
    border: "#292D3A",
    textPrimary: "#F1F2F7",
    textSecondary: "#9298AA",
    textMuted: "#666D80",
  },
  identity: {
    lavender: "#A78BFA",
    periwinkle: "#8298FF",
    mint: "#75D6C0",
  },
  semantic: {
    income: "#48C99A",
    expense: "#F07885",
    warning: "#F0B95C",
    info: "#8298FF",
  },
} as const;

/* ==========================================================================
   PALETAS / PRESETS DE CORES PRÉ-CONFIGURADOS
   ========================================================================== */

export const THEME_PRESETS: Record<string, ThemePreset> = {
  /**
   * 0. MIDNIGHT AURORA (Padrão Oficial do Redesign — Dark Premium + Liquid Glass)
   * Inspirado em Apple visionOS, Linear, Revolut e Raycast com acentos Lavanda, Periwinkle e Menta.
   */
  midnight_aurora: {
    id: "midnight_aurora",
    name: "Midnight Aurora",
    description: "Dark Premium + Liquid Glass com acentos discretos em Lavanda, Periwinkle e Menta",
    midnight: {
      bgPrincipal: "#08090D",
      bgSecundario: "#0D0F15",
      surface: "#11131A",
      surfaceElevated: "#191C26",
      hover: "#202431",
      active: "#272C3C",
      input: "#11131A",
      border: "#292D3A",
      textPrincipal: "#F1F2F7",
      textSecundario: "#9298AA",
      textAuxiliar: "#666D80",
      textDesabilitado: "#4B5163",
    },
    accents: {
      expense: {
        name: "Despesa",
        primary: "#F07885",
        hover: "#F48F9A",
        active: "#DC6371",
        foreground: "#08090D",
        softBg: "rgba(240, 120, 133, 0.14)",
        elevatedBg: "rgba(240, 120, 133, 0.22)",
        border: "rgba(240, 120, 133, 0.34)",
        rgb: "240, 120, 133",
        glow: "rgba(240, 120, 133, 0.22)",
        subtleGlow: "rgba(240, 120, 133, 0.08)",
      },
      income: {
        name: "Receita",
        primary: "#48C99A",
        hover: "#62D4AA",
        active: "#36B385",
        foreground: "#08090D",
        softBg: "rgba(72, 201, 154, 0.14)",
        elevatedBg: "rgba(72, 201, 154, 0.22)",
        border: "rgba(72, 201, 154, 0.34)",
        rgb: "72, 201, 154",
        glow: "rgba(72, 201, 154, 0.22)",
        subtleGlow: "rgba(72, 201, 154, 0.08)",
      },
      transfer: {
        name: "Transferência",
        primary: "#8298FF",
        hover: "#99ACFF",
        active: "#6982F0",
        foreground: "#08090D",
        softBg: "rgba(130, 152, 255, 0.14)",
        elevatedBg: "rgba(130, 152, 255, 0.22)",
        border: "rgba(130, 152, 255, 0.34)",
        rgb: "130, 152, 255",
        glow: "rgba(130, 152, 255, 0.22)",
        subtleGlow: "rgba(130, 152, 255, 0.08)",
      },
    },
  },

  /**
   * 1. MIDNIGHT + ELECTRIC BLUE
   * Base azul-escura profunda com Rosa Coral, Verde Menta e Azul Cobalto.
   */
  midnight_electric: {
    id: "midnight_electric",
    name: "Midnight + Electric Blue",
    description: "Visual Midnight com acentos Coral, Menta e Azul Cobalto",
    midnight: {
      bgPrincipal: "#0B1220",
      bgSecundario: "#0E1726",
      surface: "#111A2A",
      surfaceElevated: "#151F31",
      hover: "#1C293D",
      active: "#24344C",
      input: "#101A2A",
      border: "#29384E",
      textPrincipal: "#F2F5FA",
      textSecundario: "#A7B3C5",
      textAuxiliar: "#718096",
      textDesabilitado: "#526176",
    },
    accents: {
      expense: {
        name: "Despesa",
        primary: "#FF7185",
        hover: "#FF8999",
        active: "#E85C72",
        foreground: "#0B1220",
        softBg: "#2A1924",
        elevatedBg: "#351D2B",
        border: "#713747",
        rgb: "255, 113, 133",
        glow: "rgba(255, 113, 133, 0.22)",
        subtleGlow: "rgba(255, 113, 133, 0.08)",
      },
      income: {
        name: "Receita",
        primary: "#42D6A0",
        hover: "#62E2B3",
        active: "#2DB98A",
        foreground: "#0B1220",
        softBg: "#132A28",
        elevatedBg: "#17382F",
        border: "#28634F",
        rgb: "66, 214, 160",
        glow: "rgba(66, 214, 160, 0.22)",
        subtleGlow: "rgba(66, 214, 160, 0.08)",
      },
      transfer: {
        name: "Transferência",
        primary: "#639BFF",
        hover: "#80ADFF",
        active: "#477FE0",
        foreground: "#0B1220",
        softBg: "#18263A",
        elevatedBg: "#1C304B",
        border: "#304E78",
        rgb: "99, 155, 255",
        glow: "rgba(99, 155, 255, 0.22)",
        subtleGlow: "rgba(99, 155, 255, 0.08)",
      },
    },
  },

  /**
   * 2. CARBON & GOLD (C6 Bank Black Edition)
   * Base chumbo-escura com detalhes em Dourado, Rubro e Azul.
   */
  carbon_gold: {
    id: "carbon_gold",
    name: "Carbon & Gold",
    description: "Estilo sofisticado C6 Carbon com detalhes dourados",
    midnight: {
      bgPrincipal: "#0A0A0C",
      bgSecundario: "#121216",
      surface: "#18181E",
      surfaceElevated: "#202028",
      hover: "#282834",
      active: "#323242",
      input: "#14141A",
      border: "#2E2E3C",
      textPrincipal: "#F8FAFC",
      textSecundario: "#9CA3AF",
      textAuxiliar: "#6B7280",
      textDesabilitado: "#4B5563",
    },
    accents: {
      expense: {
        name: "Despesa",
        primary: "#F87171",
        hover: "#EF4444",
        active: "#DC2626",
        foreground: "#0A0A0C",
        softBg: "#2B1A1E",
        elevatedBg: "#381C23",
        border: "#6E2D38",
        rgb: "248, 113, 113",
        glow: "rgba(248, 113, 113, 0.22)",
        subtleGlow: "rgba(248, 113, 113, 0.08)",
      },
      income: {
        name: "Receita",
        primary: "#FBBF24",
        hover: "#F59E0B",
        active: "#D97706",
        foreground: "#0A0A0C",
        softBg: "#2B2416",
        elevatedBg: "#3B2E15",
        border: "#6E521D",
        rgb: "251, 191, 36",
        glow: "rgba(251, 191, 36, 0.22)",
        subtleGlow: "rgba(251, 191, 36, 0.08)",
      },
      transfer: {
        name: "Transferência",
        primary: "#93C5FD",
        hover: "#60A5FA",
        active: "#3B82F6",
        foreground: "#0A0A0C",
        softBg: "#172338",
        elevatedBg: "#1B2C47",
        border: "#294D7D",
        rgb: "147, 197, 253",
        glow: "rgba(147, 197, 253, 0.22)",
        subtleGlow: "rgba(147, 197, 253, 0.08)",
      },
    },
  },

  /**
   * 3. EMERALD BANKING (Private Banking)
   * Base esmeralda-escura elegante com Menta, Rosa suave e Azul Turquesa.
   */
  emerald_banking: {
    id: "emerald_banking",
    name: "Emerald Banking",
    description: "Paleta verde-esmeralda sofisticada para bancos de investimento",
    midnight: {
      bgPrincipal: "#061311",
      bgSecundario: "#0A1C1A",
      surface: "#0F2623",
      surfaceElevated: "#15332F",
      hover: "#1D423D",
      active: "#25534D",
      input: "#0B1F1C",
      border: "#1E4741",
      textPrincipal: "#F0FDF4",
      textSecundario: "#A7F3D0",
      textAuxiliar: "#6EE7B7",
      textDesabilitado: "#34D399",
    },
    accents: {
      expense: {
        name: "Despesa",
        primary: "#FB7185",
        hover: "#F43F5E",
        active: "#E11D48",
        foreground: "#061311",
        softBg: "#29171C",
        elevatedBg: "#381B23",
        border: "#6E2A3A",
        rgb: "251, 113, 133",
        glow: "rgba(251, 113, 133, 0.22)",
        subtleGlow: "rgba(251, 113, 133, 0.08)",
      },
      income: {
        name: "Receita",
        primary: "#10B981",
        hover: "#059669",
        active: "#047857",
        foreground: "#061311",
        softBg: "#102922",
        elevatedBg: "#16382E",
        border: "#236352",
        rgb: "16, 185, 129",
        glow: "rgba(16, 185, 129, 0.22)",
        subtleGlow: "rgba(16, 185, 129, 0.08)",
      },
      transfer: {
        name: "Transferência",
        primary: "#38BDF8",
        hover: "#0EA5E9",
        active: "#0284C7",
        foreground: "#061311",
        softBg: "#122736",
        elevatedBg: "#16364D",
        border: "#215B80",
        rgb: "56, 189, 248",
        glow: "rgba(56, 189, 248, 0.22)",
        subtleGlow: "rgba(56, 189, 248, 0.08)",
      },
    },
  },

  /**
   * 4. MIDNIGHT ORANGE (Classic Minhas Finanças)
   * Base escura profunda com Laranja vibrante, Verde Menta e Rosa Coral.
   */
  midnight_orange: {
    id: "midnight_orange",
    name: "Midnight Orange",
    description: "Visual clássico Minhas Finanças com Laranja vibrante",
    midnight: {
      bgPrincipal: "#0B101B",
      bgSecundario: "#0F1624",
      surface: "#141D2E",
      surfaceElevated: "#1A253A",
      hover: "#22314D",
      active: "#2A3C5E",
      input: "#121A2A",
      border: "#2C3D5A",
      textPrincipal: "#F8FAFC",
      textSecundario: "#94A3B8",
      textAuxiliar: "#64748B",
      textDesabilitado: "#475569",
    },
    accents: {
      expense: {
        name: "Despesa",
        primary: "#F43F5E",
        hover: "#FB7185",
        active: "#E11D48",
        foreground: "#FFFFFF",
        softBg: "#2B161E",
        elevatedBg: "#3A1B27",
        border: "#6E283A",
        rgb: "244, 63, 94",
        glow: "rgba(244, 63, 94, 0.22)",
        subtleGlow: "rgba(244, 63, 94, 0.08)",
      },
      income: {
        name: "Receita",
        primary: "#10B981",
        hover: "#34D399",
        active: "#059669",
        foreground: "#0B101B",
        softBg: "#112922",
        elevatedBg: "#16382E",
        border: "#226352",
        rgb: "16, 185, 129",
        glow: "rgba(16, 185, 129, 0.22)",
        subtleGlow: "rgba(16, 185, 129, 0.08)",
      },
      transfer: {
        name: "Transferência",
        primary: "#F97316",
        hover: "#FB923C",
        active: "#EA580C",
        foreground: "#0B101B",
        softBg: "#2B1C13",
        elevatedBg: "#3B2416",
        border: "#6E381C",
        rgb: "249, 115, 22",
        glow: "rgba(249, 115, 22, 0.22)",
        subtleGlow: "rgba(249, 115, 22, 0.08)",
      },
    },
  },

  /**
   * 5. OBSIDIAN ULTRAVIOLET (Legado OLED)
   * Fundo preto absoluto (#000000) com detalhes roxos Ultravioleta.
   */
  obsidian_ultraviolet: {
    id: "obsidian_ultraviolet",
    name: "Obsidian Ultraviolet",
    description: "Preto absoluto OLED com detalhes roxos Ultravioleta",
    midnight: {
      bgPrincipal: "#000000",
      bgSecundario: "#050508",
      surface: "#0A0A0F",
      surfaceElevated: "#111118",
      hover: "#1A1A24",
      active: "#252533",
      input: "#0A0A0F",
      border: "#1F1F2C",
      textPrincipal: "#F8FAFC",
      textSecundario: "#94A3B8",
      textAuxiliar: "#64748B",
      textDesabilitado: "#475569",
    },
    accents: {
      expense: {
        name: "Despesa",
        primary: "#FF4D6D",
        hover: "#FF6B85",
        active: "#E63956",
        foreground: "#FFFFFF",
        softBg: "#250E15",
        elevatedBg: "#36141F",
        border: "#5C1D2A",
        rgb: "255, 77, 109",
        glow: "rgba(255, 77, 109, 0.22)",
        subtleGlow: "rgba(255, 77, 109, 0.08)",
      },
      income: {
        name: "Receita",
        primary: "#00D287",
        hover: "#1BE39B",
        active: "#00B875",
        foreground: "#000000",
        softBg: "#082319",
        elevatedBg: "#0D3525",
        border: "#155A3E",
        rgb: "0, 210, 135",
        glow: "rgba(0, 210, 135, 0.22)",
        subtleGlow: "rgba(0, 210, 135, 0.08)",
      },
      transfer: {
        name: "Transferência",
        primary: "#820AD1",
        hover: "#9B2CE8",
        active: "#6E08B3",
        foreground: "#FFFFFF",
        softBg: "#1C0A2E",
        elevatedBg: "#290F43",
        border: "#4E157D",
        rgb: "130, 10, 209",
        glow: "rgba(130, 10, 209, 0.26)",
        subtleGlow: "rgba(130, 10, 209, 0.10)",
      },
    },
  },
};

export type ThemeId =
  | "midnight_aurora"
  | "midnight_electric"
  | "carbon_gold"
  | "emerald_banking"
  | "midnight_orange"
  | "obsidian_ultraviolet";

/* ==========================================================================
   CONFIGURAÇÃO ATIVA DO SISTEMA
   Para mudar a paleta inteira, altere apenas o ID do tema abaixo!
   Opções: "midnight_aurora" | "midnight_electric" | "carbon_gold" | "emerald_banking" | "midnight_orange" | "obsidian_ultraviolet"
   ========================================================================== */
export const ACTIVE_THEME_ID: ThemeId = "midnight_aurora";
export const ACTIVE_THEME: ThemePreset = THEME_PRESETS[ACTIVE_THEME_ID];

export const MIDNIGHT_TOKENS: MidnightBaseTokens = ACTIVE_THEME.midnight;
export const TRANSACTION_ACCENTS: Record<TransactionTab, AccentColorConfig> = ACTIVE_THEME.accents;

/** Retorna o accent do tipo de transação com garantia de tipagem estrita */
export function getTransactionAccent(tab: TransactionTab): AccentColorConfig {
  return TRANSACTION_ACCENTS[tab];
}
