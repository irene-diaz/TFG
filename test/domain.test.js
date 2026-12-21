import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { calcularMacros } from '../public/js/domain/macros.js';
import { generarMenuSemanal } from '../public/js/domain/menu.js';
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
