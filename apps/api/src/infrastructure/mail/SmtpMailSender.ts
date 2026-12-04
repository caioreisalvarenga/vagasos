import nodemailer from "nodemailer";
import type { MailSender, MailMessage } from "./MailSender.js";

export class SmtpMailSender implements MailSender {
  private transporter;
  private from: string;

  constructor(opts: { host: string; port: number; user?: string; pass?: string; from: string }) {
    this.transporter = nodemailer.createTransport({
      host: opts.host,
      port: opts.port,
      secure: opts.port === 465,
      auth: opts.user && opts.pass ? { user: opts.user, pass: opts.pass } : undefined
    });
    this.from = opts.from;
  }

  async send(message: MailMessage): Promise<void> {
    await this.transporter.sendMail({ from: this.from, ...message });
  }
}
