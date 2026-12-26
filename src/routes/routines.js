const express = require('express');
const { z } = require('zod');
const { authMiddleware } = require('../middleware/auth');
const { asyncHandler, validateBody, parseIdParam } = require('../middleware/validate');

const exerciseEntrySchema = z.object({
  exerciseId: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'exerciseId: formato invalido')
    .max(60),
  nombre: z.string().trim().min(1).max(100),
  sets: z.number().int().min(1).max(10),
  reps: z
    .union([z.string().trim().min(1).max(20), z.number().int().min(1).max(1000)])
    .transform((v) => String(v)),
  weightKg: z.number().min(0).max(1000).nullable().optional().default(null),
});

const routineSchema = z.object({
  name: z.string().trim().min(1, 'Falta el nombre de la rutina').max(80),
  location: z.enum(['gimnasio', 'casa', 'mixta']).default('gimnasio'),
  exercises: z.array(exerciseEntrySchema).min(1, 'La rutina necesita al menos un ejercicio').max(30),
});

function routineRow(r, { withExercises = true } = {}) {
  const row = {
    id: Number(r.id),
    user_id: Number(r.user_id),
    name: r.name,
    location: r.location,
    exercise_count: r.exercise_count !== undefined ? Number(r.exercise_count) : undefined,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
  if (withExercises) row.exercises = r.exercises;
  return row;
}

function createRoutinesRouter({ query }) {
  const router = express.Router();

  router.post(
    '/routines',
    authMiddleware,
    validateBody(routineSchema),
    asyncHandler(async (req, res) => {
      const { name, location, exercises } = req.body;
      const { rows } = await query(
        'INSERT INTO routines (user_id, name, location, exercises) VALUES ($1, $2, $3, $4) ' +
          'RETURNING id, user_id, name, location, exercises, created_at, updated_at',
        [req.user.id, name, location, JSON.stringify(exercises)],
      );
      return res.status(201).json(routineRow(rows[0]));
    }),
  );

  router.get(
    '/routines',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const { rows } = await query(
        'SELECT id, user_id, name, location, jsonb_array_length(exercises) AS exercise_count, created_at, updated_at ' +
          'FROM routines WHERE user_id = $1 ORDER BY updated_at DESC',
        [req.user.id],
      );
      return res.json({ routines: rows.map((r) => routineRow(r, { withExercises: false })) });
    }),
  );

  router.get(
    '/routines/:id',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const id = parseIdParam(req.params.id);
      if (id === null) return res.status(400).json({ error: 'Id invalido' });
      const { rows } = await query(
        'SELECT id, user_id, name, location, exercises, created_at, updated_at FROM routines WHERE id = $1 AND user_id = $2',
        [id, req.user.id],
      );
      if (!rows[0]) return res.status(404).json({ error: 'No encontrado' });
      return res.json(routineRow(rows[0]));
    }),
  );

  router.put(
    '/routines/:id',
    authMiddleware,
    validateBody(routineSchema),
    asyncHandler(async (req, res) => {
      const id = parseIdParam(req.params.id);
      if (id === null) return res.status(400).json({ error: 'Id invalido' });
      const { name, location, exercises } = req.body;
      const { rows, rowCount } = await query(
        'UPDATE routines SET name = $3, location = $4, exercises = $5, updated_at = now() ' +
          'WHERE id = $1 AND user_id = $2 ' +
          'RETURNING id, user_id, name, location, exercises, created_at, updated_at',
        [id, req.user.id, name, location, JSON.stringify(exercises)],
      );
      if (!rowCount) return res.status(404).json({ error: 'No encontrado o sin permiso' });
      return res.json(routineRow(rows[0]));
    }),
  );

  router.delete(
    '/routines/:id',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const id = parseIdParam(req.params.id);
      if (id === null) return res.status(400).json({ error: 'Id invalido' });
      const { rowCount } = await query('DELETE FROM routines WHERE id = $1 AND user_id = $2', [
        id,
        req.user.id,
      ]);
      if (rowCount === 0) return res.status(404).json({ error: 'No encontrado o sin permiso' });
      return res.json({ ok: true });
    }),
  );

  return router;
}

module.exports = { createRoutinesRouter };
