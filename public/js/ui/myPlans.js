import { resultsApi, getToken } from '../api/client.js';
import { $id, escapeHtml, showToast } from './dom.js';
import { menuHtml, trainingHtml } from './render.js';

const ACTIVITY_LABELS = {
  1.2: 'Sedentario',
  1.375: 'Ligero',
  1.55: 'Moderado',
  1.725: 'Activo',
  1.9: 'Muy activo',
};

function fmtDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString();
}

function planSummaryHtml(rd) {
  let html = '<h6>Resumen del plan:</h6>';
  if (rd.form) {
    const f = rd.form;
    html += '<div class="mb-3"><strong>Datos del formulario:</strong><br>';
    html += `Sexo: ${escapeHtml(f.sex === 'male' ? 'Hombre' : 'Mujer')}<br>`;
    html += `Objetivo: ${escapeHtml(f.goal === 'loss' ? 'Perder peso' : f.goal === 'gain' ? 'Ganar masa' : 'Mantener')}<br>`;
    html += `Edad: ${escapeHtml(f.age)} años<br>`;
    html += `Peso: ${escapeHtml(f.weight)} kg<br>`;
    html += `Altura: ${escapeHtml(f.height)} cm<br>`;
    html += `Nivel de actividad: ${escapeHtml(ACTIVITY_LABELS[f.activityFactor] || f.activityFactor)}</div>`;
  }
  if (rd.macros) {
    const m = rd.macros;
    const carbsG = Math.round((m.calories - m.proteinCal - m.fatCal) / 4);
    const carbsKcal = Math.round(m.calories - m.proteinCal - m.fatCal);
    html += '<div class="mb-3"><strong>Resultados calculados:</strong><br>';
    html += `Calorias diarias: ${escapeHtml(m.calories)} kcal (TDEE aprox. ${escapeHtml(m.tdee)} kcal)<br>`;
    html += `Proteinas: ${escapeHtml(m.proteinG)} g (${escapeHtml(m.proteinCal)} kcal)<br>`;
    html += `Grasas: ${escapeHtml(m.fatG)} g (${escapeHtml(m.fatCal)} kcal)<br>`;
    html += `Carbohidratos: ${escapeHtml(carbsG)} g (${escapeHtml(carbsKcal)} kcal)</div>`;
  }
  if (rd.menu) html += menuHtml(rd.menu);
  if (rd.entrenamiento) html += trainingHtml(rd.entrenamiento);
  html += `<div class="mt-2 d-flex gap-2">
    <button class="btn btn-sm btn-outline-secondary download-json">Descargar JSON completo</button>
    <button class="btn btn-sm btn-outline-dark copy-json">Copiar JSON completo</button></div>`;
  return html;
}

function renderPlanItem(item, reload) {
  const container = document.createElement('div');
  container.className = 'myplan-item d-flex flex-column gap-2 py-2 border-bottom';

  const top = document.createElement('div');
  top.className = 'd-flex align-items-center justify-content-between';
  const left = document.createElement('div');
  left.innerHTML = `<strong>${escapeHtml(item.summary) || `Plan #${item.id}`}</strong>
                    <div class="small text-muted">${escapeHtml(fmtDate(item.created_at))}</div>`;

  const right = document.createElement('div');
  right.className = 'd-flex gap-2 align-items-center';
  const viewBtn = document.createElement('button');
  viewBtn.className = 'btn btn-sm btn-outline-dark';
  viewBtn.textContent = 'Ver';
  viewBtn.type = 'button';
  const delBtn = document.createElement('button');
  delBtn.className = 'btn btn-sm btn-outline-danger';
  delBtn.textContent = 'Eliminar';
  delBtn.type = 'button';
  right.append(viewBtn, delBtn);
  top.append(left, right);

  const detailArea = document.createElement('div');
  detailArea.className = 'myplan-detail mt-2 small';
  detailArea.style.display = 'none';
  container.append(top, detailArea);

  viewBtn.addEventListener('click', async () => {
    if (detailArea.style.display === 'block') {
      detailArea.style.display = 'none';
      viewBtn.textContent = 'Ver';
      return;
    }
    if (!getToken()) return showToast('Debes iniciar sesion para ver los detalles.');
    viewBtn.disabled = true;
    viewBtn.textContent = 'Cargando...';
    try {
      const json = await resultsApi.get(item.id);
      const rd = json.result_data;
      detailArea.innerHTML = planSummaryHtml(rd);
      detailArea.querySelector('.download-json')?.addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(rd, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `miplan_result_${item.id}.json`;
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });
      detailArea.querySelector('.copy-json')?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(JSON.stringify(rd, null, 2));
          showToast('JSON completo copiado al portapapeles.', 'success');
        } catch {
          showToast('No se pudo copiar al portapapeles.');
        }
      });
      detailArea.style.display = 'block';
      viewBtn.textContent = 'Ocultar';
    } catch {
      detailArea.innerHTML = '<div class="text-danger small">Error cargando detalle.</div>';
    } finally {
      viewBtn.disabled = false;
    }
  });

  delBtn.addEventListener('click', async () => {
    if (!confirm('Eliminar este plan? Esta accion no se puede deshacer.')) return;
    if (!getToken()) return showToast('Debes iniciar sesion para eliminar planes.');
    delBtn.disabled = true;
    delBtn.textContent = 'Eliminando...';
    try {
      await resultsApi.remove(item.id);
      showToast('Plan eliminado.', 'success');
      await reload();
    } catch {
      showToast('No se pudo eliminar el plan.');
      delBtn.disabled = false;
      delBtn.textContent = 'Eliminar';
    }
  });

  return container;
}

export function initMyPlans() {
  const modalEl = $id('modalMyPlans');
  const listEl = $id('myPlansList');
  if (!modalEl || !listEl) return;

  function renderNotAuth() {
    listEl.innerHTML = `<div class="text-center py-4">
      <p class="mb-2 small text-muted">Debes iniciar sesion para ver tus planes guardados.</p>
      <div><button class="btn btn-cta btn-sm" data-bs-toggle="modal" data-bs-target="#modalLogin">Entrar</button></div>
    </div>`;
  }

  async function loadMyPlans(page = 1) {
    listEl.innerHTML =
      '<div class="text-center py-4"><div class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></div> Cargando planes...</div>';
    if (!getToken()) return renderNotAuth();
    try {
      const json = await resultsApi.list(page, 20);
      const rows = Array.isArray(json.results) ? json.results : [];
      if (rows.length === 0) {
        listEl.innerHTML =
          '<div class="text-center py-4 small text-muted">No tienes planes guardados.</div>';
        return;
      }
      listEl.innerHTML = '';
      rows.forEach((r) => listEl.appendChild(renderPlanItem(r, loadMyPlans)));
    } catch {
      listEl.innerHTML = '<div class="text-danger small py-3">Error cargando planes.</div>';
    }
  }

  modalEl.addEventListener('show.bs.modal', () => loadMyPlans());
  window.openMyPlans = () => new bootstrap.Modal(modalEl).show();
}
