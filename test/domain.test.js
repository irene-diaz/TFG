import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { calcularMacros } from '../public/js/domain/macros.js';
import {
  generarMenuSemanal,
  generarListaCompra,
  generarListaPlatos,
  platoCumpleFiltros,
  sustituirPlato,
  totalesDia,
} from '../public/js/domain/menu.js';
import {
  ACTIVITY_CATALOG,
  calcularKcalActividad,
  getActivity,
  resumenDia,
  totalesConsumido,
} from '../public/js/domain/activity.js';
import {
  EXERCISES,
  crearEntradaRutina,
  filterExercises,
  getExercise,
  resumenRutina,
} from '../public/js/domain/exercises.js';
import {
  calcularKcalSesion,
  calcularVolumen,
  ejercicioSesionDesdeEntrada,
  repsIniciales,
  resumenSesion,
  setsDesdeEntrada,
} from '../public/js/domain/sessions.js';
import { generarRutinaSemana } from '../public/js/domain/routineGenerator.js';
import {
  rachaActiva,
  recordsPersonales,
  sugerenciaAjuste,
  tendenciaPeso,
  volumenPorSemana,
} from '../public/js/domain/progress.js';
import { generarPlanEntrenamiento } from '../public/js/domain/training.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const foodData = JSON.parse(fs.readFileSync(path.join(root, 'public/foodData.json'), 'utf8'));

describe('calcularMacros', () => {
  test('hombre, perder peso: deficit del 15% sobre el TDEE', () => {
    const r = calcularMacros({
      sex: 'male',
      age: 25,
      weight: 80,
      height: 180,
      activityFactor: 1.55,
      goal: 'loss',
    });
    assert.equal(r.bmr, 1805);
    assert.equal(r.tdee, 2798);
    assert.equal(r.calories, 2378);
    assert.equal(r.proteinG, 160);
    assert.equal(r.fatG, 66);
    assert.equal(r.carbsG, 286);
  });

  test('hombre, ganar masa: superavit del 15%', () => {
    const r = calcularMacros({
      sex: 'male',
      age: 25,
      weight: 80,
      height: 180,
      activityFactor: 1.55,
      goal: 'gain',
    });
    assert.equal(r.calories, 3217);
    assert.equal(r.carbsG, 443);
  });

  test('mujer, mantener: formula Mifflin-St Jeor con -161', () => {
    const r = calcularMacros({
      sex: 'female',
      age: 40,
      weight: 60,
      height: 165,
      activityFactor: 1.2,
      goal: 'maintain',
    });
    assert.equal(r.bmr, 1270);
    assert.equal(r.calories, 1524);
    assert.equal(r.proteinG, 120);
  });

  test('las kcal de macros cuadran con las calorias objetivo (±2 por redondeos)', () => {
    const r = calcularMacros({
      sex: 'female',
      age: 30,
      weight: 70,
      height: 170,
      activityFactor: 1.725,
      goal: 'loss',
    });
    const total = r.proteinCal + r.fatCal + r.carbsG * 4;
    assert.ok(Math.abs(total - r.calories) <= 2, `${total} vs ${r.calories}`);
  });
});

