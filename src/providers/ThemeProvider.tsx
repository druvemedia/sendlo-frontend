"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/** attribute="class" matches globals.css's `@custom-variant dark (&:is(.dark *))`. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemesProvider>
  );
}
