// Dominio puro: biblioteca de ejercicios y rutinas.
// Sin DOM ni red. Cada ejercicio declara en que entornos se puede hacer
// (gimnasio/casa) para que el generador de la Fase 4 filtre por ubicacion.

export const EXERCISE_GROUPS = ['Pierna', 'Empuje', 'Tirón', 'Core', 'Cardio / Full body'];
export const EXERCISE_ENVIRONMENTS = ['gimnasio', 'casa'];

// series/reps: valores por defecto al añadir a una rutina (editables).
export const EXERCISES = [
  // Pierna
  { id: 'sentadilla-barra', nombre: 'Sentadilla con barra', grupo: 'Pierna', entorno: ['gimnasio'], equipo: 'Barra', series: 4, reps: '8-10' },
  { id: 'sentadilla-frontal', nombre: 'Sentadilla frontal', grupo: 'Pierna', entorno: ['gimnasio'], equipo: 'Barra', series: 3, reps: '8-10' },
  { id: 'prensa-piernas', nombre: 'Prensa de piernas', grupo: 'Pierna', entorno: ['gimnasio'], equipo: 'Máquina', series: 4, reps: '10-12' },
  { id: 'sentadilla-goblet', nombre: 'Sentadilla goblet', grupo: 'Pierna', entorno: ['gimnasio', 'casa'], equipo: 'Mancuerna', series: 3, reps: '10-12' },
  { id: 'sentadilla-peso-corporal', nombre: 'Sentadilla con peso corporal', grupo: 'Pierna', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '15-20' },
  { id: 'zancadas-mancuernas', nombre: 'Zancadas con mancuernas', grupo: 'Pierna', entorno: ['gimnasio', 'casa'], equipo: 'Mancuernas', series: 3, reps: '10-12' },
  { id: 'zancada-bulgara', nombre: 'Zancada búlgara', grupo: 'Pierna', entorno: ['gimnasio', 'casa'], equipo: 'Mancuernas', series: 3, reps: '8-10' },
  { id: 'zancada-inversa', nombre: 'Zancada inversa', grupo: 'Pierna', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '10-12' },
  { id: 'peso-muerto-rumano-barra', nombre: 'Peso muerto rumano con barra', grupo: 'Pierna', entorno: ['gimnasio'], equipo: 'Barra', series: 4, reps: '8-10' },
  { id: 'peso-muerto-mancuernas', nombre: 'Peso muerto con mancuernas', grupo: 'Pierna', entorno: ['gimnasio', 'casa'], equipo: 'Mancuernas', series: 3, reps: '10-12' },
  { id: 'hip-thrust', nombre: 'Hip thrust', grupo: 'Pierna', entorno: ['gimnasio'], equipo: 'Barra', series: 4, reps: '10-12' },
  { id: 'puente-gluteo', nombre: 'Puente de glúteo', grupo: 'Pierna', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '15-20' },
  { id: 'curl-femoral-maquina', nombre: 'Curl femoral en máquina', grupo: 'Pierna', entorno: ['gimnasio'], equipo: 'Máquina', series: 3, reps: '10-12' },
  { id: 'curl-femoral-banda', nombre: 'Curl femoral con banda', grupo: 'Pierna', entorno: ['casa'], equipo: 'Banda elástica', series: 3, reps: '12-15' },
  { id: 'extension-cuadriceps', nombre: 'Extensión de cuádriceps', grupo: 'Pierna', entorno: ['gimnasio'], equipo: 'Máquina', series: 3, reps: '12-15' },
  { id: 'gemelos-maquina', nombre: 'Gemelos en máquina', grupo: 'Pierna', entorno: ['gimnasio'], equipo: 'Máquina', series: 4, reps: '12-15' },
  { id: 'gemelos-casa', nombre: 'Gemelos en casa', grupo: 'Pierna', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '15-20' },
  { id: 'patada-gluteo-polea', nombre: 'Patada de glúteo en polea', grupo: 'Pierna', entorno: ['gimnasio'], equipo: 'Polea', series: 3, reps: '12-15' },
  { id: 'abductor-maquina', nombre: 'Abductor en máquina', grupo: 'Pierna', entorno: ['gimnasio'], equipo: 'Máquina', series: 3, reps: '12-15' },

  // Empuje
  { id: 'press-banca', nombre: 'Press de banca con barra', grupo: 'Empuje', entorno: ['gimnasio'], equipo: 'Barra', series: 4, reps: '8-10' },
  { id: 'press-inclinado-mancuernas', nombre: 'Press inclinado con mancuernas', grupo: 'Empuje', entorno: ['gimnasio'], equipo: 'Mancuernas', series: 4, reps: '8-12' },
  { id: 'press-militar-barra', nombre: 'Press militar con barra', grupo: 'Empuje', entorno: ['gimnasio'], equipo: 'Barra', series: 4, reps: '8-10' },
  { id: 'press-hombro-mancuernas', nombre: 'Press de hombro con mancuernas', grupo: 'Empuje', entorno: ['gimnasio', 'casa'], equipo: 'Mancuernas', series: 3, reps: '8-12' },
  { id: 'press-unilateral-mancuerna', nombre: 'Press unilateral con mancuerna', grupo: 'Empuje', entorno: ['gimnasio', 'casa'], equipo: 'Mancuerna', series: 3, reps: '10-12' },
  { id: 'fondos-paralelas', nombre: 'Fondos en paralelas', grupo: 'Empuje', entorno: ['gimnasio'], equipo: 'Peso corporal', series: 3, reps: '8-12' },
  { id: 'fondos-bancos', nombre: 'Fondos entre bancos', grupo: 'Empuje', entorno: ['casa'], equipo: 'Banco o silla', series: 3, reps: '10-15' },
  { id: 'aperturas-mancuernas', nombre: 'Aperturas con mancuernas', grupo: 'Empuje', entorno: ['gimnasio'], equipo: 'Mancuernas', series: 3, reps: '12-15' },
  { id: 'elevaciones-laterales', nombre: 'Elevaciones laterales', grupo: 'Empuje', entorno: ['gimnasio', 'casa'], equipo: 'Mancuernas', series: 3, reps: '12-15' },
  { id: 'elevaciones-frontales', nombre: 'Elevaciones frontales', grupo: 'Empuje', entorno: ['gimnasio', 'casa'], equipo: 'Mancuernas', series: 3, reps: '12-15' },
  { id: 'press-maquina-hombro', nombre: 'Press de hombro en máquina', grupo: 'Empuje', entorno: ['gimnasio'], equipo: 'Máquina', series: 3, reps: '10-12' },
  { id: 'extension-triceps-polea', nombre: 'Extensiones de tríceps en polea', grupo: 'Empuje', entorno: ['gimnasio'], equipo: 'Polea', series: 3, reps: '10-12' },
  { id: 'press-cerrado', nombre: 'Press cerrado (close grip)', grupo: 'Empuje', entorno: ['gimnasio'], equipo: 'Barra', series: 3, reps: '8-10' },
  { id: 'flexiones', nombre: 'Flexiones', grupo: 'Empuje', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '10-20' },
  { id: 'flexiones-diamante', nombre: 'Flexiones diamante', grupo: 'Empuje', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '8-12' },
  { id: 'pike-pushup', nombre: 'Pike push-up', grupo: 'Empuje', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '8-12' },

  // Tirón
  { id: 'dominadas', nombre: 'Dominadas', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Peso corporal', series: 4, reps: '5-10' },
  { id: 'dominadas-agarre-cerrado', nombre: 'Dominadas agarre cerrado', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Peso corporal', series: 3, reps: '6-10' },
  { id: 'dominadas-asistidas', nombre: 'Dominadas asistidas', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Máquina', series: 3, reps: '8-12' },
  { id: 'jalon-polea-alta', nombre: 'Jalón en polea alta', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Polea', series: 4, reps: '10-12' },
  { id: 'remo-barra', nombre: 'Remo con barra', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Barra', series: 4, reps: '8-10' },
  { id: 'remo-mancuerna', nombre: 'Remo con mancuerna a una mano', grupo: 'Tirón', entorno: ['gimnasio', 'casa'], equipo: 'Mancuerna', series: 3, reps: '10-12' },
  { id: 'remo-polea-baja', nombre: 'Remo en polea baja', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Polea', series: 4, reps: '10-12' },
  { id: 'remo-t-bar', nombre: 'Remo en T', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Barra', series: 3, reps: '10-12' },
  { id: 'face-pull', nombre: 'Face pull', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Polea', series: 3, reps: '12-15' },
  { id: 'pajaros-mancuernas', nombre: 'Pájaros con mancuernas', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Mancuernas', series: 3, reps: '12-15' },
  { id: 'curl-biceps-barra', nombre: 'Curl de bíceps con barra', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Barra', series: 3, reps: '10-12' },
  { id: 'curl-mancuernas', nombre: 'Curl con mancuernas', grupo: 'Tirón', entorno: ['gimnasio', 'casa'], equipo: 'Mancuernas', series: 3, reps: '10-12' },
  { id: 'curl-martillo', nombre: 'Curl martillo', grupo: 'Tirón', entorno: ['gimnasio', 'casa'], equipo: 'Mancuernas', series: 3, reps: '10-12' },
  { id: 'curl-polea', nombre: 'Curl en polea', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Polea', series: 3, reps: '12-15' },
  { id: 'curl-bayesiano', nombre: 'Curl bayesiano en polea', grupo: 'Tirón', entorno: ['gimnasio'], equipo: 'Polea', series: 3, reps: '10-12' },
  { id: 'remo-banda', nombre: 'Remo con banda elástica', grupo: 'Tirón', entorno: ['casa'], equipo: 'Banda elástica', series: 3, reps: '12-15' },
  { id: 'remo-invertido', nombre: 'Remo invertido', grupo: 'Tirón', entorno: ['casa'], equipo: 'Mesa o barra baja', series: 3, reps: '8-12' },
  { id: 'encogimientos-mancuernas', nombre: 'Encogimientos con mancuernas', grupo: 'Tirón', entorno: ['gimnasio', 'casa'], equipo: 'Mancuernas', series: 3, reps: '12-15' },

  // Core
  { id: 'plancha', nombre: 'Plancha', grupo: 'Core', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '30-45 s' },
  { id: 'plancha-lateral', nombre: 'Plancha lateral', grupo: 'Core', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '20-30 s' },
  { id: 'crunch', nombre: 'Crunch abdominal', grupo: 'Core', entorno: ['gimnasio', 'casa'], equipo: 'Peso corporal', series: 3, reps: '15-20' },
  { id: 'crunch-polea', nombre: 'Crunch en polea', grupo: 'Core', entorno: ['gimnasio'], equipo: 'Polea', series: 3, reps: '12-15' },
  { id: 'elevacion-piernas-colgado', nombre: 'Elevación de piernas colgado', grupo: 'Core', entorno: ['gimnasio'], equipo: 'Peso corporal', series: 3, reps: '10-15' },
  { id: 'rueda-abdominal', nombre: 'Rueda abdominal', grupo: 'Core', entorno: ['gimnasio', 'casa'], equipo: 'Rueda', series: 3, reps: '8-12' },
  { id: 'dead-bug', nombre: 'Dead bug', grupo: 'Core', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '10-12' },
  { id: 'bird-dog', nombre: 'Bird dog', grupo: 'Core', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '10-12' },
  { id: 'giro-ruso', nombre: 'Giro ruso', grupo: 'Core', entorno: ['gimnasio', 'casa'], equipo: 'Mancuerna o disco', series: 3, reps: '20' },

  // Cardio / Full body
  { id: 'burpees', nombre: 'Burpees', grupo: 'Cardio / Full body', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '10-15' },
  { id: 'swing-kettlebell', nombre: 'Swing con kettlebell', grupo: 'Cardio / Full body', entorno: ['gimnasio', 'casa'], equipo: 'Kettlebell', series: 4, reps: '12-15' },
  { id: 'thruster-mancuernas', nombre: 'Thruster con mancuernas', grupo: 'Cardio / Full body', entorno: ['gimnasio', 'casa'], equipo: 'Mancuernas', series: 3, reps: '10-12' },
  { id: 'caminata-inclinada', nombre: 'Caminata inclinada en cinta', grupo: 'Cardio / Full body', entorno: ['gimnasio'], equipo: 'Cinta', series: 1, reps: '20-30 min' },
  { id: 'bici-estatica', nombre: 'Bici estática', grupo: 'Cardio / Full body', entorno: ['gimnasio', 'casa'], equipo: 'Bicicleta', series: 1, reps: '20-30 min' },
  { id: 'remo-ergometro', nombre: 'Remo ergómetro', grupo: 'Cardio / Full body', entorno: ['gimnasio'], equipo: 'Remo ergómetro', series: 1, reps: '10-20 min' },
  { id: 'battle-ropes', nombre: 'Battle ropes', grupo: 'Cardio / Full body', entorno: ['gimnasio'], equipo: 'Cuerdas', series: 3, reps: '30-45 s' },
  { id: 'jumping-jacks', nombre: 'Jumping jacks', grupo: 'Cardio / Full body', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '30-45 s' },
  { id: 'mountain-climbers', nombre: 'Mountain climbers', grupo: 'Cardio / Full body', entorno: ['casa'], equipo: 'Peso corporal', series: 3, reps: '30 s' },
  { id: 'farmer-walk', nombre: 'Farmer walk', grupo: 'Cardio / Full body', entorno: ['gimnasio', 'casa'], equipo: 'Mancuernas', series: 3, reps: '40-60 m' },
];

export function getExercise(id) {
  return EXERCISES.find((e) => e.id === id) || null;
}

function sinTildes(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(new RegExp('[\u0300-\u036f]', 'g'), '')
    .toLowerCase();
}

// Filtra por texto (sin tildes), grupo muscular y entorno ('gimnasio'|'casa'|null).
export function filterExercises({ texto = '', grupo = null, entorno = null } = {}) {
  const q = sinTildes(texto.trim());
  return EXERCISES.filter((e) => {
    if (grupo && e.grupo !== grupo) return false;
    if (entorno && !e.entorno.includes(entorno)) return false;
    if (q && !sinTildes(`${e.nombre} ${e.grupo} ${e.equipo}`).includes(q)) return false;
    return true;
  });
}

// Entrada editable de rutina a partir de un ejercicio de la biblioteca.
export function crearEntradaRutina(ejercicio) {
  if (!ejercicio) return null;
  return {
    exerciseId: ejercicio.id,
    nombre: ejercicio.nombre,
    sets: ejercicio.series,
    reps: String(ejercicio.reps),
    weightKg: null,
  };
}

export function resumenRutina(entries = []) {
  return {
    ejercicios: entries.length,
    seriesTotales: entries.reduce((s, e) => s + (Number(e?.sets) || 0), 0),
  };
}
