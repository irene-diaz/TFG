import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { macrosHtml, menuHtml, trainingHtml, planHtml } from '../public/js/ui/render.js';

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
  test('pestanas Menu (activa) y Entrenamiento (oculta)', () => {
    const html = planHtml({}, {});
    assert.match(html, /plan-tab active/);
    assert.match(html, /data-pane="menu"/);
    assert.match(
      html,
      /data-pane="training" class="tab-pane d-none"|class="tab-pane d-none" data-pane="training"/,
    );
  });
});