describe('generarMenuSemanal', () => {
  const macros = { calories: 2200 };

  test('genera 7 dias con las 6 comidas', () => {
    const semana = generarMenuSemanal(macros, foodData);
    assert.equal(Object.keys(semana).length, 7);
    for (const dia of Object.values(semana)) {
      assert.deepEqual(Object.keys(dia).sort(), [
        'almuerzo',
        'cena',
        'desayuno',
        'media_manana',
        'merienda',
        'snacks',
      ]);
    }
  });

  test('no repite plato en la misma categoria durante la semana', () => {
    const semana = generarMenuSemanal(macros, foodData);
    for (const categoria of ['desayuno', 'almuerzo', 'cena']) {
      const nombres = Object.values(semana).map((d) => d[categoria][0].nombre);
      assert.equal(new Set(nombres).size, 7, `${categoria} repite: ${nombres.join(', ')}`);
    }
  });

  test('categoria sin datos -> plato no disponible, sin romper', () => {
    const semana = generarMenuSemanal(macros, {});
    assert.equal(semana['Día 1'].almuerzo[0].nombre, 'Plato no disponible');
  });

  test('las raciones se escalan al objetivo: un dia suma cerca de las kcal buscadas', () => {
    for (const objetivo of [1600, 2800, 3300]) {
      const semana = generarMenuSemanal({ calories: objetivo }, foodData);
      const total = totalesDia(semana['Día 1']).kcal;
      assert.ok(
        Math.abs(total - objetivo) / objetivo < 0.15,
        `objetivo ${objetivo}, dia suma ${total}`,
      );
    }
  });

  test('totalesDia suma kcal y macros de todo el dia', () => {
    const totales = totalesDia({
      desayuno: [{ nombre: 'A', macros: { kcal: 300, protein: 18, fat: 12, carbs: 30 } }],
      cena: [{ nombre: 'B', macros: { kcal: 260, protein: 26, fat: 4, carbs: 32 } }],
    });
    assert.deepEqual(totales, { kcal: 560, protein: 44, fat: 16, carbs: 62 });
    assert.deepEqual(totalesDia({}), { kcal: 0, protein: 0, fat: 0, carbs: 0 });
  });

  test('generarListaPlatos cuenta repeticiones por comida', () => {
    const semana = generarMenuSemanal(macros, foodData);
    const lista = generarListaPlatos(semana);
    const totalVeces = Object.values(lista).flat().reduce((sum, p) => sum + p.veces, 0);
    assert.equal(totalVeces, 7 * 6);
    assert.ok(lista.desayuno.every((p) => p.veces === 1));
  });

  test('sustituirPlato cambia el plato sin repetir en la semana ni mutar el original', () => {
    const semana = generarMenuSemanal(macros, foodData);
    const original = semana['Día 1'].desayuno[0].nombre;
    const nueva = sustituirPlato(semana, 'Día 1', 'desayuno', foodData, 330);
    assert.notEqual(nueva['Día 1'].desayuno[0].nombre, original);
    assert.equal(semana['Día 1'].desayuno[0].nombre, original);
    const nombresDesayuno = Object.values(nueva).map((d) => d.desayuno[0].nombre);
    assert.equal(new Set(nombresDesayuno).size, 7);
  });

  test('sustituirPlato sin alternativas devuelve copia igual, sin romper', () => {
    const semana = { 'Día 1': { desayuno: [{ nombre: 'unico', macros: { kcal: 100 } }] } };
    const nueva = sustituirPlato(semana, 'Día 1', 'desayuno', { desayuno: { unico: { kcal: 100 } } }, 100);
    assert.equal(nueva['Día 1'].desayuno[0].nombre, 'unico');
    assert.deepEqual(sustituirPlato(semana, 'Día 9', 'cena', foodData), semana);
  });
});

