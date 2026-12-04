import pino from "pino";
import type { MailSender, MailMessage } from "./MailSender.js";

const log = pino({ name: "mail-dev" });

export class ConsoleDevMailSender implements MailSender {
  async send(message: MailMessage): Promise<void> {
    log.info(
      { to: message.to, subject: message.subject, text: message.text },
      "DEV mail preview (no SMTP configured)"
    );
  }
}
