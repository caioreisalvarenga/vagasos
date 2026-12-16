import crypto from "node:crypto";
import argon2 from "argon2";
import { prisma } from "../../infrastructure/db.js";
import { env } from "../../infrastructure/env.js";
import type { MailSender } from "../../infrastructure/mail/MailSender.js";
import { AuthError, AuthService } from "./AuthService.js";

export class PasswordResetService {
  constructor(private mail: MailSender, private authService: AuthService) {}

  async forgotPassword(email: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { email } });
    // Generic response always to avoid user enumeration.
    if (!user) return;

    // Cooldown anti-spam: não reenviar se um token foi gerado recentemente.
    const recent = await prisma.passwordResetToken.findFirst({
      where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 2 * 60 * 1000) } },
      orderBy: { createdAt: "desc" },
      select: { id: true }
    });
    if (recent) return;

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    await prisma.$transaction([
      // Invalida tokens anteriores não usados para reduzir superfície de ataque.
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() }
      }),
      prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt }
      })
    ]);

    const link = `${env.APP_URL}/reset-password?token=${rawToken}`;
    await this.mail.send({
      to: user.email,
      subject: "Redefinição de senha - VagaOS",
      text: `Use este link para redefinir sua senha (expira em 30 minutos): ${link}`,
      html: `<p>Você solicitou redefinição de senha no VagaOS.</p><p><a href="${link}">Redefinir senha</a></p><p>Este link expira em 30 minutos. Se você não solicitou, ignore este e-mail.</p>`
    });
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const stored = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });

    if (!stored || stored.usedAt || stored.expiresAt < new Date()) {
      throw new AuthError(400, "Token de redefinição inválido ou expirado");
    }

    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });

    await prisma.$transaction([
      prisma.user.update({ where: { id: stored.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.update({ where: { id: stored.id }, data: { usedAt: new Date() } }),
      prisma.passwordResetToken.updateMany({
        where: { userId: stored.userId, usedAt: null, id: { not: stored.id } },
        data: { usedAt: new Date() }
      })
    ]);

    await this.authService.revokeAllUserRefreshTokens(stored.userId);
  }
}
