const express = require('express');
const { z } = require('zod');
const { authMiddleware } = require('../middleware/auth');
const { asyncHandler, validateBody, parseIdParam } = require('../middleware/validate');

const createResultSchema = z.object({
  resultData: z.record(z.string(), z.unknown(), { error: 'Faltan datos: resultData' }),
  summary: z.string().trim().max(200).optional(),
});

function createResultsRouter({ query }) {
  const router = express.Router();

  router.post(
    '/results',
    authMiddleware,
    validateBody(createResultSchema),
    asyncHandler(async (req, res) => {
      const { resultData, summary } = req.body;
      const { rows } = await query(
        'INSERT INTO results (user_id, result_data, summary) VALUES ($1, $2, $3) ' +
          'RETURNING id, created_at',
        [req.user.id, JSON.stringify(resultData), summary || null],
      );
      return res.status(201).json({ id: Number(rows[0].id), created_at: rows[0].created_at });
    }),
  );

  router.get(
    '/results',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const page = Math.max(parseInt(req.query.page || '1', 10) || 1, 1);
      const perPage = Math.min(Math.max(parseInt(req.query.perPage || '20', 10) || 20, 1), 100);
      const offset = (page - 1) * perPage;
      const { rows } = await query(
        'SELECT id, summary, created_at FROM results WHERE user_id = $1 ' +
          'ORDER BY created_at DESC LIMIT $2 OFFSET $3',
        [req.user.id, perPage, offset],
      );
      return res.json({
        results: rows.map((r) => ({ ...r, id: Number(r.id) })),
        page,
      });
    }),
  );

  router.get(
    '/results/:id',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const id = parseIdParam(req.params.id);
      if (id === null) return res.status(400).json({ error: 'Id invalido' });
      const { rows } = await query(
        'SELECT id, user_id, result_data, summary, created_at FROM results ' +
          'WHERE id = $1 AND user_id = $2',
        [id, req.user.id],
      );
      if (!rows[0]) return res.status(404).json({ error: 'No encontrado' });
      return res.json({ ...rows[0], id: Number(rows[0].id), user_id: Number(rows[0].user_id) });
    }),
  );

  router.delete(
    '/results/:id',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const id = parseIdParam(req.params.id);
      if (id === null) return res.status(400).json({ error: 'Id invalido' });
      const { rowCount } = await query('DELETE FROM results WHERE id = $1 AND user_id = $2', [
        id,
        req.user.id,
      ]);
      if (rowCount === 0) return res.status(404).json({ error: 'No encontrado o sin permiso' });
      return res.json({ ok: true });
    }),
  );

  return router;
}

module.exports = { createResultsRouter };
