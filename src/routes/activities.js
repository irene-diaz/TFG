const express = require('express');
const { z } = require('zod');
const { authMiddleware } = require('../middleware/auth');
const { asyncHandler, validateBody, parseIdParam } = require('../middleware/validate');
const { INTENSITIES, getActivity } = require('./activityCatalog');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const createActivitySchema = z.object({
  type: z.string().trim().min(1, 'Falta el tipo de actividad').max(40),
  label: z.string().trim().max(80).optional(),
  intensity: z.enum(INTENSITIES).default('normal'),
  minutes: z.number().int().min(1).max(1440),
  weightKg: z.number().min(20).max(500),
  met: z.number().min(1).max(20).optional(), // solo para type='custom'
  occurredOn: z
    .string()
    .regex(DATE_RE, 'Fecha invalida (AAAA-MM-DD)')
    .optional(),
  notes: z.string().trim().max(200).optional(),
});

function fmtDate(value) {
  // pg devuelve las DATE como Date a medianoche local: toISOString() puede
  // correr el dia segun la zona horaria del servidor. Se formatea en local.
  if (value instanceof Date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return String(value).slice(0, 10);
}

function activityRow(r) {
  return {
    ...r,
    id: Number(r.id),
    user_id: Number(r.user_id),
    minutes: Number(r.minutes),
    weight_kg: Number(r.weight_kg),
    met: Number(r.met),
    kcal_est: Number(r.kcal_est),
    occurred_on: fmtDate(r.occurred_on),
  };
}

function createActivitiesRouter({ query }) {
  const router = express.Router();

  router.post(
    '/activities',
    authMiddleware,
    validateBody(createActivitySchema),
    asyncHandler(async (req, res) => {
      const { type, label, intensity, minutes, weightKg, met, occurredOn, notes } = req.body;

      let metUsado;
      let labelUsado;
      if (type === 'custom') {
        if (!label) return res.status(400).json({ error: 'label: falta el nombre de la actividad' });
        if (met === undefined) return res.status(400).json({ error: 'met: falta el MET para "Otra actividad"' });
        metUsado = met;
        labelUsado = label;
      } else {
        const act = getActivity(type);
        if (!act) return res.status(400).json({ error: `type: actividad desconocida (${type})` });
        metUsado = act.mets[intensity] ?? act.mets.normal;
        labelUsado = act.label;
      }

      // Las kcal se recalculan en el servidor; nunca se acepta el valor del cliente.
      const kcalEst = Math.round(metUsado * weightKg * (minutes / 60));
      const { rows } = await query(
        'INSERT INTO activities (user_id, type, label, intensity, minutes, weight_kg, met, kcal_est, occurred_on, notes) ' +
          'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::date, CURRENT_DATE), $10) ' +
          'RETURNING id, user_id, type, label, intensity, minutes, weight_kg, met, kcal_est, occurred_on, notes, created_at',
        [req.user.id, type, labelUsado, intensity, minutes, weightKg, metUsado, kcalEst, occurredOn || null, notes || null],
      );
      return res.status(201).json(activityRow(rows[0]));
    }),
  );

  router.get(
    '/activities',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const date = req.query.date || new Date().toISOString().slice(0, 10);
      if (!DATE_RE.test(date)) return res.status(400).json({ error: 'Fecha invalida (AAAA-MM-DD)' });
      const { rows } = await query(
        'SELECT id, user_id, type, label, intensity, minutes, weight_kg, met, kcal_est, occurred_on, notes, created_at ' +
          'FROM activities WHERE user_id = $1 AND occurred_on = $2::date ORDER BY created_at ASC',
        [req.user.id, date],
      );
      const activities = rows.map(activityRow);
      return res.json({
        date,
        activities,
        totals: {
          count: activities.length,
          minutes: activities.reduce((s, a) => s + a.minutes, 0),
          kcal: activities.reduce((s, a) => s + a.kcal_est, 0),
        },
      });
    }),
  );

  router.delete(
    '/activities/:id',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const id = parseIdParam(req.params.id);
      if (id === null) return res.status(400).json({ error: 'Id invalido' });
      const { rowCount } = await query('DELETE FROM activities WHERE id = $1 AND user_id = $2', [
        id,
        req.user.id,
      ]);
      if (rowCount === 0) return res.status(404).json({ error: 'No encontrado o sin permiso' });
      return res.json({ ok: true });
    }),
  );

  return router;
}

module.exports = { createActivitiesRouter };
