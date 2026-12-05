"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

// Shrinks its content just enough to fit the box's fixed height, so a large
// order still prints within its half of the A4 sheet instead of being cut off
// or pushing the second copy onto another page. Typical orders stay full size.
export function FitToHeight({ children, className }: { children: ReactNode; className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const content = contentRef.current;
    if (!box || !content) return;

    const fit = () => {
      content.style.zoom = "1";
      content.style.zoom = String(Math.min(1, box.clientHeight / content.scrollHeight));
    };

    fit();
    document.fonts.ready.then(fit);
    window.addEventListener("beforeprint", fit);
    return () => window.removeEventListener("beforeprint", fit);
  }, []);

  return (
    <div ref={boxRef} className={`overflow-hidden ${className ?? ""}`}>
      <div ref={contentRef} className="flex min-h-full flex-col">
        {children}
      </div>
    </div>
  );
}
