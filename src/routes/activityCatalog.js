// Copia CommonJS del catalogo de METs (frontend: public/js/domain/activity.js).
// El servidor recalcula siempre las kcal con esta tabla; si cambia un MET,
// cambiarlo en ambos sitios. Las kcal son estimaciones, no mediciones.
const ACTIVITY_CATALOG = [
  { key: 'padel', label: 'Pádel', mets: { suave: 5.5, normal: 7, intenso: 8.5 } },
  { key: 'tenis', label: 'Tenis', mets: { suave: 6, normal: 7.3, intenso: 9 } },
  { key: 'futbol', label: 'Fútbol', mets: { suave: 6, normal: 7.5, intenso: 10 } },
  { key: 'baloncesto', label: 'Baloncesto', mets: { suave: 5.5, normal: 7, intenso: 9.5 } },
  { key: 'boxeo', label: 'Boxeo / artes marciales', mets: { suave: 6, normal: 8, intenso: 10.5 } },
  { key: 'escalada', label: 'Escalada', mets: { suave: 5, normal: 6.5, intenso: 8.5 } },
  { key: 'gimnasio', label: 'Gimnasio (fuerza)', mets: { suave: 3.5, normal: 5, intenso: 6 } },
  { key: 'casa', label: 'Entrenamiento en casa', mets: { suave: 4, normal: 5.5, intenso: 7.5 } },
  { key: 'hiit', label: 'HIIT / CrossFit', mets: { suave: 6.5, normal: 8.5, intenso: 11 } },
  { key: 'yoga', label: 'Yoga', mets: { suave: 2, normal: 2.5, intenso: 3.5 } },
  { key: 'pilates', label: 'Pilates', mets: { suave: 2.5, normal: 3, intenso: 4 } },
  { key: 'correr', label: 'Correr', mets: { suave: 8, normal: 9.8, intenso: 12 } },
  { key: 'caminar', label: 'Caminar', mets: { suave: 2.8, normal: 3.5, intenso: 5 } },
  { key: 'senderismo', label: 'Senderismo', mets: { suave: 4.5, normal: 5.5, intenso: 7 } },
  { key: 'ciclismo', label: 'Ciclismo', mets: { suave: 5, normal: 6.8, intenso: 10 } },
  { key: 'natacion', label: 'Natación', mets: { suave: 5, normal: 6.5, intenso: 9 } },
  { key: 'remo', label: 'Remo', mets: { suave: 5.5, normal: 7, intenso: 9 } },
];

const INTENSITIES = ['suave', 'normal', 'intenso'];

function getActivity(key) {
  return ACTIVITY_CATALOG.find((a) => a.key === key) || null;
}

module.exports = { ACTIVITY_CATALOG, INTENSITIES, getActivity };
