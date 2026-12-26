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
  await pool.query('TRUNCATE users, profiles, results, activities, daily_logs, routines RESTART IDENTITY CASCADE');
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

test('actividades: crear recalcula kcal en servidor, listar por fecha, ownership y borrar', async () => {
  const tokenA = await loginToken(validUser.email, validUser.password);
  const other = await request(app)
    .post('/api/register')
    .send({ email: 'otra@example.com', password: 'secreto123' })
    .expect(201);
  const tokenB = other.body.token;

  // Pádel normal: 7 MET x 80 kg x 1.5 h = 840. El kcal que mande el cliente se ignora.
  const created = await request(app)
    .post('/api/activities')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({
      type: 'padel',
      intensity: 'normal',
      minutes: 90,
      weightKg: 80,
      occurredOn: '2026-01-15',
      kcal: 99999,
    })
    .expect(201);
  assert.equal(created.body.kcal_est, 840);
  assert.equal(created.body.occurred_on, '2026-01-15');
  assert.equal(created.body.label, 'Pádel');
  assert.equal(created.body.met, 7);
  const actId = created.body.id;

  const list = await request(app)
    .get('/api/activities?date=2026-01-15')
    .set('Authorization', `Bearer ${tokenA}`)
    .expect(200);
  assert.equal(list.body.activities.length, 1);
  assert.deepEqual(list.body.totals, { count: 1, minutes: 90, kcal: 840 });

  // Otro usuario no ve la actividad ni puede borrarla
  const listB = await request(app)
    .get('/api/activities?date=2026-01-15')
    .set('Authorization', `Bearer ${tokenB}`)
    .expect(200);
  assert.equal(listB.body.activities.length, 0);
  await request(app)
    .delete(`/api/activities/${actId}`)
    .set('Authorization', `Bearer ${tokenB}`)
    .expect(404);

  await request(app)
    .delete(`/api/activities/${actId}`)
    .set('Authorization', `Bearer ${tokenA}`)
    .expect(200);
});

test('actividades: validaciones (tipo desconocido, custom sin MET, minutos fuera de rango)', async () => {
  const token = await loginToken(validUser.email, validUser.password);
  const auth = { Authorization: `Bearer ${token}` };

  await request(app)
    .post('/api/activities')
    .set(auth)
    .send({ type: 'inventado', minutes: 30, weightKg: 70 })
    .expect(400);
  await request(app)
    .post('/api/activities')
    .set(auth)
    .send({ type: 'custom', label: 'Mi deporte', minutes: 30, weightKg: 70 })
    .expect(400);
  await request(app)
    .post('/api/activities')
    .set(auth)
    .send({ type: 'padel', minutes: 0, weightKg: 70 })
    .expect(400);

  const custom = await request(app)
    .post('/api/activities')
    .set(auth)
    .send({ type: 'custom', label: 'Mi deporte', met: 6, minutes: 60, weightKg: 70, occurredOn: '2026-01-16' })
    .expect(201);
  assert.equal(custom.body.kcal_est, 420);
  assert.equal(custom.body.label, 'Mi deporte');

  await request(app).get('/api/activities').expect(401);
});

test('daily-logs: PUT upsert + GET por fecha, ownership y fecha invalida', async () => {
  const token = await loginToken(validUser.email, validUser.password);
  const other = await request(app)
    .post('/api/register')
    .send({ email: 'tercera@example.com', password: 'secreto123' })
    .expect(201);

  await request(app)
    .put('/api/daily-logs/2026-01-15')
    .set('Authorization', `Bearer ${token}`)
    .send({ consumed: { desayuno: { nombre: 'Tostadas', kcal: 300 } } })
    .expect(200);

  const got = await request(app)
    .get('/api/daily-logs/2026-01-17')
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  assert.deepEqual(got.body.consumed, {});

  const got2 = await request(app)
    .get('/api/daily-logs/2026-01-15')
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  assert.equal(got2.body.consumed.desayuno.nombre, 'Tostadas');

  // Upsert: segunda escritura sustituye, no duplica
  await request(app)
    .put('/api/daily-logs/2026-01-15')
    .set('Authorization', `Bearer ${token}`)
    .send({ consumed: {} })
    .expect(200);

  const ajeno = await request(app)
    .get('/api/daily-logs/2026-01-15')
    .set('Authorization', `Bearer ${other.body.token}`)
    .expect(200);
  assert.deepEqual(ajeno.body.consumed, {});

  await request(app)
    .get('/api/daily-logs/15-01-2026')
    .set('Authorization', `Bearer ${token}`)
    .expect(400);
});

test('rutinas: CRUD completo con ownership y validacion', async () => {
  const tokenA = await loginToken(validUser.email, validUser.password);
  const other = await request(app)
    .post('/api/register')
    .send({ email: 'cuarta@example.com', password: 'secreto123' })
    .expect(201);
  const tokenB = other.body.token;
  const authA = { Authorization: `Bearer ${tokenA}` };

  const payload = {
    name: 'Empuje en casa',
    location: 'casa',
    exercises: [
      { exerciseId: 'flexiones', nombre: 'Flexiones', sets: 3, reps: '10-20', weightKg: null },
      { exerciseId: 'press-hombro-mancuernas', nombre: 'Press de hombro con mancuernas', sets: 3, reps: 12, weightKg: 10 },
    ],
  };

  const created = await request(app).post('/api/routines').set(authA).send(payload).expect(201);
  assert.equal(created.body.name, 'Empuje en casa');
  assert.equal(created.body.exercises.length, 2);
  assert.equal(created.body.exercises[1].reps, '12'); // reps numerico se normaliza a texto
  const rid = created.body.id;

  const list = await request(app).get('/api/routines').set(authA).expect(200);
  assert.equal(list.body.routines.length, 1);
  assert.equal(list.body.routines[0].exercise_count, 2);
  assert.equal(list.body.routines[0].exercises, undefined);

  // Otro usuario no ve, actualiza ni borra la rutina ajena
  const listB = await request(app).get('/api/routines').set('Authorization', `Bearer ${tokenB}`).expect(200);
  assert.equal(listB.body.routines.length, 0);
  await request(app).get(`/api/routines/${rid}`).set('Authorization', `Bearer ${tokenB}`).expect(404);
  await request(app).put(`/api/routines/${rid}`).set('Authorization', `Bearer ${tokenB}`).send(payload).expect(404);

  const updated = await request(app)
    .put(`/api/routines/${rid}`)
    .set(authA)
    .send({ ...payload, name: 'Empuje en casa v2' })
    .expect(200);
  assert.equal(updated.body.name, 'Empuje en casa v2');

  // Validaciones
  await request(app)
    .post('/api/routines')
    .set(authA)
    .send({ name: 'Vacia', location: 'casa', exercises: [] })
    .expect(400);
  await request(app)
    .post('/api/routines')
    .set(authA)
    .send({ name: 'Sets mal', location: 'casa', exercises: [{ exerciseId: 'flexiones', nombre: 'Flexiones', sets: 0, reps: '10' }] })
    .expect(400);
  await request(app)
    .post('/api/routines')
    .set(authA)
    .send({ name: 'Lugar mal', location: 'marte', exercises: payload.exercises })
    .expect(400);

  await request(app).delete(`/api/routines/${rid}`).set(authA).expect(200);
  await request(app).get('/api/routines').expect(401);
});