describe('actividades (catalogo, kcal y balance)', () => {
  test('el catalogo incluye padel y entrenamiento en casa con METs por intensidad', () => {
    assert.equal(getActivity('padel').label, 'Pádel');
    assert.equal(getActivity('padel').mets.normal, 7);
    assert.equal(getActivity('casa').label, 'Entrenamiento en casa');
    assert.equal(getActivity('custom').mets, null);
    assert.equal(getActivity('no-existe'), null);
    assert.ok(ACTIVITY_CATALOG.length >= 15);
  });

  test('calcularKcalActividad: MET x peso x horas, redondeando', () => {
    // Pádel normal (7 MET) 90 min a 80 kg -> 7 * 80 * 1.5 = 840
    assert.deepEqual(
      calcularKcalActividad({ tipo: 'padel', intensidad: 'normal', minutos: 90, pesoKg: 80 }),
      { kcal: 840, met: 7 },
    );
    // Intensidad por defecto: normal
    assert.equal(calcularKcalActividad({ tipo: 'casa', minutos: 30, pesoKg: 70 }).met, 5.5);
  });

  test('custom exige MET manual en rango; entradas invalidas -> null', () => {
    assert.equal(calcularKcalActividad({ tipo: 'custom', minutos: 60, pesoKg: 70 }), null);
    assert.equal(
      calcularKcalActividad({ tipo: 'custom', minutos: 60, pesoKg: 70, met: 6 }).kcal,
      420,
    );
    assert.equal(calcularKcalActividad({ tipo: 'padel', minutos: 0, pesoKg: 70 }), null);
    assert.equal(calcularKcalActividad({ tipo: 'padel', minutos: 60, pesoKg: 0 }), null);
    assert.equal(calcularKcalActividad({ tipo: 'inventado', minutos: 60, pesoKg: 70 }), null);
    assert.equal(
      calcularKcalActividad({ tipo: 'padel', intensidad: 'extrema', minutos: 60, pesoKg: 70 }),
      null,
    );
  });

  test('resumenDia: restante = objetivo - comido + quemado', () => {
    const r = resumenDia({
      objetivoKcal: 2500,
      comidoKcal: 900,
      actividades: [{ kcal_est: 840, minutes: 90 }, { kcal: 200, minutes: 30 }],
    });
    assert.equal(r.quemadoKcal, 1040);
    assert.equal(r.minutos, 120);
    assert.equal(r.restanteKcal, 2640);
  });

  test('totalesConsumido suma los snapshots marcados', () => {
    const t = totalesConsumido({
      desayuno: { nombre: 'A', kcal: 300, protein: 18, fat: 12, carbs: 30 },
      cena: { nombre: 'B', kcal: 260, protein: 26, fat: 4, carbs: 32 },
    });
    assert.deepEqual(t, { kcal: 560, protein: 44, fat: 16, carbs: 62 });
    assert.deepEqual(totalesConsumido(null), { kcal: 0, protein: 0, fat: 0, carbs: 0 });
  });
});

describe('biblioteca de ejercicios', () => {
  test('hay 70+ ejercicios, ids unicos y grupos validos', () => {
    assert.ok(EXERCISES.length >= 70, `solo hay ${EXERCISES.length}`);
    assert.equal(new Set(EXERCISES.map((e) => e.id)).size, EXERCISES.length);
    const grupos = ['Pierna', 'Empuje', 'Tirón', 'Core', 'Cardio / Full body'];
    assert.ok(EXERCISES.every((e) => grupos.includes(e.grupo)));
    assert.ok(EXERCISES.every((e) => e.entorno.length >= 1 && e.series >= 1 && e.reps));
  });

  test('hay ejercicios de casa sin material y de gimnasio', () => {
    const casa = filterExercises({ entorno: 'casa' });
    assert.ok(casa.length >= 25);
    assert.ok(casa.some((e) => e.id === 'flexiones'));
    assert.ok(filterExercises({ entorno: 'gimnasio' }).some((e) => e.id === 'press-banca'));
    assert.ok(!filterExercises({ entorno: 'casa' }).some((e) => e.id === 'prensa-piernas'));
  });

  test('filtrar por texto ignora tildes y por grupo', () => {
    assert.deepEqual(filterExercises({ texto: 'banca' }).map((e) => e.id), ['press-banca']);
    assert.equal(filterExercises({ texto: 'tiron' }).length, filterExercises({ grupo: 'Tirón' }).length);
    assert.ok(filterExercises({ texto: 'press', grupo: 'Empuje' }).length >= 3);
  });

  test('crearEntradaRutina y resumenRutina', () => {
    const entrada = crearEntradaRutina(getExercise('press-banca'));
    assert.deepEqual(entrada, {
      exerciseId: 'press-banca',
      nombre: 'Press de banca con barra',
      sets: 4,
      reps: '8-10',
      weightKg: null,
    });
    assert.equal(crearEntradaRutina(null), null);
    assert.deepEqual(
      resumenRutina([entrada, { sets: 3 }, { sets: 'x' }]),
      { ejercicios: 3, seriesTotales: 7 },
    );
  });
});

