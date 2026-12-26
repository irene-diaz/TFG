// Dominio puro: progreso (peso, tendencia, ajuste de kcal, records).
// Sin DOM ni red. Todo son estimaciones a partir de lo registrado;
// las sugerencias son conservadoras (ver sugerenciaAjuste).

import { calcularVolumen } from './sessions.js';

export function pesoDe(log) {
  return Number(log?.weight_kg ?? log?.weight ?? log?.peso);
}

export function fechaDe(log) {
  return String(log?.logged_on || log?.fecha || log?.occurred_on || '').slice(0, 10);
}

function diaMs(iso) {
  return new Date(`${iso}T12:00:00Z`).getTime();
}

export function ordenarLogs(logs = []) {
  return [...logs]
    .filter((l) => fechaDe(l) && Number.isFinite(pesoDe(l)))
    .sort((a, b) => fechaDe(a).localeCompare(fechaDe(b)));
}

// Pendiente por regresion lineal (kg/semana) sobre los registros.
export function tendenciaPeso(logs = []) {
  const pts = ordenarLogs(logs);
  if (pts.length < 2) return null;
  const t0 = diaMs(fechaDe(pts[0]));
  const xs = pts.map((l) => (diaMs(fechaDe(l)) - t0) / 86400000);
  const ys = pts.map(pesoDe);
  const dias = xs[xs.length - 1];
  if (!dias || dias < 1) return null;
  const n = pts.length;
  const meanX = xs.reduce((s, v) => s + v, 0) / n;
  const meanY = ys.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - meanX) * (ys[i] - meanY);
    den += (x - meanX) ** 2;
  });
  if (!den) return null;
  return {
    puntos: n,
    dias: Math.round(dias),
    pendienteKgSemana: Math.round((num / den) * 7 * 100) / 100,
    cambioKg: Math.round((ys[ys.length - 1] - ys[0]) * 10) / 10,
  };
}

// Ajuste adaptativo conservador: exige >=3 registros en >=14 dias y solo
// propone mover las kcal un 5 %. Nunca propone por debajo de 1200 kcal.
export function sugerenciaAjuste({ logs = [], objetivo = 'maintain', kcalActual = 0 } = {}) {
  const t = tendenciaPeso(logs);
  const base = { pendienteKgSemana: t?.pendienteKgSemana ?? null, dias: t?.dias ?? 0, puntos: t?.puntos ?? 0 };
  if (!t || t.puntos < 3 || t.dias < 14) {
    return {
      ...base,
      accion: 'datos-insuficientes',
      pct: 0,
      kcalSugerida: kcalActual || null,
      mensaje:
        'Aun no hay datos suficientes: registra tu peso al menos 14 dias (3+ registros) y te digo si conviene ajustar.',
    };
  }
  const kcal = Number(kcalActual) || 0;
  const conPct = (pct) => (kcal ? Math.max(1200, Math.round(kcal * (1 + pct / 100))) : null);
  const p = t.pendienteKgSemana;

  if (objetivo === 'loss') {
    if (p > -0.1) {
      return {
        ...base, accion: 'bajar', pct: -5, kcalSugerida: conPct(-5),
        mensaje: `Tu peso va casi plano (${p} kg/sem). Baja un 5 % las kcal objetivo y revisa en 2 semanas.`,
      };
    }
    return {
      ...base, accion: 'mantener', pct: 0, kcalSugerida: kcal || null,
      mensaje: `Buen ritmo de perdida (${p} kg/sem). Mantén las kcal actuales.`,
    };
  }
  if (objetivo === 'gain') {
    if (p < 0.05) {
      return {
        ...base, accion: 'subir', pct: 5, kcalSugerida: conPct(5),
        mensaje: `Tu peso casi no sube (${p} kg/sem). Sube un 5 % las kcal objetivo y revisa en 2 semanas.`,
      };
    }
    return {
      ...base, accion: 'mantener', pct: 0, kcalSugerida: kcal || null,
      mensaje: `Ritmo de subida correcto (${p} kg/sem). Mantén las kcal actuales.`,
    };
  }
  // maintain
  if (p > 0.15) {
    return {
      ...base, accion: 'bajar', pct: -5, kcalSugerida: conPct(-5),
      mensaje: `Estando en mantenimiento subes (${p} kg/sem). Baja un 5 % las kcal para estabilizarte.`,
    };
  }
  if (p < -0.15) {
    return {
      ...base, accion: 'subir', pct: 5, kcalSugerida: conPct(5),
      mensaje: `Estando en mantenimiento bajas (${p} kg/sem). Sube un 5 % las kcal para estabilizarte.`,
    };
  }
  return {
    ...base, accion: 'mantener', pct: 0, kcalSugerida: kcal || null,
    mensaje: `Peso estable (${p} kg/sem). Mantén las kcal actuales.`,
  };
}

