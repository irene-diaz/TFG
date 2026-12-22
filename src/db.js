const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const config = require('./config');

// Supabase (y la mayoria de proveedores) exigen SSL. En local (docker)
// la conexion es por localhost y no lleva SSL.
function needsSsl(connectionString) {
  if (!connectionString) return false;
  try {
    const url = new URL(connectionString);
    return (
      /supabase|neon|render|railway|aws-/.test(url.hostname) &&
      !['localhost', '127.0.0.1'].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

function createPool(connectionString = config.databaseUrl) {
  return new Pool({
    connectionString,
    ssl: needsSsl(connectionString) ? { rejectUnauthorized: false } : undefined,
    // En serverless (Vercel) conviene un max bajo por instancia: el pooler
    // de Neon ya reparte las conexiones. Se controla con PG_POOL_MAX.
    max: Number(process.env.PG_POOL_MAX) || 10,
  });
}

let defaultPool = null;
function getDefaultPool() {
  if (!defaultPool) defaultPool = createPool();
  return defaultPool;
}

// Firma unica que usan las rutas: (text, params) => Promise<{ rows, rowCount }>
async function poolQuery(text, params) {
  return getDefaultPool().query(text, params);
}

async function closePool() {
  if (defaultPool) {
    await defaultPool.end();
    defaultPool = null;
  }
}

// Aplica los ficheros migrations/*.sql en orden. Idempotente (IF NOT EXISTS).
async function runMigrations(query = poolQuery) {
  const dir = path.join(__dirname, '..', 'migrations');
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    await query(sql);
  }
}

module.exports = { createPool, poolQuery, closePool, runMigrations };