describe('sesiones (volumen, kcal y conversion rutina->sets)', () => {
  test('calcularVolumen solo suma series hechas', () => {
    const ejercicios = [
      { sets: [{ kg: 60, reps: 10, done: true }, { kg: 60, reps: 8, done: true }, { kg: 60, reps: 5, done: false }] },
      { sets: [{ kg: null, reps: 20, done: true }] },
    ];
    assert.equal(calcularVolumen(ejercicios), 60 * 10 + 60 * 8);
    assert.equal(calcularVolumen([]), 0);
  });

  test('calcularKcalSesion por MET segun ubicacion y validacion', () => {
    // Gimnasio: MET 5 x 80 kg x 1 h = 400 | Casa: MET 5.5
    assert.equal(calcularKcalSesion({ location: 'gimnasio', weightKg: 80, durationMin: 60 }), 400);
    assert.equal(calcularKcalSesion({ location: 'casa', weightKg: 80, durationMin: 60 }), 440);
    assert.equal(calcularKcalSesion({ location: 'gimnasio', weightKg: 0, durationMin: 60 }), null);
    assert.equal(calcularKcalSesion({ location: 'gimnasio', weightKg: 80, durationMin: 0 }), null);
  });

  test('repsIniciales: rangos numericos si, textos con unidad no', () => {
    assert.equal(repsIniciales('8-10'), 8);
    assert.equal(repsIniciales('12'), 12);
    assert.equal(repsIniciales('30-45 s'), null);
    assert.equal(repsIniciales('20-30 min'), null);
    assert.equal(repsIniciales(null), null);
  });

  test('setsDesdeEntrada y ejercicioSesionDesdeEntrada', () => {
    const sets = setsDesdeEntrada({ sets: 3, reps: '8-10', weightKg: 60 });
    assert.equal(sets.length, 3);
    assert.deepEqual(sets[0], { kg: 60, reps: 8, rpe: null, done: false });

    const ex = ejercicioSesionDesdeEntrada(
      crearEntradaRutina(getExercise('press-banca')),
      getExercise('press-banca'),
    );
    assert.equal(ex.grupo, 'Empuje');
    assert.equal(ex.restSec, 90);
    assert.equal(ex.sets.length, 4);
    assert.deepEqual(ex.previous, []);
    assert.equal(resumenSesion([ex]).ejercicios, 1);
  });
});

