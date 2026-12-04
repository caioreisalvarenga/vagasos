import { z } from "zod";

// Senha não é obrigatoriamente forte, mas é bom ter. Mínimo 6 caracteres.
export const passwordPolicy = z
  .string()
  .min(6, "Senha deve ter no mínimo 6 caracteres")
  .max(128, "Senha muito longa")
  .regex(/^\S+$/, "Senha não pode conter espaços");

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
