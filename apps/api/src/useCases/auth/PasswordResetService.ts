import crypto from "node:crypto";
import argon2 from "argon2";
import { prisma } from "../../infrastructure/db.js";
import { env } from "../../infrastructure/env.js";
import type { MailSender } from "../../infrastructure/mail/MailSender.js";
import { AuthError, AuthService } from "./AuthService.js";

function sha256(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function makeCode() {
  return String(crypto.randomInt(100000, 1000000));
}

export class PasswordResetService {
  constructor(private mail: MailSender, private authService: AuthService) {}

  async forgotPassword(email: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { email } });
    // Generic response always to avoid user enumeration.
    if (!user) return;

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = sha256(rawToken);
    const code = makeCode();
    const codeHash = sha256(`${user.id}:${code}`);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    await prisma.$transaction([
      // Invalida tokens anteriores não usados para reduzir superfície de ataque.
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() }
      }),
      prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt }
      }),
      prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: codeHash, expiresAt }
      })
    ]);

    const link = `${env.APP_URL.replace(/\/$/, "")}/reset-password?token=${rawToken}`;
    try {
      await this.mail.send({
        to: user.email,
        subject: "Redefinição de senha - VagaOS",
        text:
          `Você solicitou redefinição de senha no VagaOS.\n\n` +
          `Opção 1 (link): ${link}\n\n` +
          `Opção 2 (código): ${code}\n` +
          `Use o código na tela "Esqueci minha senha" caso o link não abra.\n\n` +
          `O link e o código expiram em 30 minutos. Se você não solicitou, ignore este e-mail.`,
        html:
          `<p>Você solicitou redefinição de senha no VagaOS.</p>` +
          `<p><strong>Opção 1 (link):</strong> <a href="${link}">Redefinir senha</a></p>` +
          `<p><strong>Opção 2 (código):</strong> <span style="font-size:20px;letter-spacing:2px;"><b>${code}</b></span></p>` +
          `<p>Use o código na tela "Esqueci minha senha" caso o link não funcione. O link e o código expiram em 30 minutos.</p>` +
          `<p>Se você não solicitou, ignore este e-mail.</p>`
      });
    } catch (err) {
      // Evita deixar token válido quando o envio falhou; permite nova tentativa.
      await prisma.passwordResetToken.updateMany({
        where: { userId: user.id, tokenHash: { in: [tokenHash, codeHash] }, usedAt: null },
        data: { usedAt: new Date() }
      });
      throw err;
    }
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = sha256(token);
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

  async resetPasswordWithCode(email: string, code: string, newPassword: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { email } });
    // Avoid leaking existence, but we need a deterministic error for wrong code.
    if (!user) throw new AuthError(400, "Código inválido ou expirado");

    const codeHash = sha256(`${user.id}:${code.trim()}`);
    const stored = await prisma.passwordResetToken.findFirst({
      where: { userId: user.id, tokenHash: codeHash }
    });

    if (!stored || stored.usedAt || stored.expiresAt < new Date()) {
      throw new AuthError(400, "Código inválido ou expirado");
    }

    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });

    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      prisma.passwordResetToken.update({ where: { id: stored.id }, data: { usedAt: new Date() } }),
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null, id: { not: stored.id } },
        data: { usedAt: new Date() }
      })
    ]);

    await this.authService.revokeAllUserRefreshTokens(user.id);
  }
}
