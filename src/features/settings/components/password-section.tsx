"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { useChangePassword } from "@/hooks/auth/useChangePassword";
import { ApiError } from "@/lib/api/envelope";

const schema = z.object({
  current_password: z.string().min(1, "Enter your current password"),
  new_password: z
    .string()
    .min(8, "Must be at least 8 characters")
    .regex(/[a-zA-Z]/, "Must contain at least one letter")
    .regex(/[0-9]/, "Must contain at least one digit"),
});
type Values = z.infer<typeof schema>;

export function PasswordSection() {
  const changePassword = useChangePassword();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    try {
      await changePassword.mutateAsync(values);
      // Other devices are logged out server-side as a side effect — this
      // session stays signed in. Guide §01 §5.2.
      toast.success("Password changed. Other devices have been logged out.");
      reset();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError("current_password", { message: "Current password is incorrect" });
        return;
      }
      toast.error("Couldn't update your password.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 sm:max-w-md">
      <FormField label="Current password" htmlFor="current_password" error={errors.current_password?.message}>
        <Input id="current_password" type="password" autoComplete="current-password" {...register("current_password")} />
      </FormField>
      <FormField label="New password" htmlFor="new_password" error={errors.new_password?.message}>
        <Input id="new_password" type="password" autoComplete="new-password" {...register("new_password")} />
      </FormField>
      <Button type="submit" className="w-fit" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="size-4 animate-spin" />}
        Update password
      </Button>
    </form>
  );
}
