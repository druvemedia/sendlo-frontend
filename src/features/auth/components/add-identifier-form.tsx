"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Loader2, UserRoundPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { useRegisterAddIdentifier } from "@/hooks/auth/useRegistration";
import { useRegistrationStore } from "@/store/registration.store";
import { useRequireRegistration } from "@/hooks/auth/useRequireRegistration";

const schema = z.object({ identifier: z.string().min(1, "This field is required") });
type Values = z.infer<typeof schema>;

// Step 3 ("add_missing_identifier") — the backend requires both a verified
// email and a verified phone before a password can be set. Guide §01 §2.
export function AddIdentifierForm() {
  const router = useRouter();
  const registrationId = useRequireRegistration();
  const email = useRegistrationStore((s) => s.email);
  const setIdentifier = useRegistrationStore((s) => s.setIdentifier);
  const setServerState = useRegistrationStore((s) => s.setServerState);
  const addIdentifier = useRegisterAddIdentifier();

  // Whichever of email/phone isn't set yet on this registration.
  const missingChannel = email ? "phone" : "email";

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    if (!registrationId) return;
    try {
      await addIdentifier.mutateAsync({
        registration_id: registrationId,
        [missingChannel]: values.identifier,
      } as { registration_id: string; email?: string; phone?: string });
      setIdentifier(missingChannel, values.identifier);
      setServerState({ registrationId, step: "verify_otp", pendingChannel: missingChannel });
      router.push("/verify-otp");
    } catch {
      toast.error("Couldn't send a code to that " + missingChannel + ". Check it and try again.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/verify-otp"
        className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back
      </Link>

      <div className="flex flex-col gap-1.5">
        <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/10">
          <UserRoundPlus className="size-5 text-primary" strokeWidth={1.75} />
        </div>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
          Add your {missingChannel === "email" ? "email" : "phone number"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Almost there — we need both a verified email and phone number before you can set a password.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <FormField
          label={missingChannel === "email" ? "Email" : "Phone number"}
          htmlFor="identifier"
          error={errors.identifier?.message}
        >
          <Input
            id="identifier"
            type={missingChannel === "email" ? "email" : "tel"}
            placeholder={missingChannel === "email" ? "you@example.com" : "98765 43210"}
            autoComplete={missingChannel === "email" ? "email" : "tel"}
            {...register("identifier")}
          />
        </FormField>

        <Button type="submit" className="mt-1 h-9" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="size-4 animate-spin" />}
          Send code
        </Button>
      </form>
    </div>
  );
}