describe('generador de rutina semanal', () => {
  test('auto con 4 dias genera Torso/Pierna x2 con 4 rutinas', () => {
    const { split, rutinas } = generarRutinaSemana({ dias: 4, ubicacion: 'gimnasio' });
    assert.equal(split, 'Torso / Pierna');
    assert.equal(rutinas.length, 4);
    assert.match(rutinas[0].name, /Torso/);
    assert.match(rutinas[1].name, /Pierna/);
    assert.equal(rutinas[0].location, 'gimnasio');
    assert.ok(rutinas.every((r) => r.exercises.length === 5)); // intermedio
  });

  test('auto con 1-3 dias es full body; con 6 es PPL x2', () => {
    assert.equal(generarRutinaSemana({ dias: 1 }).split, 'Full body');
    assert.equal(generarRutinaSemana({ dias: 3 }).rutinas.length, 3);
    const seis = generarRutinaSemana({ dias: 6, preferencia: 'ppl' });
    assert.equal(seis.split, 'Push / Pull / Legs');
    assert.match(seis.rutinas[3].name, /Empuje 2/);
  });

  test('casa sin material: solo ejercicios de peso corporal/muebles', () => {
    const { rutinas } = generarRutinaSemana({
      dias: 3,
      ubicacion: 'casa',
      equipCasa: 'sin-material',
      preferencia: 'fullbody',
    });
    const permitidos = new Set(['Peso corporal', 'Banco o silla', 'Mesa o barra baja']);
    for (const r of rutinas) {
      assert.equal(r.location, 'casa');
      for (const e of r.exercises) {
        assert.ok(permitidos.has(getExercise(e.exerciseId).equipo), `${e.nombre}: ${getExercise(e.exerciseId).equipo}`);
      }
    }
  });

  test('sin ejercicios repetidos dentro de una sesion y nivel ajusta el volumen', () => {
    const principiante = generarRutinaSemana({ dias: 2, nivel: 'principiante' });
    assert.equal(principiante.rutinas[0].exercises.length, 4);
    const avanzado = generarRutinaSemana({ dias: 2, nivel: 'avanzado' });
    assert.equal(avanzado.rutinas[0].exercises.length, 6);
    for (const r of avanzado.rutinas) {
      assert.equal(new Set(r.exercises.map((e) => e.exerciseId)).size, r.exercises.length);
    }
  });

  test('objetivo manda en las reps salvo ejercicios cronometrados', () => {
    const esCronometrado = (e) => /(?:s|min)$/.test(String(getExercise(e.exerciseId).reps).trim());
    const perder = generarRutinaSemana({ dias: 1, objetivo: 'loss' });
    assert.ok(
      perder.rutinas[0].exercises.every((e) => esCronometrado(e) || e.reps === '12-15'),
    );
    const ganar = generarRutinaSemana({ dias: 1, objetivo: 'gain' });
    assert.ok(
      ganar.rutinas[0].exercises.every(
        (e) => (esCronometrado(e) || e.reps === '8-12') && e.sets >= 3,
      ),
    );
    // Una plancha generada conserva segundos, no reps inventadas
    const casa = generarRutinaSemana({ dias: 3, ubicacion: 'casa', equipCasa: 'sin-material' });
    for (const r of casa.rutinas) {
      for (const e of r.exercises) {
        if (getExercise(e.exerciseId).reps.includes(' s')) assert.match(e.reps, /s$/);
      }
    }
  });
});

