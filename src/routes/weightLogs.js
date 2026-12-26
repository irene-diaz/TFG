const express = require('express');
const { z } = require('zod');
const { authMiddleware } = require('../middleware/auth');
const { asyncHandler, validateBody, parseIdParam } = require('../middleware/validate');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const createWeightSchema = z.object({
  weightKg: z.number().min(20).max(500),
  loggedOn: z
    .string()
    .regex(DATE_RE, 'Fecha invalida (AAAA-MM-DD)')
    .optional(),
  notes: z.string().trim().max(200).optional(),
});

function fmtDate(value) {
  if (value instanceof Date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return String(value).slice(0, 10);
}

function weightRow(r) {
  return {
    id: Number(r.id),
    user_id: Number(r.user_id),
    weight_kg: Number(r.weight_kg),
    logged_on: fmtDate(r.logged_on),
    notes: r.notes,
    created_at: r.created_at,
  };
}

function createWeightLogsRouter({ query }) {
  const router = express.Router();

  router.post(
    '/weight-logs',
    authMiddleware,
    validateBody(createWeightSchema),
    asyncHandler(async (req, res) => {
      const { weightKg, loggedOn, notes } = req.body;
      const { rows } = await query(
        'INSERT INTO weight_logs (user_id, weight_kg, logged_on, notes) ' +
          'VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4) ' +
          'ON CONFLICT (user_id, logged_on) DO UPDATE SET weight_kg = EXCLUDED.weight_kg, notes = EXCLUDED.notes ' +
          'RETURNING id, user_id, weight_kg, logged_on, notes, created_at',
        [req.user.id, weightKg, loggedOn || null, notes || null],
      );
      return res.status(201).json(weightRow(rows[0]));
    }),
  );

  router.get(
    '/weight-logs',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const limit = Math.min(Math.max(parseInt(req.query.limit || '90', 10) || 90, 1), 365);
      const { rows } = await query(
        'SELECT id, user_id, weight_kg, logged_on, notes, created_at FROM weight_logs ' +
          'WHERE user_id = $1 ORDER BY logged_on DESC LIMIT $2',
        [req.user.id, limit],
      );
      return res.json({ logs: rows.map(weightRow) });
    }),
  );

  router.delete(
    '/weight-logs/:id',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const id = parseIdParam(req.params.id);
      if (id === null) return res.status(400).json({ error: 'Id invalido' });
      const { rowCount } = await query('DELETE FROM weight_logs WHERE id = $1 AND user_id = $2', [
        id,
        req.user.id,
      ]);
      if (rowCount === 0) return res.status(404).json({ error: 'No encontrado o sin permiso' });
      return res.json({ ok: true });
    }),
  );

  return router;
}

module.exports = { createWeightLogsRouter };
