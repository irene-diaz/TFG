// Tests de integracion contra Postgres real (servicio db-test de docker-compose).
// Arrancar con: npm run db:test:up && npm run test:api
process.env.NODE_ENV = 'test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { createPool, runMigrations } = require('../src/db');
const { createApp } = require('../src/create-app');

const TEST_URL =
  process.env.DATABASE_URL_TEST || 'postgresql://miplan:miplan@localhost:5433/miplan_test';

const pool = createPool(TEST_URL);
const queryFn = (text, params) => pool.query(text, params);
const app = createApp({ query: queryFn });

async function waitForDb(retries = 60) {
  for (let i = 0; i < retries; i++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error(`No se pudo conectar a la BD de test: ${TEST_URL}`);
}

before(async () => {
  await waitForDb();
  await runMigrations(queryFn);
  await pool.query('TRUNCATE users, profiles, results RESTART IDENTITY CASCADE');
});

after(async () => {
  await pool.end();
});

const validUser = { name: 'Test', email: 'test@example.com', password: 'secreto123' };

test('POST /api/register crea usuario y devuelve token (email en minusculas)', async () => {
  const res = await request(app)
    .post('/api/register')
    .send({ ...validUser, email: 'Test@Example.com' })
    .expect(201);
  assert.equal(res.body.user.email, 'test@example.com');
  assert.equal(typeof res.body.user.id, 'number');
  assert.ok(res.body.token);
});

test('POST /api/register con email duplicado -> 409', async () => {
  await request(app).post('/api/register').send(validUser).expect(409);
});

test('POST /api/register con password corta -> 400', async () => {
  const res = await request(app)
    .post('/api/register')
    .send({ email: 'x@example.com', password: '123' })
    .expect(400);
  assert.match(res.body.error, /password/);
});

test('POST /api/login ok y con password erronea -> 401', async () => {
  await request(app)
    .post('/api/login')
    .send({ email: validUser.email, password: validUser.password })
    .expect(200);
  await request(app)
    .post('/api/login')
    .send({ email: validUser.email, password: 'wrong-password' })
    .expect(401);
});

async function loginToken(email, password) {
  const res = await request(app).post('/api/login').send({ email, password }).expect(200);
  return res.body.token;
}

test('rutas protegidas sin token -> 401', async () => {
  await request(app).get('/api/results').expect(401);
  await request(app).get('/api/profile').expect(401);
});

test('CRUD de resultados + ownership entre usuarios', async () => {
  const tokenA = await loginToken(validUser.email, validUser.password);
  const other = await request(app)
    .post('/api/register')
    .send({ email: 'other@example.com', password: 'secreto123' })
    .expect(201);
  const tokenB = other.body.token;

  const created = await request(app)
    .post('/api/results')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ resultData: { form: { goal: 'loss' } }, summary: 'Plan test' })
    .expect(201);
  const id = created.body.id;

  const list = await request(app)
    .get('/api/results')
    .set('Authorization', `Bearer ${tokenA}`)
    .expect(200);
  assert.equal(list.body.results.length, 1);

  // El otro usuario no puede ver ni borrar el plan ajeno
  await request(app).get(`/api/results/${id}`).set('Authorization', `Bearer ${tokenB}`).expect(404);
  await request(app)
    .delete(`/api/results/${id}`)
    .set('Authorization', `Bearer ${tokenB}`)
    .expect(404);

  const detail = await request(app)
    .get(`/api/results/${id}`)
    .set('Authorization', `Bearer ${tokenA}`)
    .expect(200);
  assert.equal(detail.body.result_data.form.goal, 'loss');

  await request(app)
    .delete(`/api/results/${id}`)
    .set('Authorization', `Bearer ${tokenA}`)
    .expect(200);
  await request(app).get(`/api/results/${id}`).set('Authorization', `Bearer ${tokenA}`).expect(404);
});

test('POST /api/results con resultData no-objeto -> 400', async () => {
  const token = await loginToken(validUser.email, validUser.password);
  await request(app)
    .post('/api/results')
    .set('Authorization', `Bearer ${token}`)
    .send({ resultData: 'una cadena' })
    .expect(400);
});

test('perfil: guardar y recuperar', async () => {
  const token = await loginToken(validUser.email, validUser.password);
  await request(app)
    .post('/api/profile')
    .set('Authorization', `Bearer ${token}`)
    .send({ data: { macros: { calories: 2000 } } })
    .expect(200);
  const res = await request(app)
    .get('/api/profile')
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  assert.equal(res.body.data.macros.calories, 2000);
});
