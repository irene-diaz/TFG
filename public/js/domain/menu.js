// Dominio puro: generacion de menus desde foodData.
// Mejoras respecto a la version original:
// - Sin variacion por categorias: el fallback tiene la misma estructura.
// - No repite plato en la misma categoria dentro de la semana si es evitable.
// - Elige, entre varias opciones aleatorias, el plato cuyo kcal se acerca
//   mas al objetivo de esa comida (antes los macros objetivo se ignoraban).

export const MEAL_ORDER = ['desayuno', 'media_manana', 'almuerzo', 'merienda', 'cena', 'snacks'];

// Reparto orientativo de calorias entre comidas (suma 1).
export const MEAL_SHARE = {
  desayuno: 0.24,
  media_manana: 0.09,
  almuerzo: 0.29,
  merienda: 0.09,
  cena: 0.24,
  snacks: 0.05,
};

export const MEAL_LABELS = {
  desayuno: 'Desayuno',
  media_manana: 'Media mañana',
  almuerzo: 'Almuerzo',
  merienda: 'Merienda',
  cena: 'Cena',
  snacks: 'Snacks',
};

function nombrePlato(key) {
  return key.replaceAll('_', ' ');
}

// Ajusta la racion de un plato a las kcal objetivo de esa comida.
// Los platos de foodData son raciones de referencia (~150-520 kcal): sin
// este escalado, un objetivo de 3.300 kcal nunca se alcanzaria con platos
// de 300 kcal. El factor se limita a 0,5-2,5 y queda registrado en
// `porciones` para poder mostrarlo en la interfaz.
export function escalarAObjetivo(plato, targetKcal) {
  const kcalBase = Number(plato?.macros?.kcal) || 0;
  const objetivo = Number(targetKcal) || 0;
  if (!plato || !kcalBase || !objetivo) return plato ? { ...plato, macros: { ...(plato.macros || {}) } } : plato;
  const factor = Math.min(2.5, Math.max(0.5, objetivo / kcalBase));
  const round = (n) => Math.round(Number(n) || 0);
  const m = plato.macros;
  return {
    nombre: plato.nombre,
    porciones: Math.round(factor * 100) / 100,
    macros: {
      kcal: round(m.kcal * factor),
      protein: round(m.protein * factor),
      fat: round(m.fat * factor),
      carbs: round(m.carbs * factor),
    },
  };
}

// Suma kcal y macros de todas las comidas de un dia (gobierna vacios con 0).
export function totalesDia(comidas) {
  const totales = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
  for (const platos of Object.values(comidas || {})) {
    for (const plato of platos || []) {
      const m = plato?.macros || {};
      totales.kcal += Number(m.kcal) || 0;
      totales.protein += Number(m.protein) || 0;
      totales.fat += Number(m.fat) || 0;
      totales.carbs += Number(m.carbs) || 0;
    }
  }
  return totales;
}

// Platos unicos de la semana agrupados por comida, con cuantas veces salen.
// foodData no trae ingredientes, asi que la lista es de platos, no inventada.
export function generarListaPlatos(menuSemanal) {
  const grupos = {};
  for (const categoria of MEAL_ORDER) grupos[categoria] = new Map();
  for (const comidas of Object.values(menuSemanal || {})) {
    for (const [categoria, platos] of Object.entries(comidas || {})) {
      if (!grupos[categoria]) grupos[categoria] = new Map();
      for (const plato of platos || []) {
        if (!plato?.nombre || plato.nombre === '-') continue;
        const grupo = grupos[categoria];
        grupo.set(plato.nombre, (grupo.get(plato.nombre) || 0) + 1);
      }
    }
  }
  const lista = {};
  for (const [categoria, grupo] of Object.entries(grupos)) {
    lista[categoria] = [...grupo.entries()]
      .map(([nombre, veces]) => ({ nombre, veces }))
      .sort((a, b) => b.veces - a.veces || a.nombre.localeCompare(b.nombre));
  }
  return lista;
}

// Cambia un plato por otro de la misma categoria, sin repetir ninguno de los
// que ya salen esa semana en esa categoria. Elige el de kcal mas cercano a
// targetKcal (o al plato actual si no se pasa objetivo). Devuelve un menu
// nuevo; nunca muta el recibido. Si no hay alternativa, devuelve copia igual.
export function sustituirPlato(menuSemanal, dia, comida, foodData, targetKcal) {
  const copia = JSON.parse(JSON.stringify(menuSemanal || {}));
  const platos = foodData?.[comida];
  const actual = copia[dia]?.[comida]?.[0];
  if (!platos || !actual) return copia;

  const usados = new Set();
  for (const comidas of Object.values(copia)) {
    const nombre = comidas?.[comida]?.[0]?.nombre;
    if (nombre) usados.add(nombre);
  }

  const objetivo = Number(targetKcal) || Number(actual.macros?.kcal) || 0;
  let mejor = null;
  for (const [key, macros] of Object.entries(platos)) {
    const nombre = nombrePlato(key);
    if (usados.has(nombre)) continue;
    const distancia = Math.abs((Number(macros.kcal) || 0) - objetivo);
    if (!mejor || distancia < mejor.distancia) mejor = { nombre, macros, distancia };
  }
  if (!mejor) return copia;

  copia[dia][comida][0] = escalarAObjetivo({ nombre: mejor.nombre, macros: mejor.macros }, objetivo);
  return copia;
}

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
  return escalarAObjetivo({ nombre: nombrePlato(best), macros: platos[best] }, targetKcal);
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
