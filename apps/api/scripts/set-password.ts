import "dotenv/config";
import argon2 from "argon2";
import { prisma } from "../src/infrastructure/db.js";

async function main() {
  const email = "caioreisalvarenga@gmail.com";
  const newPassword = "caio6580";

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`User not found: ${email}`);
    process.exit(1);
  }

  const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
  await prisma.user.update({
    where: { email },
    data: { passwordHash }
  });
  console.log(`Password updated for ${email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
