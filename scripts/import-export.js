// Importa un export.json generado desde el antiguo data.db (SQLite).
// Uso: npm run db:migrate && node scripts/import-export.js
// El fichero export.json esta en .gitignore (contiene hashes reales).
const fs = require('node:fs');
const path = require('node:path');
const config = require('../src/config');
const { createPool } = require('../src/db');

async function main() {
  const file = path.join(__dirname, '..', 'export.json');
  if (!fs.existsSync(file)) {
    console.error('No existe export.json en la raiz. Genera el export desde data.db primero.');
    process.exit(1);
  }
  if (!config.databaseUrl) {
    console.error('Falta DATABASE_URL.');
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const pool = createPool();
  try {
    const idMap = new Map(); // id viejo (sqlite) -> id nuevo (postgres)
    for (const u of data.users) {
      const { rows } = await pool.query(
        `INSERT INTO users (email, password_hash, name, created_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO NOTHING
         RETURNING id`,
        [u.email, u.password_hash, u.name || null, u.created_at || new Date()],
      );
      if (rows[0]) idMap.set(u.id, rows[0].id);
      else {
        const found = await pool.query('SELECT id FROM users WHERE email = $1', [u.email]);
        idMap.set(u.id, found.rows[0].id);
      }
    }
    for (const p of data.profiles) {
      const userId = idMap.get(p.user_id);
      if (!userId) continue;
      await pool.query(
        `INSERT INTO profiles (user_id, data, updated_at) VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data`,
        [userId, JSON.stringify(p.data || {}), p.updated_at || new Date()],
      );
    }
    for (const r of data.results) {
      const userId = idMap.get(r.user_id);
      if (!userId) continue;
      await pool.query(
        'INSERT INTO results (user_id, result_data, summary, created_at) VALUES ($1, $2, $3, $4)',
        [userId, JSON.stringify(r.result_data), r.summary || null, r.created_at || new Date()],
      );
    }
    console.log(
      `Importado: ${data.users.length} usuarios, ${data.profiles.length} perfiles, ${data.results.length} resultados.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Error importando export:', err.message);
  process.exit(1);
});
