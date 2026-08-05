import { z } from "zod";

// Password policy mirrored client-side for instant feedback — server's
// errors[] remains the actual gate. Guide §01 §10: min 8 chars, ≥1 letter,
// ≥1 digit, no complexity/uppercase requirement.
export const passwordSchema = z
  .string()
  .min(8, "Must be at least 8 characters")
  .regex(/[a-zA-Z]/, "Must contain at least one letter")
  .regex(/[0-9]/, "Must contain at least one digit");

export const passwordWithConfirmSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });
