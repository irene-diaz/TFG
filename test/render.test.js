import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { macrosHtml, menuHtml, trainingHtml, planHtml, shoppingHtml } from '../public/js/ui/render.js';
import { activitiesHtml } from '../public/js/ui/activities.js';
import { draftHtml, exerciseCardHtml, routinesListHtml } from '../public/js/ui/routines.js';
import { getExercise } from '../public/js/domain/exercises.js';
import {
  activeExerciseHtml,
  historyHtml,
  mondayOfWeek,
  sessionSummaryHtml,
  weekDotsHtml,
} from '../public/js/ui/sessions.js';
import { generatedHtml } from '../public/js/ui/routineGenerator.js';
import { recordsHtml, weekVolumeHtml, weightChartHtml } from '../public/js/ui/progress.js';

const res = {
  calories: 2378,
  proteinG: 160,
  proteinCal: 640,
  fatG: 66,
  fatCal: 595,
  carbsG: 286,
};

describe('macrosHtml', () => {
  test('pinta donut con 3 segmentos, leyenda con gramos y total de kcal', () => {
    const html = macrosHtml(res);
    assert.equal((html.match(/donut-segment/g) || []).length, 3);
    assert.match(html, /160 g · 640 kcal/);
    assert.match(html, /id="kcalCount"/);
    assert.match(html, />2378</);
    assert.match(html, /donut-legend/);
  });

  test('con bmr/tdee pinta la cadena BMR→TDEE→objetivo y ambas tablas comparativas', () => {
    const html = macrosHtml(
      { ...res, bmr: 1805, tdee: 2798 },
      { weight: 80, goal: 'loss', activityFactor: 1.55 },
    );
    assert.match(html, /BMR 1\.805 kcal/);
    assert.match(html, /TDEE 2\.798 kcal/);
    assert.match(html, /Objetivo 2\.378 kcal/);
    assert.match(html, /Según tu objetivo/);
    assert.match(html, /Tu TDEE según actividad/);
    assert.match(html, /2,0 g\/kg/);
    // La fila del objetivo/actividad elegido va marcada.
    assert.equal((html.match(/is-selected/g) || []).length, 2);
  });

  test('pinta barras de macros con el % de kcal de cada macro', () => {
    const html = macrosHtml(res);
    assert.equal((html.match(/macro-fill fill-/g) || []).length, 3);
    assert.match(html, /macro-bars/);
  });

  test('perfil incompleto (solo kcal) no pinta undefined', () => {
    const html = macrosHtml({ calories: 2000 });
    assert.doesNotMatch(html, /undefined/);
    assert.doesNotMatch(html, /NaN/);
  });

  test('sin bmr/tdee (perfiles antiguos) no rompe ni pinta tablas vacías', () => {
    const html = macrosHtml(res);
    assert.doesNotMatch(html, /calc-chain/);
    assert.doesNotMatch(html, /NaN/);
  });
});

describe('menuHtml', () => {
  test('cards por dia, con chip de kcal y nombres escapados', () => {
    const html = menuHtml({
      'Día 1': {
        desayuno: [{ nombre: '<script>alert(1)</script>', macros: { kcal: 300 } }],
      },
    });
    assert.match(html, /day-card/);
    assert.match(html, /300 kcal/);
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.match(html, /&lt;script&gt;/);
  });

  test('muestra macros del plato, botón de cambio con datos y total del día vs objetivo', () => {
    const html = menuHtml(
      {
        'Día 1': {
          desayuno: [{ nombre: 'Tostadas', macros: { kcal: 300, protein: 18, fat: 12, carbs: 30 } }],
          cena: [{ nombre: 'Merluza', macros: { kcal: 260, protein: 26, fat: 4, carbs: 32 } }],
        },
      },
      2378,
    );
    assert.match(html, /P 18 · G 12 · C 30/);
    assert.match(html, /swap-btn/);
    assert.match(html, /data-dia="Día 1"/);
    assert.match(html, /data-comida="desayuno"/);
    assert.match(html, /Total 560 kcal/);
    assert.match(html, /vs objetivo/);
    assert.match(html, /day-progress/);
    assert.match(html, /width:24%/);
  });
});

