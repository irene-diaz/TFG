const express = require('express');
const { z } = require('zod');
const { authMiddleware } = require('../middleware/auth');
const { asyncHandler, validateBody, parseIdParam } = require('../middleware/validate');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SESSION_MET = { gimnasio: 5, casa: 5.5, mixta: 5 };

const setSchema = z.object({
  kg: z.number().min(0).max(1000).nullable().optional().default(null),
  reps: z.number().int().min(0).max(10000).nullable().optional().default(null),
  rpe: z.number().int().min(1).max(10).nullable().optional().default(null),
  done: z.boolean().default(false),
});

const exerciseSchema = z.object({
  exerciseId: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'exerciseId: formato invalido')
    .max(60),
  nombre: z.string().trim().min(1).max(100),
  restSec: z.number().int().min(0).max(3600).optional().default(90),
  sets: z.array(setSchema).min(1).max(30),
});

const createSessionSchema = z.object({
  name: z.string().trim().min(1, 'Falta el nombre de la sesion').max(120),
  routineId: z.number().int().positive().nullable().optional().default(null),
  location: z.enum(['gimnasio', 'casa', 'mixta']).default('gimnasio'),
  startedAt: z.string().datetime({ offset: true }),
  finishedAt: z.string().datetime({ offset: true }),
  durationMin: z.number().int().min(1).max(1440).optional(),
  weightKg: z.number().min(20).max(500),
  notes: z.string().trim().max(500).optional(),
  exercises: z.array(exerciseSchema).min(1, 'La sesion necesita al menos un ejercicio').max(30),
});

function fmtLocalDate(r) {
  // local_date_text viene formateado por SQL (Europe/Madrid) como texto.
  return r.local_date_text || null;
}

function sessionRow(r, { withExercises = true } = {}) {
  const row = {
    id: Number(r.id),
    user_id: Number(r.user_id),
    routine_id: r.routine_id !== null && r.routine_id !== undefined ? Number(r.routine_id) : null,
    name: r.name,
    location: r.location,
    started_at: r.started_at,
    finished_at: r.finished_at,
    duration_min: r.duration_min !== undefined ? Number(r.duration_min) : undefined,
    weight_kg: r.weight_kg !== undefined ? Number(r.weight_kg) : undefined,
    kcal_est: r.kcal_est !== undefined ? Number(r.kcal_est) : undefined,
    total_volume: r.total_volume !== undefined ? Number(r.total_volume) : undefined,
    exercise_count:
      r.exercise_count !== undefined ? Number(r.exercise_count) : undefined,
    local_date: fmtLocalDate(r),
    created_at: r.created_at,
  };
  if (withExercises) row.exercises = r.exercises;
  return row;
}

function computeVolume(exercises) {
  let total = 0;
  for (const ex of exercises) {
    for (const set of ex.sets) {
      if (set.done) total += (Number(set.kg) || 0) * (Number(set.reps) || 0);
    }
  }
  return Math.round(total * 100) / 100;
}

const FULL_COLS =
  'id, user_id, routine_id, name, location, started_at, finished_at, duration_min, ' +
  'weight_kg, kcal_est, total_volume, exercises, created_at, ' +
  "(finished_at AT TIME ZONE 'Europe/Madrid')::date::text AS local_date_text";
const LIGHT_COLS =
  'id, user_id, routine_id, name, location, started_at, finished_at, duration_min, ' +
  'weight_kg, kcal_est, total_volume, jsonb_array_length(exercises) AS exercise_count, created_at, ' +
  "(finished_at AT TIME ZONE 'Europe/Madrid')::date::text AS local_date_text";

