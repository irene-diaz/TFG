const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { rateLimit } = require('express-rate-limit');
const config = require('./config');
const { poolQuery } = require('./db');
const { createAuthRouter } = require('./routes/auth');
const { createProfileRouter } = require('./routes/profile');
const { createResultsRouter } = require('./routes/results');
const { notFound, errorHandler } = require('./middleware/errorHandler');

function createApp({ query = poolQuery } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use(helmet({ contentSecurityPolicy: false }));

  // CORS: sin Origin (mismo origen / curl) se permite siempre; con Origin
  // solo si esta en CORS_ORIGINS. Sirviendo el front desde aqui, en
  // produccion no hace falta ninguna lista.
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.corsOrigins.includes(origin)) return callback(null, true);
        return callback(new Error(`Origen no permitido: ${origin}`));
      },
    }),
  );

  app.use(express.json({ limit: '512kb' }));

  const publicDir = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDir));

  app.get('/health', (req, res) => res.json({ ok: true }));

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

  app.use('/api', notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
