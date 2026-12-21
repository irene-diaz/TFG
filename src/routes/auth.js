const express = require('express');
const bcrypt = require('bcrypt');
const { z } = require('zod');
const { createToken } = require('../middleware/auth');
const { asyncHandler, validateBody } = require('../middleware/validate');

const credentialsSchema = z.object({
  email: z
    .string({ error: 'Email requerido' })
    .trim()
    .toLowerCase()
    .email('Email con formato invalido'),
  password: z.string({ error: 'Contrasena requerida' }).min(8, 'Minimo 8 caracteres').max(72),
  name: z.string().trim().max(80).optional(),
});

const numId = (id) => Number(id);

function createAuthRouter({ query }) {
  const router = express.Router();

  router.post(
    '/register',
    validateBody(credentialsSchema),
    asyncHandler(async (req, res) => {
      const { email, password, name } = req.body;
      const hash = await bcrypt.hash(password, 10);
      const { rows } = await query(
        'INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) ' +
          'RETURNING id, email, name',
        [email, hash, name || null],
      );
      const user = { id: numId(rows[0].id), email: rows[0].email, name: rows[0].name };
      res.status(201).json({ token: createToken(user), user });
    }),
  );

  router.post(
    '/login',
    validateBody(credentialsSchema),
    asyncHandler(async (req, res) => {
      const { email, password } = req.body;
      const { rows } = await query(
        'SELECT id, email, password_hash, name FROM users WHERE email = $1',
        [email],
      );
      const row = rows[0];
      if (!row) return res.status(401).json({ error: 'Credenciales invalidas' });

      const match = await bcrypt.compare(password, row.password_hash);
      if (!match) return res.status(401).json({ error: 'Credenciales invalidas' });

      const user = { id: numId(row.id), email: row.email, name: row.name };
      return res.json({ token: createToken(user), user });
    }),
  );

  return router;
}

module.exports = { createAuthRouter };
