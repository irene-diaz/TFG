const express = require('express');
const { z } = require('zod');
const { authMiddleware } = require('../middleware/auth');
const { asyncHandler, validateBody } = require('../middleware/validate');

const profileSchema = z.object({
  data: z.record(z.string(), z.unknown()).default({}),
});

function createProfileRouter({ query }) {
  const router = express.Router();

  router.get(
    '/profile',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const { rows } = await query('SELECT data, updated_at FROM profiles WHERE user_id = $1', [
        req.user.id,
      ]);
      if (!rows[0]) return res.json({ data: null });
      return res.json({ data: rows[0].data, updated_at: rows[0].updated_at });
    }),
  );

  router.post(
    '/profile',
    authMiddleware,
    validateBody(profileSchema),
    asyncHandler(async (req, res) => {
      await query(
        `INSERT INTO profiles (user_id, data) VALUES ($1, $2)
         ON CONFLICT (user_id)
         DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [req.user.id, JSON.stringify(req.body.data)],
      );
      return res.json({ ok: true });
    }),
  );

  router.get(
    '/me',
    authMiddleware,
    asyncHandler(async (req, res) => {
      const { rows } = await query('SELECT id, email, name, created_at FROM users WHERE id = $1', [
        req.user.id,
      ]);
      if (!rows[0]) return res.status(404).json({ error: 'Usuario no encontrado' });
      return res.json({ user: { ...rows[0], id: Number(rows[0].id) } });
    }),
  );

  return router;
}

module.exports = { createProfileRouter };
