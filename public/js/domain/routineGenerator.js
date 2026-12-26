// Dominio puro: generador de rutinas semanales a partir de la biblioteca.
// Sin DOM ni red y determinista (sin Math.random): la misma entrada
// produce la misma semana, lo que permite testear las reglas.

import { EXERCISES, crearEntradaRutina } from './exercises.js';

const SIN_MATERIAL_EQUIPOS = new Set(['Peso corporal', 'Banco o silla', 'Mesa o barra baja']);

const PATTERNS = {
  fullbody: [
    { name: 'Full body A', slots: ['Pierna', 'Empuje', 'Tirón', 'Core', 'Pierna'] },
    { name: 'Full body B', slots: ['Empuje', 'Pierna', 'Tirón', 'Core', 'Empuje'] },
    { name: 'Full body C', slots: ['Tirón', 'Pierna', 'Empuje', 'Core', 'Pierna'] },
  ],
  ppl: [
    { name: 'Empuje', slots: ['Empuje', 'Empuje', 'Empuje', 'Core'] },
    { name: 'Tirón', slots: ['Tirón', 'Tirón', 'Tirón', 'Core'] },
    { name: 'Pierna', slots: ['Pierna', 'Pierna', 'Pierna', 'Core'] },
  ],
  'torso-pierna': [
    { name: 'Torso', slots: ['Empuje', 'Tirón', 'Empuje', 'Tirón', 'Core'] },
    { name: 'Pierna', slots: ['Pierna', 'Pierna', 'Pierna', 'Pierna', 'Core'] },
  ],
};

function poolPara({ ubicacion = 'gimnasio', equipCasa = 'con-material' } = {}) {
  if (ubicacion === 'casa') {
    return EXERCISES.filter(
      (e) =>
        e.entorno.includes('casa') &&
        (equipCasa !== 'sin-material' || SIN_MATERIAL_EQUIPOS.has(e.equipo)),
    );
  }
  if (ubicacion === 'mixta') return [...EXERCISES];
  return EXERCISES.filter((e) => e.entorno.includes('gimnasio'));
}

function resolveSplit(preferencia, dias) {
  if (preferencia === 'fullbody' || preferencia === 'ppl' || preferencia === 'torso-pierna') {
    return preferencia;
  }
  if (dias >= 6) return 'ppl';
  if (dias === 5) return 'hibrido';
  if (dias === 4) return 'torso-pierna';
  return 'fullbody';
}

function sesionesBase(splitKey, dias) {
  if (splitKey === 'hibrido') {
    return [
      PATTERNS.ppl[0],
      PATTERNS.ppl[1],
      PATTERNS.ppl[2],
      PATTERNS['torso-pierna'][0],
      PATTERNS['torso-pierna'][1],
    ].slice(0, dias);
  }
  const pattern = PATTERNS[splitKey];
  const sesiones = [];
  for (let i = 0; i < dias; i += 1) {
    const base = pattern[i % pattern.length];
    const cycle = Math.floor(i / pattern.length);
    sesiones.push({
      name: cycle > 0 ? `${base.name} ${cycle + 1}` : base.name,
      slots: base.slots,
    });
  }
  return sesiones;
}

const SPLIT_LABELS = {
  fullbody: 'Full body',
  ppl: 'Push / Pull / Legs',
  'torso-pierna': 'Torso / Pierna',
  hibrido: 'Híbrido (PPL + Torso/Pierna)',
};

function repsSegunObjetivo(objetivo) {
  if (objetivo === 'loss') return '12-15';
  if (objetivo === 'gain') return '8-12';
  return '10-12';
}

function pickExercise(pool, grupo, used, salt) {
  const opciones = pool.filter((e) => e.grupo === grupo);
  if (!opciones.length) return null;
  const start = opciones.length ? (salt * 7) % opciones.length : 0;
  for (let i = 0; i < opciones.length; i += 1) {
    const candidate = opciones[(start + i) % opciones.length];
    if (!used.has(candidate.id)) {
      used.add(candidate.id);
      return candidate;
    }
  }
  return null;
}

export function generarRutinaSemana({
  dias = 3,
  objetivo = 'maintain',
  nivel = 'intermedio',
  ubicacion = 'gimnasio',
  equipCasa = 'con-material',
  preferencia = 'auto',
} = {}) {
  const numDias = Math.max(1, Math.min(6, Math.trunc(Number(dias)) || 3));
  const splitKey = resolveSplit(preferencia, numDias);
  const pool = poolPara({ ubicacion, equipCasa });
  const porSesion =
    nivel === 'principiante' ? 4 : nivel === 'avanzado' ? 6 : 5;
  const reps = repsSegunObjetivo(objetivo);
  const sesiones = sesionesBase(splitKey, numDias);

  const rutinas = sesiones.map((sesion, sIdx) => {
    const used = new Set();
    const entries = [];
    for (let slotIdx = 0; slotIdx < porSesion; slotIdx += 1) {
      const grupo = sesion.slots[slotIdx % sesion.slots.length];
      const ejercicio = pickExercise(pool, grupo, used, sIdx * 3 + slotIdx + 1);
      if (!ejercicio) continue;
      const entrada = crearEntradaRutina(ejercicio);
      entrada.sets = slotIdx < 2 && nivel !== 'principiante' ? 4 : 3;
      // Ejercicios cronometrados (plancha '30-45 s', cardio '20-30 min')
      // conservan su unidad; el resto usa el rango segun objetivo.
      entrada.reps = /(?:s|min)$/.test(String(ejercicio.reps).trim()) ? ejercicio.reps : reps;
      entries.push(entrada);
    }
    return {
      name: `Día ${sIdx + 1} · ${sesion.name}`,
      location: ubicacion,
      exercises: entries,
    };
  });

  return { split: SPLIT_LABELS[splitKey], rutinas };
}