function isValidDate(date) {
  if (!DATE_RE.test(date || '')) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function createSessionsRouter({ query }) {
  const router = express.Router();

  // Anterior por ejercicio: definido ANTES de /:id para que Express no lo
  // capture como id.
  router.get(
    '/sessions/previous/:exerciseId',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const { exerciseId } = req.params;
      const { rows } = await query(
        'SELECT exercises, finished_at FROM sessions WHERE user_id = $1 ORDER BY finished_at DESC LIMIT 50',
        [req.user.id],
      );
      for (const row of rows) {
        const entry = (row.exercises || []).find((e) => e.exerciseId === exerciseId);
        if (!entry) continue;
        const doneSets = entry.sets.filter((s) => s.done);
        return res.json({
          exerciseId,
          finished_at: row.finished_at,
          sets: (doneSets.length ? doneSets : entry.sets).map((s) => ({
            kg: s.kg ?? null,
            reps: s.reps ?? null,
            rpe: s.rpe ?? null,
          })),
        });
      }
      return res.json({ exerciseId, sets: [] });
    }),
  );

  router.post(
    '/sessions',
    authMiddleware,
    validateBody(createSessionSchema),
    asyncHandler(async (req, res) => {
      const { name, routineId, location, startedAt, finishedAt, durationMin, weightKg, notes, exercises } =
        req.body;
      const duration =
        durationMin ??
        Math.max(1, Math.round((new Date(finishedAt) - new Date(startedAt)) / 60000));
      const met = SESSION_MET[location] ?? SESSION_MET.gimnasio;
      const kcalEst = Math.round(met * weightKg * (duration / 60));
      const volume = computeVolume(exercises);
      const { rows } = await query(
        'INSERT INTO sessions (user_id, routine_id, name, location, started_at, finished_at, duration_min, weight_kg, kcal_est, total_volume, notes, exercises) ' +
          'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) ' +
          `RETURNING ${FULL_COLS}`,
        [
          req.user.id,
          routineId,
          name,
          location,
          startedAt,
          finishedAt,
          duration,
          weightKg,
          kcalEst,
          volume,
          notes || null,
          JSON.stringify(exercises),
        ],
      );
      return res.status(201).json(sessionRow(rows[0]));
    }),
  );

  router.get(
    '/sessions',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const { date, from, to } = req.query;

      if (req.query.withExercises === '1') {
        const { rows } = await query(
          `SELECT ${FULL_COLS} FROM sessions WHERE user_id = $1 ORDER BY finished_at DESC LIMIT 100`,
          [req.user.id],
        );
        return res.json({ sessions: rows.map((r) => sessionRow(r)) });
      }

      if (date) {
        if (!isValidDate(date)) return res.status(400).json({ error: 'Fecha invalida (AAAA-MM-DD)' });
        const { rows } = await query(
          `SELECT ${FULL_COLS} FROM sessions WHERE user_id = $1 AND (finished_at AT TIME ZONE 'Europe/Madrid')::date = $2::date ORDER BY finished_at ASC`,
          [req.user.id, date],
        );
        const sessions = rows.map((r) => sessionRow(r));
        return res.json({
          date,
          sessions,
          totals: {
            count: sessions.length,
            minutes: sessions.reduce((s, a) => s + (a.duration_min || 0), 0),
            kcal: sessions.reduce((s, a) => s + (a.kcal_est || 0), 0),
          },
        });
      }

      if (from && to) {
        if (!isValidDate(from) || !isValidDate(to)) {
          return res.status(400).json({ error: 'Fechas invalidas (AAAA-MM-DD)' });
        }
        const { rows } = await query(
          `SELECT ${LIGHT_COLS} FROM sessions WHERE user_id = $1 AND (finished_at AT TIME ZONE 'Europe/Madrid')::date BETWEEN $2::date AND $3::date ORDER BY finished_at ASC`,
          [req.user.id, from, to],
        );
        return res.json({ from, to, sessions: rows.map((r) => sessionRow(r, { withExercises: false })) });
      }

      const { rows } = await query(
        `SELECT ${LIGHT_COLS} FROM sessions WHERE user_id = $1 ORDER BY finished_at DESC LIMIT 20`,
        [req.user.id],
      );
      return res.json({ sessions: rows.map((r) => sessionRow(r, { withExercises: false })) });
    }),
  );

  router.get(
    '/sessions/:id',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const id = parseIdParam(req.params.id);
      if (id === null) return res.status(400).json({ error: 'Id invalido' });
      const { rows } = await query(
        `SELECT ${FULL_COLS} FROM sessions WHERE id = $1 AND user_id = $2`,
        [id, req.user.id],
      );
      if (!rows[0]) return res.status(404).json({ error: 'No encontrado' });
      return res.json(sessionRow(rows[0]));
    }),
  );

  router.delete(
    '/sessions/:id',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const id = parseIdParam(req.params.id);
      if (id === null) return res.status(400).json({ error: 'Id invalido' });
      const { rowCount } = await query('DELETE FROM sessions WHERE id = $1 AND user_id = $2', [
        id,
        req.user.id,
      ]);
      if (rowCount === 0) return res.status(404).json({ error: 'No encontrado o sin permiso' });
      return res.json({ ok: true });
    }),
  );

  return router;
}

module.exports = { createSessionsRouter };
