// Aplica migrations/*.sql sobre DATABASE_URL. Idempotente.
// Uso: npm run db:migrate
const config = require('../src/config');
const { createPool, runMigrations } = require('../src/db');

async function main() {
  if (!config.databaseUrl) {
    console.error('Falta DATABASE_URL. Copia .env.example a .env y definela.');
    process.exit(1);
  }
  const pool = createPool();
  try {
    await runMigrations((text, params) => pool.query(text, params));
    console.log('Migraciones aplicadas correctamente.');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Error aplicando migraciones:', err.message);
  process.exit(1);
});
