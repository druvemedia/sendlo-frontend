"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/providers/auth-provider";
import { GOOGLE_CLIENT_ID } from "@/config/env";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30 * 1000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  const app = (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <TooltipProvider delay={200}>
            {children}
            <Toaster position="top-right" richColors closeButton />
          </TooltipProvider>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );

  // GoogleOAuthProvider must always be mounted — useGoogleLogin() throws if
  // called outside it, and the hook is invoked unconditionally wherever
  // GoogleSignInButton renders (rules of hooks). When no client id is
  // configured this is an inert placeholder; see
  // src/features/auth/components/google-sign-in-button.tsx for the disabled
  // fallback UI in that case.
  return <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID || "unconfigured"}>{app}</GoogleOAuthProvider>;
}
