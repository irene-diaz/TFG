import { escapeHtml } from './dom.js';

// Renderizado de resultados. Todo valor que venga de API/datos se escapa;
// nunca se guarda ni se inyecta HTML generado en versiones anteriores.
export function macrosHtml(res) {
  const carbsKcal = res.calories - (res.proteinCal + res.fatCal);
  return `
    <div class="result-item"><div>Proteínas</div><div><strong>${res.proteinG} g</strong> · ${res.proteinCal} kcal</div></div>
    <div class="result-item"><div>Grasas</div><div><strong>${res.fatG} g</strong> · ${res.fatCal} kcal</div></div>
    <div class="result-item"><div>Carbohidratos</div><div><strong>${res.carbsG} g</strong> · ${Math.round(carbsKcal)} kcal</div></div>`;
}

export function menuHtml(menuSemanal) {
  let html = '<h6>Menú semanal sugerido</h6><div class="menu-semanal">';
  for (const [dia, comidas] of Object.entries(menuSemanal)) {
    html += `<div class="dia-menu"><h6 class="dia-title">${escapeHtml(dia)}</h6>`;
    for (const [comida, platos] of Object.entries(comidas)) {
      const plato = platos[0] || { nombre: '-', macros: {} };
      const kcal = plato.macros?.kcal ? ` (${plato.macros.kcal} kcal)` : '';
      const label = escapeHtml(comida.charAt(0).toUpperCase() + comida.slice(1));
      html += `<p><strong>${label}:</strong> ${escapeHtml(plato.nombre)}${escapeHtml(kcal)}.</p>`;
    }
    html += '</div>';
  }
  return html + '</div>';
}

export function trainingHtml(planEntrenamiento) {
  let html = '<h6>Plan de entrenamiento semanal</h6><ul class="small mb-0 plan-entrenamiento">';
  for (const [dia, actividad] of Object.entries(planEntrenamiento)) {
    const texto = escapeHtml(actividad).replaceAll('\n', '<br>');
    html += `<li><strong>${escapeHtml(dia)}:</strong> ${texto}</li>`;
  }
  return html + '</ul>';
}
