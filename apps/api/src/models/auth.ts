import { z } from "zod";

// Política mínima: não bloqueia o usuário, mas a UI orienta senha forte.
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
  token: z.string().min(16, "Código/token inválido"),
  newPassword: passwordPolicy
});

export const resetPasswordCodeSchema = z.object({
  email: z.string().email().transform((v) => v.toLowerCase().trim()),
  code: z.string().trim().regex(/^\d{6}$/, "Código deve ter 6 dígitos"),
  newPassword: passwordPolicy
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