describe('foodData ampliado y filtros (Fase 5)', () => {
  const datosDe = (categoria, nombre) =>
    Object.entries(foodData[categoria]).find(([k]) => k.replaceAll('_', ' ') === nombre)?.[1];

  test('el dataset tiene 140 platos, todos con ingredientes, tiempo y tags', () => {
    const platos = Object.values(foodData).flatMap((cat) => Object.values(cat));
    assert.ok(platos.length >= 140, `solo hay ${platos.length}`);
    for (const p of platos) {
      assert.ok(p.kcal > 0 && p.tiempo >= 1 && Array.isArray(p.tags));
      assert.ok(Array.isArray(p.ingredientes) && p.ingredientes.length >= 1);
      for (const ing of p.ingredientes) {
        assert.ok(ing.nombre && ing.cantidad > 0 && ing.unidad);
      }
    }
    // Ninguna categoria queda corta para una semana sin repetir
    for (const [cat, dishes] of Object.entries(foodData)) {
      assert.ok(Object.keys(dishes).length >= 14, `${cat} tiene ${Object.keys(dishes).length}`);
    }
  });

  test('filtro vegetariano: toda la semana cumple', () => {
    const semana = generarMenuSemanal({ calories: 2200 }, foodData, { vegetariano: true });
    for (const [dia, comidas] of Object.entries(semana)) {
      for (const [cat, platos] of Object.entries(comidas)) {
        assert.ok(
          platoCumpleFiltros(datosDe(cat, platos[0].nombre), { vegetariano: true }),
          `${dia}/${cat}: ${platos[0].nombre}`,
        );
      }
    }
  });

  test('filtros sin gluten + max 20 min se respetan en las 6 comidas', () => {
    const semana = generarMenuSemanal({ calories: 1800 }, foodData, {
      sinGluten: true,
      maxMinutos: 20,
    });
    for (const comidas of Object.values(semana)) {
      for (const [cat, platos] of Object.entries(comidas)) {
        assert.ok(
          platoCumpleFiltros(datosDe(cat, platos[0].nombre), { sinGluten: true, maxMinutos: 20 }),
          `${cat}: ${platos[0].nombre}`,
        );
      }
    }
  });

  test('sustituirPlato respeta los filtros guardados', () => {
    const semana = generarMenuSemanal({ calories: 2200 }, foodData, { vegetariano: true });
    const nueva = sustituirPlato(semana, 'Día 1', 'cena', foodData, 500, { vegetariano: true });
    assert.ok(
      platoCumpleFiltros(datosDe('cena', nueva['Día 1'].cena[0].nombre), { vegetariano: true }),
    );
  });

  test('generarListaCompra agrega y escala ingredientes por racion', () => {
    const food = {
      cena: {
        plato_a: {
          kcal: 300, protein: 10, fat: 5, carbs: 20, tiempo: 10, tags: [],
          ingredientes: [
            { nombre: 'Pollo', cantidad: 100, unidad: 'g' },
            { nombre: 'Arroz', cantidad: 80, unidad: 'g' },
          ],
        },
        plato_b: {
          kcal: 300, protein: 10, fat: 5, carbs: 20, tiempo: 10, tags: [],
          ingredientes: [{ nombre: 'Pollo', cantidad: 50, unidad: 'g' }],
        },
      },
    };
    const menu = {
      'Día 1': { cena: [{ nombre: 'plato a', macros: { kcal: 600 }, porciones: 2 }] },
      'Día 2': { cena: [{ nombre: 'plato b', macros: { kcal: 150 }, porciones: 0.5 }] },
    };
    const lista = generarListaCompra(menu, food);
    const pollo = lista.find((i) => i.nombre === 'Pollo');
    const arroz = lista.find((i) => i.nombre === 'Arroz');
    assert.equal(pollo.cantidad, 100 * 2 + 50 * 0.5);
    assert.equal(pollo.veces, 2);
    assert.equal(arroz.cantidad, 160);
    assert.deepEqual(generarListaCompra(menu, null), []);
  });
});

