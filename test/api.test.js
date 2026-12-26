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
  await pool.query('TRUNCATE users, profiles, results, activities, daily_logs, routines, sessions, weight_logs RESTART IDENTITY CASCADE');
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

test('sesiones: crear calcula volumen/kcal en servidor, previous, listados por fecha/rango y ownership', async () => {
  const tokenA = await loginToken(validUser.email, validUser.password);
  const other = await request(app)
    .post('/api/register')
    .send({ email: 'quinta@example.com', password: 'secreto123' })
    .expect(201);
  const tokenB = other.body.token;
  const authA = { Authorization: `Bearer ${tokenA}` };

  const payload = {
    name: 'Empuje en casa (test)',
    routineId: null,
    location: 'casa',
    startedAt: '2026-01-15T17:00:00+01:00',
    finishedAt: '2026-01-15T18:00:00+01:00',
    weightKg: 80,
    exercises: [
      {
        exerciseId: 'flexiones',
        nombre: 'Flexiones',
        restSec: 60,
        sets: [
          { kg: null, reps: 15, rpe: 8, done: true },
          { kg: null, reps: 12, rpe: null, done: false },
        ],
      },
      {
        exerciseId: 'press-hombro-mancuernas',
        nombre: 'Press de hombro con mancuernas',
        sets: [{ kg: 10, reps: 10, rpe: 9, done: true }],
      },
    ],
  };

  const created = await request(app).post('/api/sessions').set(authA).send(payload).expect(201);
  // Volumen solo series hechas con kg: 10x10=100. Kcal casa: MET 5.5 x 80 x 1h = 440.
  assert.equal(Number(created.body.total_volume), 100);
  assert.equal(created.body.kcal_est, 440);
  assert.equal(created.body.duration_min, 60);
  assert.equal(created.body.local_date, '2026-01-15');
  const sid = created.body.id;

  // Anterior por ejercicio: devuelve los sets hechos de la ultima sesion
  const prev = await request(app)
    .get('/api/sessions/previous/flexiones')
    .set(authA)
    .expect(200);
  assert.deepEqual(prev.body.sets, [{ kg: null, reps: 15, rpe: 8 }]);
  const prevEmpty = await request(app)
    .get('/api/sessions/previous/press-banca')
    .set(authA)
    .expect(200);
  assert.deepEqual(prevEmpty.body.sets, []);

  // Listado por fecha (Europe/Madrid) con totales para Hoy
  const byDate = await request(app).get('/api/sessions?date=2026-01-15').set(authA).expect(200);
  assert.equal(byDate.body.sessions.length, 1);
  assert.deepEqual(byDate.body.totals, { count: 1, minutes: 60, kcal: 440 });

  // Rango semanal para los dots del historial
  const range = await request(app)
    .get('/api/sessions?from=2026-01-12&to=2026-01-18')
    .set(authA)
    .expect(200);
  assert.equal(range.body.sessions.length, 1);
  assert.equal(range.body.sessions[0].exercises, undefined);
  assert.equal(range.body.sessions[0].exercise_count, 2);

  // Ownership
  await request(app).get(`/api/sessions/${sid}`).set('Authorization', `Bearer ${tokenB}`).expect(404);
  await request(app).delete(`/api/sessions/${sid}`).set('Authorization', `Bearer ${tokenB}`).expect(404);

  const detail = await request(app).get(`/api/sessions/${sid}`).set(authA).expect(200);
  assert.equal(detail.body.exercises.length, 2);
  assert.equal(detail.body.exercises[0].sets[0].done, true);

  await request(app).delete(`/api/sessions/${sid}`).set(authA).expect(200);
  await request(app).get('/api/sessions').expect(401);
});

test('sesiones: validaciones (sin ejercicios, sets vacios, fechas invalidas)', async () => {
  const token = await loginToken(validUser.email, validUser.password);
  const auth = { Authorization: `Bearer ${token}` };
  const base = {
    name: 'Test',
    startedAt: '2026-01-15T17:00:00+01:00',
    finishedAt: '2026-01-15T18:00:00+01:00',
    weightKg: 80,
    exercises: [{ exerciseId: 'flexiones', nombre: 'Flexiones', sets: [{ reps: 10, done: true }] }],
  };

  await request(app)
    .post('/api/sessions')
    .set(auth)
    .send({ ...base, exercises: [] })
    .expect(400);
  await request(app)
    .post('/api/sessions')
    .set(auth)
    .send({ ...base, exercises: [{ exerciseId: 'flexiones', nombre: 'Flexiones', sets: [] }] })
    .expect(400);
  await request(app)
    .post('/api/sessions')
    .set(auth)
    .send({ ...base, startedAt: 'ayer' })
    .expect(400);
  await request(app).get('/api/sessions?date=15-01-2026').set(auth).expect(400);
});

test('weight-logs: upsert por fecha, ownership, validacion y listed por fecha recorre sessions con ejercicios', async () => {
  const tokenA = await loginToken(validUser.email, validUser.password);
  const other = await request(app)
    .post('/api/register')
    .send({ email: 'sexta@example.com', password: 'secreto123' })
    .expect(201);
  const tokenB = other.body.token;
  const authA = { Authorization: `Bearer ${tokenA}` };

  const first = await request(app)
    .post('/api/weight-logs')
    .set(authA)
    .send({ weightKg: 80.5, loggedOn: '2026-01-10' })
    .expect(201);
  assert.equal(first.body.logged_on, '2026-01-10');
  assert.equal(first.body.weight_kg, 80.5);

  // Upsert mismo dia: sustituye, no duplica
  const second = await request(app)
    .post('/api/weight-logs')
    .set(authA)
    .send({ weightKg: 80.1, loggedOn: '2026-01-10' })
    .expect(201);
  assert.equal(second.body.id, first.body.id);

  await request(app).post('/api/weight-logs').set(authA).send({ weightKg: 79.8, loggedOn: '2026-01-17' }).expect(201);

  const list = await request(app).get('/api/weight-logs').set(authA).expect(200);
  assert.equal(list.body.logs.length, 2);
  assert.equal(list.body.logs[0].logged_on, '2026-01-17'); // desc

  const listB = await request(app).get('/api/weight-logs').set('Authorization', `Bearer ${tokenB}`).expect(200);
  assert.equal(listB.body.logs.length, 0);
  await request(app).delete(`/api/weight-logs/${first.body.id}`).set('Authorization', `Bearer ${tokenB}`).expect(404);

  await request(app).post('/api/weight-logs').set(authA).send({ weightKg: 5, loggedOn: '2026-01-18' }).expect(400);
  await request(app).post('/api/weight-logs').set(authA).send({ weightKg: 80, loggedOn: '18-01-2026' }).expect(400);
  await request(app).get('/api/weight-logs').expect(401);

  await request(app).delete(`/api/weight-logs/${first.body.id}`).set(authA).expect(200);

  // withExercises devuelve sesiones con detalle (para records/volumen de Progreso)
  const withEx = await request(app).get('/api/sessions?withExercises=1').set(authA).expect(200);
  assert.ok(Array.isArray(withEx.body.sessions));
  if (withEx.body.sessions.length) assert.ok(Array.isArray(withEx.body.sessions[0].exercises));
});