// Records personales desde el detalle de sesiones guardadas.
export function recordsPersonales(sessions = []) {
  const mapa = new Map();
  for (const session of sessions || []) {
    for (const ex of session?.exercises || []) {
      const fila = mapa.get(ex.exerciseId) || {
        exerciseId: ex.exerciseId,
        nombre: ex.nombre,
        maxKg: 0,
        maxVolumenSet: 0,
      };
      for (const set of ex.sets || []) {
        if (!set?.done) continue;
        const kg = Number(set.kg) || 0;
        fila.maxKg = Math.max(fila.maxKg, kg);
        fila.maxVolumenSet = Math.max(fila.maxVolumenSet, Math.round(kg * (Number(set.reps) || 0)));
      }
      mapa.set(ex.exerciseId, fila);
    }
  }
  return [...mapa.values()].sort((a, b) => b.maxKg - a.maxKg || b.maxVolumenSet - a.maxVolumenSet);
}

export function lunesDe(fechaISO) {
  const d = new Date(`${fechaISO}T12:00:00Z`);
  const shift = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - shift);
  return d.toISOString().slice(0, 10);
}

// Volumen por semana (ultimas N semanas hasta la actual), lunes a domingo.
export function volumenPorSemana(sessions = [], { semanas = 8, hoy } = {}) {
  const hoyISO = hoy || new Date().toISOString().slice(0, 10);
  const lunesHoy = lunesDe(hoyISO);
  const lunesMs = diaMs(lunesHoy);
  const weeks = [];
  for (let i = semanas - 1; i >= 0; i -= 1) {
    const d = new Date(lunesMs - i * 7 * 86400000);
    weeks.push({ semana: d.toISOString().slice(0, 10), volumen: 0 });
  }
  const byWeek = new Map(weeks.map((w) => [w.semana, w]));
  for (const s of sessions || []) {
    const fecha = s.local_date || String(s.finished_at || '').slice(0, 10);
    if (!fecha) continue;
    const key = lunesDe(fecha);
    const fila = byWeek.get(key);
    if (!fila) continue;
    const vol = s.total_volume !== undefined && s.total_volume !== null
      ? Number(s.total_volume) || 0
      : calcularVolumen(s.exercises || []);
    fila.volumen += vol;
  }
  return weeks.map((w) => ({ ...w, volumen: Math.round(w.volumen) }));
}

// Dias consecutivos (hasta hoy o ayer) con actividad registrada.
export function rachaActiva(fechas = [], hoy) {
  const set = new Set((fechas || []).map((f) => String(f).slice(0, 10)));
  const hoyISO = hoy || new Date().toISOString().slice(0, 10);
  const cursor = new Date(`${hoyISO}T12:00:00Z`);
  const iso = (d) => d.toISOString().slice(0, 10);
  if (!set.has(iso(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1); // ayer aun cuenta
  let racha = 0;
  while (set.has(iso(cursor))) {
    racha += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return racha;
}
