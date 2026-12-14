"use client";

import React, { useEffect, useRef, useState } from "react";

export interface DeferredRenderProps {
  children: React.ReactNode;
  immediate?: boolean;
  minHeight?: number;
  rootMargin?: string;
}

export function DeferredRender({
  children,
  immediate = false,
  minHeight = 320,
  rootMargin = "350px",
}: DeferredRenderProps): React.JSX.Element {
  const [hasEntered, setHasEntered] = useState(immediate);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (immediate || hasEntered) return;

    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setHasEntered(true), 0);
      return () => window.clearTimeout(timer);
    }

    const element = containerRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasEntered(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [immediate, hasEntered, rootMargin]);

  if (immediate || hasEntered) {
    return <>{children}</>;
  }

  return <div ref={containerRef} style={{ minHeight }} aria-hidden="true" />;
}
