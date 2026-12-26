const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const config = require('./config');
const { poolQuery } = require('./db');
const { createAuthRouter } = require('./routes/auth');
const { createProfileRouter } = require('./routes/profile');
const { createResultsRouter } = require('./routes/results');
const { createActivitiesRouter } = require('./routes/activities');
const { createDailyLogsRouter } = require('./routes/dailyLogs');
const { createRoutinesRouter } = require('./routes/routines');
const { createSessionsRouter } = require('./routes/sessions');
const { createWeightLogsRouter } = require('./routes/weightLogs');
const { notFound, errorHandler } = require('./middleware/errorHandler');

function createApp({ query = poolQuery } = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Detras del proxy de Vercel: necesario para que express-rate-limit
  // identifique correctamente la IP del cliente (X-Forwarded-For).
  app.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false }));

  // CORS: sin Origin (curl) o mismo origen siempre permitido; otros
  // origenes solo si estan en CORS_ORIGINS (desarrollo con front separado).
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    let sameOrigin = false;
    try {
      sameOrigin = Boolean(origin && new URL(origin).host === req.headers.host);
    } catch {
      sameOrigin = false;
    }
    if (!origin || sameOrigin || config.corsOrigins.includes(origin)) {
      if (origin) {
        res.header('Access-Control-Allow-Origin', origin);
        res.header('Vary', 'Origin');
      }
      if (req.method === 'OPTIONS') {
        res.header('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
        res.header(
          'Access-Control-Allow-Headers',
          req.headers['access-control-request-headers'] || 'Content-Type, Authorization'
        );
        return res.sendStatus(204);
      }
      return next();
    }
    return res.status(403).json({ error: `Origen no permitido: ${origin}` });
  });

  app.use(express.json({ limit: '512kb' }));

  const publicDir = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDir));

  app.get('/health', (req, res) => res.json({ ok: true }));
  app.get('/api/health', (req, res) => res.json({ ok: true }));

  // Limite de intentos en rutas sensibles (en tests se desactiva).
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => config.isTest,
    message: { error: 'Demasiados intentos. Prueba de nuevo en unos minutos.' },
  });
  app.use('/api/register', authLimiter);
  app.use('/api/login', authLimiter);

  app.use('/api', createAuthRouter({ query }));
  app.use('/api', createProfileRouter({ query }));
  app.use('/api', createResultsRouter({ query }));
  app.use('/api', createActivitiesRouter({ query }));
  app.use('/api', createDailyLogsRouter({ query }));
  app.use('/api', createRoutinesRouter({ query }));
  app.use('/api', createSessionsRouter({ query }));
  app.use('/api', createWeightLogsRouter({ query }));

  app.use('/api', notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
