// Crea (si no existe) la cuenta demo para el portfolio.
// Uso: npm run db:seed-demo   ->  demo@miplanfitness.app / demo1234
// IMPORTANTE: cuenta publica de demostracion; no usar credenciales reales aqui.
const bcrypt = require('bcrypt');
const config = require('../src/config');
const { createPool } = require('../src/db');

const DEMO_EMAIL = 'demo@miplanfitness.app';
const DEMO_PASSWORD = 'demo1234';

async function main() {
  if (!config.databaseUrl) {
    console.error('Falta DATABASE_URL. Copia .env.example a .env y definela.');
    process.exit(1);
  }
  const pool = createPool();
  try {
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, name)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email`,
      [DEMO_EMAIL, hash, 'Usuario demo'],
    );
    if (rows[0]) {
      console.log(`Cuenta demo creada: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
    } else {
      console.log('La cuenta demo ya existia; no se ha modificado.');
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Error en seed-demo:', err.message);
  process.exit(1);
});
