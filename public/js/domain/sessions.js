// Dominio puro: sesiones de entrenamiento (log tipo Hevy).
// Sin DOM ni red. Volumen y kcal de sesion se calculan aqui y el servidor
// los recalcula con la misma logica sobre lo guardado.

export const SESSION_MET = { gimnasio: 5, casa: 5.5, mixta: 5 };
export const DEFAULT_REST_SEC = 90;

// Volumen total: solo cuentan las series marcadas como hechas (kg x reps).
export function calcularVolumen(ejercicios = []) {
  let total = 0;
  for (const ex of ejercicios || []) {
    for (const set of ex?.sets || []) {
      if (!set?.done) continue;
      total += (Number(set.kg) || 0) * (Number(set.reps) || 0);
    }
  }
  return Math.round(total);
}

export function calcularKcalSesion({ location = 'gimnasio', weightKg, durationMin } = {}) {
  const met = SESSION_MET[location] ?? SESSION_MET.gimnasio;
  const peso = Number(weightKg);
  const mins = Number(durationMin);
  if (!Number.isFinite(peso) || peso < 20 || peso > 500) return null;
  if (!Number.isFinite(mins) || mins < 1 || mins > 1440) return null;
  return Math.round(met * peso * (mins / 60));
}

// Reps de arranque desde la entrada de rutina: '8-10' -> 8. Rangos con
// unidad ('30-45 s', '20-30 min') no son reps: se dejan a null para que
// la persona ponga segundos/minutos segun su ejercicio.
export function repsIniciales(reps) {
  const txt = String(reps ?? '').trim();
  const match = txt.match(/^(\d+)(?:\s*-\s*\d+)?$/);
  return match ? Number(match[1]) : null;
}

export function setsDesdeEntrada(entry) {
  const count = Math.max(1, Math.min(10, Number(entry?.sets) || 1));
  const reps = repsIniciales(entry?.reps);
  return Array.from({ length: count }, () => ({
    kg: entry?.weightKg ?? null,
    reps,
    rpe: null,
    done: false,
  }));
}

export function ejercicioSesionDesdeEntrada(entry, ejercicioCatalogo = null) {
  if (!entry) return null;
  return {
    exerciseId: entry.exerciseId,
    nombre: entry.nombre,
    grupo: ejercicioCatalogo?.grupo || '—',
    restSec: DEFAULT_REST_SEC,
    previous: [],
    sets: setsDesdeEntrada(entry),
  };
}

export function resumenSesion(ejercicios = []) {
  let seriesHechas = 0;
  for (const ex of ejercicios || []) {
    for (const set of ex?.sets || []) if (set?.done) seriesHechas += 1;
  }
  return {
    ejercicios: (ejercicios || []).length,
    seriesHechas,
    volumen: calcularVolumen(ejercicios),
  };
}
