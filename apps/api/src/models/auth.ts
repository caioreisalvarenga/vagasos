import { z } from "zod";

// Política mínima: reduz risco de senhas triviais sem bloquear uso normal.
export const passwordPolicy = z
  .string()
  .min(8, "Senha deve ter no mínimo 8 caracteres")
  .max(128, "Senha muito longa")
  .regex(/^\S+$/, "Senha não pode conter espaços")
  .regex(/[A-Za-z]/, "Senha deve conter ao menos uma letra")
  .regex(/\d/, "Senha deve conter ao menos um número");

export const registerSchema = z.object({
  email: z.string().email().transform((v) => v.toLowerCase().trim()),
  password: passwordPolicy
});

export const loginSchema = z.object({
  email: z.string().email().transform((v) => v.toLowerCase().trim()),
  password: z.string().min(1)
});

export const forgotPasswordSchema = z.object({
  email: z.string().email().transform((v) => v.toLowerCase().trim())
});

export const resetPasswordSchema = z.object({
  token: z.string().min(32),
  newPassword: passwordPolicy
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