describe('menuHtml con fechaInicio y checklist', () => {
  const menu = {
    'Día 1': { desayuno: [{ nombre: 'Tostadas', macros: { kcal: 300, protein: 18, fat: 12, carbs: 30 } }] },
    'Día 2': { desayuno: [{ nombre: 'Avena', macros: { kcal: 310, protein: 12, fat: 8, carbs: 45 } }] },
  };

  test('muestra fecha real por columna y marca la columna de hoy', () => {
    const html = menuHtml(menu, 2000, { fechaInicio: '2026-01-15', hoy: '2026-01-15' });
    assert.match(html, /day-date/);
    assert.match(html, /is-today[^"]*"[^>]*><h6[^>]*>Día 1/);
    // Sin checklist no hay checkboxes
    assert.doesNotMatch(html, /meal-consumed/);
  });

  test('con checklist solo la columna de hoy lleva checkbox, marcado si esta en consumed', () => {
    const html = menuHtml(menu, 2000, {
      fechaInicio: '2026-01-15',
      hoy: '2026-01-15',
      checklist: true,
      consumed: { desayuno: { nombre: 'Tostadas', kcal: 300 } },
    });
    assert.equal((html.match(/meal-consumed/g) || []).length, 1);
    assert.match(html, /data-fecha="2026-01-15" checked/);
  });
});

describe('activitiesHtml', () => {
  test('pinta label, minutos, intensidad, kcal y boton de borrado escapados', () => {
    const html = activitiesHtml([
      { id: 3, label: '<script>x</script>', minutes: 90, intensity: 'normal', kcal_est: 840, occurred_on: '2026-01-15T00:00:00.000Z' },
    ]);
    assert.match(html, /activity-delete/);
    assert.match(html, /data-id="3"/);
    assert.match(html, /840 kcal/);
    assert.ok(!html.includes('<script>x</script>'));
  });

  test('lista vacia -> mensaje de estado', () => {
    assert.match(activitiesHtml([]), /Aun no hay actividades/);
  });
});

describe('rutinas UI', () => {
  test('exerciseCardHtml muestra grupo/entorno/sugerido y boton añadir escapado', () => {
    const html = exerciseCardHtml(getExercise('flexiones'));
    assert.match(html, /Flexiones/);
    assert.match(html, /Casa/);
    assert.match(html, /data-id="flexiones"/);
    assert.doesNotMatch(html, /<script>/);
  });

  test('draftHtml pinta inputs de series/reps/kg con data-idx y controles', () => {
    const html = draftHtml([{ exerciseId: 'flexiones', nombre: 'Flexiones', sets: 3, reps: '10-20', weightKg: null }]);
    assert.match(html, /data-field="sets" value="3"/);
    assert.match(html, /data-field="reps" value="10-20"/);
    assert.match(html, /draft-remove/);
    assert.match(draftHtml([]), /Aun no hay ejercicios/);
  });

  test('routinesListHtml muestra nombre, conteo y botones editar/borrar', () => {
    const html = routinesListHtml([{ id: 7, name: 'Empuje <b>casa</b>', location: 'casa', exercise_count: 4 }]);
    assert.match(html, /routine-load" data-id="7"/);
    assert.match(html, /routine-delete" data-id="7"/);
    assert.match(html, /4 ejercicios/);
    assert.ok(!html.includes('<b>casa</b>'));
    assert.match(routinesListHtml([]), /Todavia no tienes rutinas/);
  });
});

describe('sesiones UI', () => {
  const ex = {
    exerciseId: 'press-banca',
    nombre: 'Press <b>banca</b>',
    grupo: 'Empuje',
    restSec: 120,
    previous: [{ kg: 60, reps: 10, rpe: 8 }],
    sets: [{ kg: 60, reps: 10, rpe: 8, done: true }, { kg: null, reps: null, rpe: null, done: false }],
  };

  test('activeExerciseHtml pinta sets, anterior, descanso y checkbox escapados', () => {
    const html = activeExerciseHtml(ex, 0);
    assert.match(html, /Anterior: 60 kg × 10/);
    assert.match(html, /sess-done" data-ex="0" data-set="0" checked/);
    assert.match(html, /sess-rest" data-ex="0" value="120"/);
    assert.match(html, /sess-add-set/);
    assert.ok(!html.includes('<b>banca</b>'));
  });

  test('historyHtml y sessionSummaryHtml', () => {
    const html = historyHtml([
      { id: 4, name: 'Torso', duration_min: 55, exercise_count: 3, total_volume: 2500, kcal_est: 367, local_date: '2026-01-15' },
    ]);
    assert.match(html, /session-view" data-id="4"/);
    assert.match(html, /2\.500 kg/);
    assert.match(historyHtml([]), /Todavia no hay sesiones/);

    const detail = sessionSummaryHtml({ exercises: [ex] });
    assert.match(detail, /sess-summary/);
    assert.match(detail, /✓/);
  });

  test('weekDotsHtml marca los dias con sesion desde el lunes', () => {
    assert.equal(mondayOfWeek('2026-01-15'), '2026-01-12'); // jueves -> lunes anterior
    const html = weekDotsHtml(new Set(['2026-01-12', '2026-01-15']), '2026-01-12');
    assert.equal((html.match(/week-dot done/g) || []).length, 2);
    assert.match(html, />L</);
  });
});

describe('generatedHtml', () => {
  test('pinta una card por rutina con ejercicios y series x reps escapados', () => {
    const html = generatedHtml([
      { name: 'Día 1 · <b>Full</b>', exercises: [{ nombre: 'Sentadilla <i>x</i>', sets: 4, reps: '8-12' }] },
    ]);
    assert.match(html, /gen-card/);
    assert.match(html, /4×8-12/);
    assert.ok(!html.includes('<b>Full</b>'));
    assert.equal(generatedHtml([]), '');
  });
});

describe('progreso UI', () => {
  test('weightChartHtml pinta polyline con puntos y textos escapados', () => {
    const html = weightChartHtml([
      { logged_on: '2026-01-01', weight_kg: 80 },
      { logged_on: '2026-01-08', weight_kg: 79.5 },
    ]);
    assert.match(html, /weight-chart/);
    assert.match(html, /<polyline/);
    assert.match(weightChartHtml([]), /Registra al menos 2 pesos/);
  });

  test('recordsHtml y weekVolumeHtml', () => {
    assert.match(
      recordsHtml([{ nombre: 'Press <b>x</b>', maxKg: 60, maxVolumenSet: 600 }]),
      /600 kg/,
    );
    assert.ok(!recordsHtml([{ nombre: 'Press <b>x</b>', maxKg: 60, maxVolumenSet: 600 }]).includes('<b>x</b>'));
    assert.match(recordsHtml([]), /records por ejercicio/);
    const bars = weekVolumeHtml([{ semana: '2026-01-05', volumen: 1000 }, { semana: '2026-01-12', volumen: 0 }]);
    assert.match(bars, /week-bars/);
    assert.match(bars, /height:100%/);
  });
});

describe('shoppingHtml', () => {
  test('con foodData lista ingredientes agregados escalados, no platos', () => {
    const food = {
      cena: {
        plato_a: {
          kcal: 300, ingredientes: [{ nombre: 'Pollo', cantidad: 100, unidad: 'g' }],
        },
      },
    };
    const html = shoppingHtml(
      { 'Día 1': { cena: [{ nombre: 'plato a', macros: { kcal: 600 }, porciones: 2 }] } },
      food,
    );
    assert.match(html, /Ingredientes de tu semana/);
    assert.match(html, /Pollo/);
    assert.match(html, /200 g/);
  });

  test('agrupa platos únicos por comida con su conteo semanal', () => {
    const html = shoppingHtml({
      'Día 1': { desayuno: [{ nombre: 'Tostadas', macros: { kcal: 300 } }] },
      'Día 2': { desayuno: [{ nombre: 'Tostadas', macros: { kcal: 300 } }] },
    });
    assert.match(html, /Desayuno/);
    assert.match(html, /Tostadas/);
    assert.match(html, /×2/);
  });
});

describe('trainingHtml', () => {
  test('dia de descanso marcado y dia normal con foco y ejercicios', () => {
    const html = trainingHtml({
      'Día 1': 'Ganancia muscular: Fuerza\n- Sentadillas: 4 series\nNota: Calienta antes.',
      'Día 4': 'Descanso / Movilidad: Estiramientos.',
    });
    assert.match(html, /training-card/);
    assert.match(html, /is-rest/);
    assert.match(html, /rest-badge/);
    assert.match(html, /<strong>Sentadillas:<\/strong> 4 series/);
    assert.match(html, /Calienta antes/);
  });
});

describe('planHtml', () => {
  test('pestanas Menu (activa), Entrenamiento y Lista (ocultas)', () => {
    const html = planHtml({}, {});
    assert.match(html, /plan-tab active/);
    assert.match(html, /data-pane="menu"/);
    assert.match(
      html,
      /data-pane="training" class="tab-pane d-none"|class="tab-pane d-none" data-pane="training"/,
    );
    assert.match(html, /data-tab="shopping"/);
    assert.match(html, /data-pane="shopping"/);
  });
});
