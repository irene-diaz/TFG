const path = require('node:path');
const fs = require('node:fs');

// Carga .env si existe (en produccion las variables las inyecta la plataforma
// de despliegue; el fichero .env nunca se sube al repo).
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  require('dotenv').config({ path: envPath });
}

const isProd = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test' || process.argv.includes('--test');

function required(name, fallback) {
  const value = process.env[name] || fallback;
  if (!value && isProd) {
    throw new Error(`La variable de entorno ${name} es obligatoria en produccion`);
  }
  return value;
}

const jwtSecret =
  required('JWT_SECRET', isTest ? 'test-secret' : 'dev-only-secret-change-me') ||
  'dev-only-secret-change-me';

if (!process.env.JWT_SECRET && !isTest) {
  console.warn(
    '[config] JWT_SECRET no definido: usando secreto de desarrollo. ' +
      'Define JWT_SECRET en .env antes de desplegar.',
  );
}

module.exports = {
  isProd,
  isTest,
  port: Number(process.env.PORT) || 4000,
  jwtSecret,
  tokenExpires: '7d',
  databaseUrl: process.env.DATABASE_URL || '',
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
};
