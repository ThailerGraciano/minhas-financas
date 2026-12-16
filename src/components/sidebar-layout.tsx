"use client";

import { cn } from "@/lib/utils";
import type React from "react";
import { AmbientLiquidBackground } from "./ambient-liquid-background";
import { DesktopTopbar, Navigation, type HeaderUserData } from "./navigation";
import { useSidebar } from "./sidebar-provider";

type CSSVariablesStyle = React.CSSProperties & {
  [key: `--${string}`]: string;
};

export function SidebarLayout({ children, user }: { children: React.ReactNode; user?: HeaderUserData }) {
  const { isCollapsed } = useSidebar();

  const layoutStyle: CSSVariablesStyle = {
    "--sidebar-width": isCollapsed ? "80px" : "256px",
  };

  return (
    <div
      style={layoutStyle}
      className="min-h-screen bg-background text-foreground flex flex-col md:flex-row relative"
    >
      <AmbientLiquidBackground />
      <Navigation user={user} />
      <div
        className={cn(
          "flex-1 flex flex-col min-w-0 relative z-10 transition-[margin] duration-200 ease-out",
          isCollapsed ? "md:ml-[80px]" : "md:ml-64",
        )}
      >
        <DesktopTopbar user={user} />
        {children}
      </div>
    </div>
  );
}
