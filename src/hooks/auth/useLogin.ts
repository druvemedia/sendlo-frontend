"use client";

import { useMutation } from "@tanstack/react-query";
import { auth } from "@/api/auth";
import { useAuthStore } from "@/store/authStore";
import { tokenStorage } from "@/lib/tokenStorage";
import { LoginInput } from "@/types/auth";

export function useLogin() {
  const setTokens = useAuthStore((s) => s.setTokens);

  return useMutation({
    mutationFn: async (input: LoginInput & { remember: boolean }) => {
      const { remember, ...body } = input;
      const tokens = await auth.login(body);
      return { tokens, remember };
    },
    onSuccess: ({ tokens, remember }) => {
      setTokens(tokens);
      tokenStorage.write(tokens.refresh_token, remember);
    },
  });
}
