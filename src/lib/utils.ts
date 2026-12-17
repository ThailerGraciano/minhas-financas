import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        "text-display-kpi",
        "text-metric",
        "text-metric-sm",
        "text-page-title",
        "text-section-title",
        "text-subtitle",
        "text-field-label",
        "text-helper",
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
