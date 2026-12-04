import { env } from "../env.js";
import { ConsoleDevMailSender } from "./ConsoleDevMailSender.js";
import { SmtpMailSender } from "./SmtpMailSender.js";
import type { MailSender } from "./MailSender.js";

export function createMailSender(): MailSender {
  if (env.SMTP_HOST && env.SMTP_PORT) {
    return new SmtpMailSender({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
      from: env.MAIL_FROM
    });
  }
  return new ConsoleDevMailSender();
}
