import argon2 from "argon2";
import crypto from "node:crypto";
import { prisma } from "../../infrastructure/db.js";
import { env } from "../../infrastructure/env.js";
import type { RegisterInput, LoginInput } from "../../models/auth.js";

export class AuthError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
    this.name = "AuthError";
  }
}

export class AuthService {
  async register(input: RegisterInput) {
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) throw new AuthError(409, "E-mail já cadastrado");

    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const user = await prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        profile: { create: { baseResume: "", skills: [] } }
      },
      select: { id: true, email: true, name: true, createdAt: true }
    });
    return user;
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AuthError(404, "Usuário não encontrado");
    const ok = await argon2.verify(user.passwordHash, currentPassword);
    if (!ok) throw new AuthError(401, "Senha atual inválida");
    if (currentPassword === newPassword) throw new AuthError(400, "A nova senha deve ser diferente da atual");

    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      prisma.passwordResetToken.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: new Date() }
      })
    ]);
    await this.revokeAllUserRefreshTokens(userId);
  }

  async validateLogin(input: LoginInput) {
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user) throw new AuthError(401, "Credenciais inválidas");
    const ok = await argon2.verify(user.passwordHash, input.password);
    if (!ok) throw new AuthError(401, "Credenciais inválidas");
    return { id: user.id, email: user.email, name: user.name };
  }

  async createRefreshToken(userId: string, familyId: string = crypto.randomUUID()) {
    const raw = crypto.randomBytes(48).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(raw).digest("hex");
    const expiresAt = new Date(Date.now() + env.REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
    await prisma.refreshToken.create({ data: { userId, tokenHash, familyId, expiresAt } });
    return { raw, familyId, expiresAt };
  }

  async rotateRefreshToken(rawToken: string) {
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true }
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      if (stored) {
        // Reuse detection: revoke entire token family.
        await prisma.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: new Date() }
        });
      }
      throw new AuthError(401, "Sessão inválida");
    }

    await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    const next = await this.createRefreshToken(stored.userId, stored.familyId);
    return {
      user: { id: stored.user.id, email: stored.user.email, name: stored.user.name },
      ...next
    };
  }

  async revokeRefreshToken(rawToken: string) {
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() }
    });
  }

  async revokeAllUserRefreshTokens(userId: string) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() }
    });
  }
}
