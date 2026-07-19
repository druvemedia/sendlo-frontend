"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { FormField } from "@/components/shared/form-field";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";
import { useRegisterStart } from "@/hooks/auth/useRegistration";
import { useRegistrationStore } from "@/store/registration.store";
import { detectIdentifierChannel } from "@/lib/identifier";

// Registration is multi-step and OTP-verified — this is only step one
// ("start"), which requires exactly one of email/phone, never both. Guide
// §01 §2. Steps 2–4 live at /verify-otp, /signup/add-identifier and
// /signup/set-password, driven by the registrationStore FSM.
//
// One input, no channel toggle — the channel is auto-detected from what's
// typed (any letter → email, digits/punctuation only → phone), same
// no-manual-channel UX the backend already uses for login (§01 §3).
const schema = z.object({
  name: z.string().min(2, "Enter your full name"),
  identifier: z.string().min(1, "Enter an email or phone number"),
});

type Values = z.infer<typeof schema>;

export function SignupForm() {
  const router = useRouter();
  const registerStart = useRegisterStart();
  const setLocalIdentity = useRegistrationStore((s) => s.setLocalIdentity);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { identifier: "" } });

  const identifierValue = watch("identifier");
  const channel = detectIdentifierChannel(identifierValue ?? "");

  async function onSubmit(values: Values) {
    const detected = detectIdentifierChannel(values.identifier);
    const identity =
      detected === "email"
        ? { name: values.name, email: values.identifier }
        : { name: values.name, phone: values.identifier };
    try {
      await registerStart.mutateAsync(identity);
      setLocalIdentity(identity);
      router.push("/verify-otp");
    } catch {
      toast.error("Couldn't start signup. Check your details and try again.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Create your account</h1>
        <p className="text-sm text-muted-foreground">Start automating your Instagram DMs for free.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <FormField label="Full name" htmlFor="name" error={errors.name?.message}>
          <Input id="name" placeholder="Aarav Sharma" autoComplete="name" {...register("name")} />
        </FormField>

        <div className="flex flex-col gap-1.5">
          <FormField label="Email or phone number" htmlFor="identifier" error={errors.identifier?.message}>
            <Input
              id="identifier"
              placeholder="you@example.com or 98765 43210"
              autoComplete="username"
              {...register("identifier")}
            />
          </FormField>
          {identifierValue && (
            <p className="text-xs text-muted-foreground">
              You&apos;ll verify this {channel === "email" ? "email" : "phone number"} with a one-time code,
              then add and verify your {channel === "email" ? "phone number" : "email"} too — both are
              required.
            </p>
          )}
        </div>

        <Button type="submit" className="mt-1 h-9" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="size-4 animate-spin" />}
          Continue
        </Button>
      </form>

      <div className="flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-xs text-muted-foreground">OR</span>
        <Separator className="flex-1" />
      </div>

      <div className="flex flex-col gap-2.5">
        <GoogleSignInButton />
      </div>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
