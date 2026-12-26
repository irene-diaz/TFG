const express = require('express');
const { z } = require('zod');
const { authMiddleware } = require('../middleware/auth');
const { asyncHandler, validateBody } = require('../middleware/validate');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const putDailyLogSchema = z.object({
  // Snapshot por comida marcada: se guarda tal cual (nombre/kcal/macros al marcar).
  consumed: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
});

function isValidDateParam(date) {
  if (!DATE_RE.test(date || '')) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function createDailyLogsRouter({ query }) {
  const router = express.Router();

  router.get(
    '/daily-logs/:date',
    authMiddleware,
    asyncHandler(async (req, res) => {
      if (!isValidDateParam(req.params.date)) {
        return res.status(400).json({ error: 'Fecha invalida (AAAA-MM-DD)' });
      }
      const { rows } = await query(
        'SELECT occurred_on, consumed, updated_at FROM daily_logs WHERE user_id = $1 AND occurred_on = $2::date',
        [req.user.id, req.params.date],
      );
      if (!rows[0]) return res.json({ occurred_on: req.params.date, consumed: {} });
      return res.json(rows[0]);
    }),
  );

  router.put(
    '/daily-logs/:date',
    authMiddleware,
    validateBody(putDailyLogSchema),
    asyncHandler(async (req, res) => {
      if (!isValidDateParam(req.params.date)) {
        return res.status(400).json({ error: 'Fecha invalida (AAAA-MM-DD)' });
      }
      const { rows } = await query(
        'INSERT INTO daily_logs (user_id, occurred_on, consumed) VALUES ($1, $2::date, $3) ' +
          'ON CONFLICT (user_id, occurred_on) DO UPDATE SET consumed = EXCLUDED.consumed, updated_at = now() ' +
          'RETURNING occurred_on, consumed, updated_at',
        [req.user.id, req.params.date, JSON.stringify(req.body.consumed)],
      );
      return res.json(rows[0]);
    }),
  );

  return router;
}

module.exports = { createDailyLogsRouter };
