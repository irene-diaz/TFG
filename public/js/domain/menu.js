// Dominio puro: generacion de menus desde foodData.
// Mejoras respecto a la version original:
// - Sin variacion por categorias: el fallback tiene la misma estructura.
// - No repite plato en la misma categoria dentro de la semana si es evitable.
// - Elige, entre varias opciones aleatorias, el plato cuyo kcal se acerca
//   mas al objetivo de esa comida (antes los macros objetivo se ignoraban).

export const MEAL_ORDER = ['desayuno', 'almuerzo', 'media_manana', 'cena', 'merienda', 'snacks'];

// Reparto orientativo de calorias entre comidas (suma 1).
const MEAL_SHARE = {
  desayuno: 0.25,
  media_manana: 0.1,
  almuerzo: 0.3,
  merienda: 0.1,
  cena: 0.25,
  snacks: 0,
};

const FALLBACK_FOOD_DATA = {
  desayuno: { tostadas_tomate_jamon: { protein: 18, fat: 12, carbs: 30, kcal: 330 } },
  media_manana: { fruta_nueces: { protein: 6, fat: 12, carbs: 22, kcal: 220 } },
  almuerzo: { pollo_arroz_espinacas: { protein: 35, fat: 8, carbs: 45, kcal: 380 } },
  merienda: { yogurt_proteico: { protein: 20, fat: 2, carbs: 8, kcal: 140 } },
  cena: { pescado_plancha_ensalada: { protein: 30, fat: 6, carbs: 18, kcal: 260 } },
  snacks: { manzana_cacahuete: { protein: 6, fat: 9, carbs: 28, kcal: 220 } },
};

export async function loadFoodData(url = '/foodData.json') {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn('No se pudo cargar foodData.json; usando datos de respaldo.', err);
    return FALLBACK_FOOD_DATA;
  }
}

function pickDish(categoria, foodData, usedInCategory, targetKcal) {
  const platos = foodData[categoria];
  if (!platos || Object.keys(platos).length === 0) {
    return { nombre: 'Plato no disponible', macros: { protein: 0, fat: 0, carbs: 0, kcal: 0 } };
  }
  let keys = Object.keys(platos).filter((k) => !usedInCategory.has(k));
  if (keys.length === 0) {
    usedInCategory.clear();
    keys = Object.keys(platos);
  }
  // Muestra aleatoria de hasta 3 candidatas; gana la de kcal mas parecida al objetivo.
  const sample = keys.sort(() => Math.random() - 0.5).slice(0, 3);
  let best = sample[0];
  for (const key of sample) {
    if (Math.abs(platos[key].kcal - targetKcal) < Math.abs(platos[best].kcal - targetKcal)) {
      best = key;
    }
  }
  usedInCategory.add(best);
  return { nombre: best.replace(/_/g, ' '), macros: platos[best] };
}

export function generarMenuDiario(macrosObjetivo, foodData, usedByCategory = {}) {
  const menu = {};
  for (const categoria of MEAL_ORDER) {
    if (!usedByCategory[categoria]) usedByCategory[categoria] = new Set();
    const target = (macrosObjetivo?.calories || 0) * (MEAL_SHARE[categoria] || 0);
    menu[categoria] = [pickDish(categoria, foodData, usedByCategory[categoria], target)];
  }
  return menu;
}

export function generarMenuSemanal(macrosObjetivo, foodData) {
  const usedByCategory = {};
  const semana = {};
  for (let dia = 1; dia <= 7; dia++) {
    semana[`Día ${dia}`] = generarMenuDiario(macrosObjetivo, foodData, usedByCategory);
  }
  return semana;
}
