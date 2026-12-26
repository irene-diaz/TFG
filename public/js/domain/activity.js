// Dominio puro: catalogo de actividades y estimacion de kcal quemadas.
// Sin DOM ni red: testeable desde Node. Las kcal son ESTIMACIONES por MET
// (formula: MET x peso(kg) x horas); nunca una medicion.

export const ACTIVITY_INTENSITIES = ['suave', 'normal', 'intenso'];

// mets: valor por intensidad sobre la misma actividad. Valores orientativos
// estandar (compendio de actividades): sirven como punto de partida, no
// como prescripcion. El servidor mantiene su propia copia en
// src/routes/activities.js y recalcula siempre las kcal.
export const ACTIVITY_CATALOG = [
  { key: 'padel', label: 'Pádel', categoria: 'Deportes', mets: { suave: 5.5, normal: 7, intenso: 8.5 } },
  { key: 'tenis', label: 'Tenis', categoria: 'Deportes', mets: { suave: 6, normal: 7.3, intenso: 9 } },
  { key: 'futbol', label: 'Fútbol', categoria: 'Deportes', mets: { suave: 6, normal: 7.5, intenso: 10 } },
  { key: 'baloncesto', label: 'Baloncesto', categoria: 'Deportes', mets: { suave: 5.5, normal: 7, intenso: 9.5 } },
  { key: 'boxeo', label: 'Boxeo / artes marciales', categoria: 'Deportes', mets: { suave: 6, normal: 8, intenso: 10.5 } },
  { key: 'escalada', label: 'Escalada', categoria: 'Deportes', mets: { suave: 5, normal: 6.5, intenso: 8.5 } },

  { key: 'gimnasio', label: 'Gimnasio (fuerza)', categoria: 'Entrenamiento', mets: { suave: 3.5, normal: 5, intenso: 6 } },
  { key: 'casa', label: 'Entrenamiento en casa', categoria: 'Entrenamiento', mets: { suave: 4, normal: 5.5, intenso: 7.5 } },
  { key: 'hiit', label: 'HIIT / CrossFit', categoria: 'Entrenamiento', mets: { suave: 6.5, normal: 8.5, intenso: 11 } },
  { key: 'yoga', label: 'Yoga', categoria: 'Entrenamiento', mets: { suave: 2, normal: 2.5, intenso: 3.5 } },
  { key: 'pilates', label: 'Pilates', categoria: 'Entrenamiento', mets: { suave: 2.5, normal: 3, intenso: 4 } },

  { key: 'correr', label: 'Correr', categoria: 'Aire libre', mets: { suave: 8, normal: 9.8, intenso: 12 } },
  { key: 'caminar', label: 'Caminar', categoria: 'Aire libre', mets: { suave: 2.8, normal: 3.5, intenso: 5 } },
  { key: 'senderismo', label: 'Senderismo', categoria: 'Aire libre', mets: { suave: 4.5, normal: 5.5, intenso: 7 } },
  { key: 'ciclismo', label: 'Ciclismo', categoria: 'Aire libre', mets: { suave: 5, normal: 6.8, intenso: 10 } },
  { key: 'natacion', label: 'Natación', categoria: 'Aire libre', mets: { suave: 5, normal: 6.5, intenso: 9 } },
  { key: 'remo', label: 'Remo', categoria: 'Aire libre', mets: { suave: 5.5, normal: 7, intenso: 9 } },

  { key: 'custom', label: 'Otra actividad', categoria: 'Otra', mets: null },
];

export function getActivity(key) {
  return ACTIVITY_CATALOG.find((a) => a.key === key) || null;
}

export function metPara(tipo, intensidad) {
  const act = getActivity(tipo);
  if (!act?.mets) return null;
  return act.mets[intensidad] ?? act.mets.normal;
}

export function esEntradaValida({ minutos, pesoKg }) {
  const min = Number(minutos);
  const peso = Number(pesoKg);
  return (
    Number.isFinite(min) && min >= 1 && min <= 1440 &&
    Number.isFinite(peso) && peso >= 20 && peso <= 500
  );
}

// Devuelve null si la entrada no es calculable (tipo desconocido, MET manual
// fuera de rango o minutos/peso invalidos). Acepta `met` explicito solo
// para actividades 'custom'; en el resto manda el catalogo.
export function calcularKcalActividad({ tipo, intensidad = 'normal', minutos, pesoKg, met } = {}) {
  if (!esEntradaValida({ minutos, pesoKg })) return null;
  if (!ACTIVITY_INTENSITIES.includes(intensidad)) return null;
  let metUsado = metPara(tipo, intensidad);
  if (tipo === 'custom') {
    metUsado = Number(met);
    if (!Number.isFinite(metUsado) || metUsado < 1 || metUsado > 20) return null;
  }
  if (!metUsado) return null;
  const kcal = Math.round(metUsado * Number(pesoKg) * (Number(minutos) / 60));
  return { kcal, met: metUsado };
}

// Balance del dia: lo que queda = objetivo - comido + quemado (estimado).
export function resumenDia({ objetivoKcal = 0, comidoKcal = 0, actividades = [] } = {}) {
  const quemadoKcal = actividades.reduce((sum, a) => sum + (Number(a?.kcal_est) || Number(a?.kcal) || 0), 0);
  const minutos = actividades.reduce((sum, a) => sum + (Number(a?.minutes) || 0), 0);
  const objetivo = Number(objetivoKcal) || 0;
  const comido = Number(comidoKcal) || 0;
  return {
    objetivoKcal: objetivo,
    comidoKcal: comido,
    quemadoKcal,
    minutos,
    restanteKcal: objetivo - comido + quemadoKcal,
  };
}

// Totales de las comidas marcadas como comidas en un daily-log (snapshot).
export function totalesConsumido(consumed = {}) {
  const totales = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
  for (const plato of Object.values(consumed || {})) {
    totales.kcal += Number(plato?.kcal) || 0;
    totales.protein += Number(plato?.protein) || 0;
    totales.fat += Number(plato?.fat) || 0;
    totales.carbs += Number(plato?.carbs) || 0;
  }
  return totales;
}
