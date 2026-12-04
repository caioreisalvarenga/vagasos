import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../infrastructure/env.js";
import { authenticate } from "../middleware/authenticate.js";
import { passwordPolicy, registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema } from "../models/auth.js";
import { AuthService } from "../useCases/auth/AuthService.js";
import { PasswordResetService } from "../useCases/auth/PasswordResetService.js";

export async function authController(
  app: FastifyInstance,
  deps: { auth: AuthService; reset: PasswordResetService }
) {
  const { auth, reset } = deps;

  const setRefreshCookie = (reply: any, raw: string, expiresAt: Date) => {
    reply.setCookie("refreshToken", raw, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: "strict",
      path: "/api/auth/refresh",
      expires: expiresAt,
      domain: env.COOKIE_DOMAIN
    });
  };

  app.post("/register", async (req, reply) => {
    const input = registerSchema.parse(req.body);
    const user = await auth.register(input);
    return reply.status(201).send({ user });
  });

  app.post("/login", async (req, reply) => {
    const input = loginSchema.parse(req.body);
    const user = await auth.validateLogin(input);
    const accessToken = app.jwt.sign({ sub: user.id, email: user.email });
    const refresh = await auth.createRefreshToken(user.id);
    setRefreshCookie(reply, refresh.raw, refresh.expiresAt);
    return reply.send({ user, accessToken });
  });

  app.post("/refresh", async (req, reply) => {
    const raw = req.cookies.refreshToken;
    if (!raw) return reply.status(401).send({ error: "Sessão inválida" });
    const rotated = await auth.rotateRefreshToken(raw);
    const accessToken = app.jwt.sign({ sub: rotated.user.id, email: rotated.user.email });
    setRefreshCookie(reply, rotated.raw, rotated.expiresAt);
    return reply.send({ user: rotated.user, accessToken });
  });

  app.post("/logout", async (req, reply) => {
    const raw = req.cookies.refreshToken;
    if (raw) await auth.revokeRefreshToken(raw);
    reply.clearCookie("refreshToken", { path: "/api/auth/refresh", domain: env.COOKIE_DOMAIN });
    return reply.status(204).send();
  });

  app.post("/forgot-password", async (req, reply) => {
    const { email } = forgotPasswordSchema.parse(req.body);
    await reset.forgotPassword(email);
    return reply.send({ message: "Se o e-mail existir, enviaremos instruções de redefinição." });
  });

  app.post("/reset-password", async (req, reply) => {
    const { token, newPassword } = resetPasswordSchema.parse(req.body);
    await reset.resetPassword(token, newPassword);
    return reply.send({ message: "Senha redefinida com sucesso." });
  });

  app.post("/change-password", { preHandler: authenticate }, async (req, reply) => {
    const { newPassword } = z.object({ newPassword: passwordPolicy }).parse(req.body);
    await auth.changePassword(req.user.id, newPassword);
    reply.clearCookie("refreshToken", { path: "/api/auth/refresh", domain: env.COOKIE_DOMAIN });
    return reply.send({ message: "Senha alterada com sucesso. Faça login novamente." });
  });
}
