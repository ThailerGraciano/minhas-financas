import { describe, expect, it } from "vitest";
import { cn } from "../utils";

describe("cn (Midnight Aurora tailwind-merge)", () => {
  it("preserves custom Midnight Aurora font-size classes alongside semantic colors", () => {
    expect(cn("text-display-kpi whitespace-nowrap", "text-income")).toBe(
      "text-display-kpi whitespace-nowrap text-income",
    );
    expect(cn("text-metric-sm md:text-metric tabular-financial", "text-expense")).toBe(
      "text-metric-sm md:text-metric tabular-financial text-expense",
    );
    expect(cn("text-helper", "text-text-secondary")).toBe("text-helper text-text-secondary");
    expect(cn("text-section-title", "text-foreground")).toBe("text-section-title text-foreground");
  });

  it("still resolves genuine font-size conflicts in favor of the last utility", () => {
    expect(cn("text-display-kpi", "text-metric")).toBe("text-metric");
    expect(cn("text-metric", "text-lg")).toBe("text-lg");
  });

  it("resolves semantic color overrides without dropping font-size classes", () => {
    expect(cn("text-metric text-foreground", "text-income")).toBe("text-metric text-income");
  });
});