describe('progreso (tendencia, ajuste, records, volumen, racha)', () => {
  const log = (fecha, kg) => ({ logged_on: fecha, weight_kg: kg });

  test('tendenciaPeso calcula la pendiente semanal por regresion', () => {
    // -0.5 kg/semana exacto en 15 dias, 4 registros
    const t = tendenciaPeso([
      log('2026-01-01', 80),
      log('2026-01-06', 79.6),
      log('2026-01-11', 79.3),
      log('2026-01-16', 78.9),
    ]);
    assert.ok(t.pendienteKgSemana < -0.4 && t.pendienteKgSemana > -0.6, JSON.stringify(t));
    assert.equal(t.dias, 15);
    assert.equal(tendenciaPeso([log('2026-01-01', 80)]), null);
    assert.equal(tendenciaPeso([]), null);
  });

  test('sugerenciaAjuste: datos insuficientes manda primero', () => {
    const s = sugerenciaAjuste({
      logs: [log('2026-01-01', 80), log('2026-01-03', 79.8)],
      objetivo: 'loss',
      kcalActual: 2000,
    });
    assert.equal(s.accion, 'datos-insuficientes');
  });

  test('sugerenciaAjuste: perder estancado baja 5%, buen ritmo mantiene', () => {
    const plano = [log('2026-01-01', 80), log('2026-01-08', 80), log('2026-01-15', 79.9), log('2026-01-22', 80)];
    const s1 = sugerenciaAjuste({ logs: plano, objetivo: 'loss', kcalActual: 2000 });
    assert.equal(s1.accion, 'bajar');
    assert.equal(s1.kcalSugerida, 1900);

    const bajando = [log('2026-01-01', 80), log('2026-01-08', 79.5), log('2026-01-15', 79), log('2026-01-22', 78.5)];
    const s2 = sugerenciaAjuste({ logs: bajando, objetivo: 'loss', kcalActual: 2000 });
    assert.equal(s2.accion, 'mantener');
  });

  test('sugerenciaAjuste: ganar sin subir sube 5%, mantener inestable corrige y nunca <1200', () => {
    const plano = [log('2026-01-01', 70), log('2026-01-08', 70), log('2026-01-15', 70.1), log('2026-01-22', 70)];
    assert.equal(sugerenciaAjuste({ logs: plano, objetivo: 'gain', kcalActual: 3000 }).accion, 'subir');
    const subiendo = [log('2026-01-01', 70), log('2026-01-08', 70.4), log('2026-01-15', 70.8), log('2026-01-22', 71.2)];
    const s = sugerenciaAjuste({ logs: subiendo, objetivo: 'maintain', kcalActual: 1100 });
    assert.equal(s.accion, 'bajar');
    assert.equal(s.kcalSugerida, 1200);
  });

  test('recordsPersonales: max kg y volumen de serie solo con hechas', () => {
    const records = recordsPersonales([
      {
        exercises: [
          { exerciseId: 'press-banca', nombre: 'Press banca', sets: [{ kg: 60, reps: 10, done: true }, { kg: 70, reps: 5, done: false }] },
          { exerciseId: 'flexiones', nombre: 'Flexiones', sets: [{ kg: null, reps: 20, done: true }] },
        ],
      },
    ]);
    const banca = records.find((r) => r.exerciseId === 'press-banca');
    assert.equal(banca.maxKg, 60);
    assert.equal(banca.maxVolumenSet, 600);
  });

  test('volumenPorSemana agrupa por lunes y rachaActiva cuenta hasta hoy/ayer', () => {
    const weeks = volumenPorSemana(
      [
        { finished_at: '2026-01-13T18:00:00Z', total_volume: 1000 },
        { finished_at: '2026-01-14T18:00:00Z', total_volume: 500 },
        { finished_at: '2026-01-06T18:00:00Z', total_volume: 300 },
      ],
      { semanas: 2, hoy: '2026-01-15' },
    );
    assert.deepEqual(weeks.map((w) => w.volumen), [300, 1500]);
    assert.equal(rachaActiva(['2026-01-13', '2026-01-14', '2026-01-15'], '2026-01-15'), 3);
    assert.equal(rachaActiva(['2026-01-13', '2026-01-14'], '2026-01-15'), 2); // ayer aun cuenta
    assert.equal(rachaActiva(['2026-01-10'], '2026-01-15'), 0);
  });
});

describe('generarPlanEntrenamiento', () => {
  const base = { age: 28, weight: 75, height: 178, activityFactor: 1.55 };

  test('dias 4 y 7 son de descanso', () => {
    const plan = generarPlanEntrenamiento({ ...base, sex: 'male', goal: 'gain' });
    assert.match(plan['Día 4'], /Descanso/);
    assert.match(plan['Día 7'], /Descanso/);
  });

  test('foco segun objetivo', () => {
    assert.match(
      generarPlanEntrenamiento({ ...base, sex: 'male', goal: 'loss' })['Día 1'],
      /Pérdida de peso/,
    );
    assert.match(
      generarPlanEntrenamiento({ ...base, sex: 'male', goal: 'gain' })['Día 1'],
      /Ganancia muscular/,
    );
    assert.match(
      generarPlanEntrenamiento({ ...base, sex: 'male', goal: 'maintain' })['Día 1'],
      /Mantenimiento/,
    );
  });

  test('mujer en ganancia: refuerzo de gluteos', () => {
    const plan = generarPlanEntrenamiento({ ...base, sex: 'female', goal: 'gain' });
    assert.match(plan['Día 1'], /Puente de glúteos/);
  });

  test('sedentario: cardio extra al final', () => {
    const plan = generarPlanEntrenamiento({
      ...base,
      sex: 'male',
      goal: 'maintain',
      activityFactor: 1.2,
    });
    assert.match(plan['Día 1'], /cardio extra/);
  });
});
