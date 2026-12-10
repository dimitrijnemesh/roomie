/* eslint-disable no-console -- a command-line script: its output is the report for the person who runs it */

/** `npm run seed`: fills the local database with demo students. Reads backend/.env like the API does. */
async function main() {
  try {
    process.loadEnvFile();
  } catch {
    // No .env file: use the environment as it is (e.g. in CI).
  }
  if (process.env.NODE_ENV === 'production' && process.env.SEED_FORCE !== '1') {
    throw new Error('Seed змінює дані — на продакшені його не запускаємо (SEED_FORCE=1, якщо справді треба).');
  }

  // Imported after .env is loaded: photo storage reads UPLOAD_DIR when the module loads.
  const { PrismaClient } = await import('@prisma/client');
  const { seedDemo } = await import('./seed-demo');
  const { DEMO_EMAIL, DEMO_PASSWORD } = await import('./demo-data');

  const prisma = new PrismaClient();
  try {
    const s = await seedDemo(prisma);
    console.log(`Готово: ${s.users} студентів, ${s.photos} фото, ${s.matches} метчі, ${s.messages} повідомлень, ${s.likes} лайків без відповіді, ${s.boosts} Бусти.`);
    console.log(`Вхід для демо: ${DEMO_EMAIL} / ${DEMO_PASSWORD} (такий самий пароль в усіх demo.*-акаунтів).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
