import { generarRutinaSemana } from '../domain/routineGenerator.js';
import { routinesApi, getToken } from '../api/client.js';
import { $id, escapeHtml, showToast } from './dom.js';

// Fase 4: cuestionario corto -> semana de rutinas (preview) -> guardar
// todas en "Mis rutinas" con el CRUD ya existente de la Fase 2.

let generated = null;

export function generatedHtml(rutinas = []) {
  if (!rutinas.length) return '';
  return `<div class="gen-grid">${rutinas
    .map((r) => {
      const items = r.exercises
        .map((e) => `<li><span>${escapeHtml(e.nombre)}</span><strong>${e.sets}×${escapeHtml(String(e.reps))}</strong></li>`)
        .join('');
      return `<article class="gen-card"><h4>${escapeHtml(r.name)}</h4><ul>${items}</ul></article>`;
    })
    .join('')}</div>`;
}

function radioValue(name, fallback) {
  return document.querySelector(`input[name="${name}"]:checked`)?.value || fallback;
}

function requireLogin() {
  showToast('Para guardar las rutinas debes iniciar sesion.');
  const modal = $id('modalLogin');
  if (modal && typeof bootstrap !== 'undefined') new bootstrap.Modal(modal).show();
}

export function initRoutineGenerator() {
  if (!$id('genGenerate')) return;

  const toggleEquip = () => {
    const esCasa = radioValue('genLocation', 'gimnasio') === 'casa';
    $id('genEquipWrap')?.classList.toggle('d-none', !esCasa);
  };
  document
    .querySelectorAll('input[name="genLocation"]')
    .forEach((r) => r.addEventListener('change', toggleEquip));
  toggleEquip();

  $id('genGenerate')?.addEventListener('click', () => {
    generated = generarRutinaSemana({
      dias: Number(radioValue('genDays', '3')),
      objetivo: radioValue('genGoal', 'maintain'),
      nivel: radioValue('genLevel', 'intermedio'),
      ubicacion: radioValue('genLocation', 'gimnasio'),
      equipCasa: radioValue('genEquip', 'con-material'),
      preferencia: $id('genSplit')?.value || 'auto',
    });
    const box = $id('generatedWeek');
    if (box) {
      box.innerHTML =
        `<p class="small-muted">Semana generada (${escapeHtml(generated.split)}, ${generated.rutinas.length} rutinas). Revisala y guárdala abajo.</p>` +
        generatedHtml(generated.rutinas);
    }
    const saveBtn = $id('genSaveAll');
    if (saveBtn) saveBtn.disabled = false;
  });

  $id('genSaveAll')?.addEventListener('click', async () => {
    if (!generated?.rutinas?.length) return;
    if (!getToken()) return requireLogin();
    const saveBtn = $id('genSaveAll');
    if (saveBtn) saveBtn.disabled = true;
    let guardadas = 0;
    try {
      for (const rutina of generated.rutinas) {
        await routinesApi.create(rutina);
        guardadas += 1;
      }
      showToast(`${guardadas} rutinas guardadas en Mis rutinas.`, 'success');
      window.dispatchEvent(new CustomEvent('miplan-routines-changed'));
    } catch (err) {
      showToast(err.message || 'No se pudo guardar la semana completa.');
    } finally {
      if (saveBtn) saveBtn.disabled = !generated;
    }
  });
}
