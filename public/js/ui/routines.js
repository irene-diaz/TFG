import {
  EXERCISE_GROUPS,
  crearEntradaRutina,
  filterExercises,
  getExercise,
  resumenRutina,
} from '../domain/exercises.js';
import { routinesApi, getToken } from '../api/client.js';
import { $id, escapeHtml, showToast } from './dom.js';

// Fase 2: biblioteca de ejercicios + creador de rutinas (plantillas).
// La sesion de entrenamiento (log tipo Hevy) llegara en la fase 3.

const DRAFT_KEY = 'miplan_routineDraft';
let draft = { name: '', location: 'gimnasio', editingId: null, entries: [] };
let myRoutines = [];

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.entries)) draft = { ...draft, ...parsed };
    }
  } catch {
    /* sin almacenamiento local */
  }
}

function saveDraft() {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* sin almacenamiento local */
  }
}

export function exerciseCardHtml(ejercicio) {
  const entorno = ejercicio.entorno.map((t) => (t === 'casa' ? 'Casa' : 'Gimnasio')).join(' · ');
  return `<div class="ex-card"><div class="ex-info"><strong>${escapeHtml(ejercicio.nombre)}</strong>` +
    `<span class="ex-meta">${escapeHtml(ejercicio.grupo)} · ${escapeHtml(ejercicio.equipo)} · ${entorno}</span>` +
    `<span class="ex-meta">Sugerido: ${ejercicio.series} × ${escapeHtml(String(ejercicio.reps))}</span></div>` +
    `<button type="button" class="btn btn-sm btn-outline-ink ex-add" data-id="${escapeHtml(ejercicio.id)}" ` +
    `aria-label="Añadir ${escapeHtml(ejercicio.nombre)} a la rutina">+ Añadir</button></div>`;
}

export function draftHtml(entries = []) {
  if (!entries.length) {
    return '<p class="small-muted mb-0">Aun no hay ejercicios. Añadelos desde la biblioteca.</p>';
  }
  return entries
    .map((e, i) => {
      return `<div class="draft-row">
        <span class="draft-name">${i + 1}. ${escapeHtml(e.nombre)}</span>
        <label class="draft-field"><span>Series</span>
          <input type="number" class="form-control draft-input" data-idx="${i}" data-field="sets" value="${e.sets}" min="1" max="10" aria-label="Series de ${escapeHtml(e.nombre)}"></label>
        <label class="draft-field"><span>Reps</span>
          <input type="text" class="form-control draft-input" data-idx="${i}" data-field="reps" value="${escapeHtml(String(e.reps))}" aria-label="Repeticiones de ${escapeHtml(e.nombre)}"></label>
        <label class="draft-field"><span>Kg</span>
          <input type="number" step="0.5" min="0" class="form-control draft-input" data-idx="${i}" data-field="weightKg" value="${e.weightKg ?? ''}" placeholder="—" aria-label="Peso en kg de ${escapeHtml(e.nombre)}"></label>
        <button type="button" class="btn btn-sm btn-outline-ink draft-move" data-idx="${i}" data-dir="-1" aria-label="Subir ${escapeHtml(e.nombre)}">↑</button>
        <button type="button" class="btn btn-sm btn-outline-ink draft-move" data-idx="${i}" data-dir="1" aria-label="Bajar ${escapeHtml(e.nombre)}">↓</button>
        <button type="button" class="btn btn-sm btn-outline-dark draft-remove" data-idx="${i}" aria-label="Quitar ${escapeHtml(e.nombre)}">✕</button>
      </div>`;
    })
    .join('');
}

export function routinesListHtml(list = []) {
  if (!list.length) {
    return '<p class="small-muted mb-0">Todavia no tienes rutinas. Crea la primera con el constructor.</p>';
  }
  return list
    .map((r) => {
      const fecha = r.updated_at ? new Date(r.updated_at).toLocaleDateString('es-ES') : '';
      const lugar = { gimnasio: 'Gimnasio', casa: 'Casa', mixta: 'Mixta' }[r.location] || r.location;
      return `<div class="routine-row"><span class="routine-info"><strong>${escapeHtml(r.name)}</strong>` +
        `<span class="ex-meta">${r.exercise_count} ejercicios · ${lugar}${fecha ? ` · ${fecha}` : ''}</span></span>` +
        `<span class="d-flex gap-2"><button type="button" class="btn btn-sm btn-primary-ink routine-load" data-id="${r.id}">Editar</button>` +
        `<button type="button" class="btn btn-sm btn-outline-dark routine-delete" data-id="${r.id}">Borrar</button></span></div>`;
    })
    .join('');
}

function renderLibrary() {
  const listEl = $id('exList');
  const countEl = $id('exCount');
  if (!listEl) return;
  const entorno = document.querySelector('input[name="exEnv"]:checked')?.value || 'todos';
  const resultados = filterExercises({
    texto: $id('exSearch')?.value || '',
    grupo: $id('exGroup')?.value && $id('exGroup').value !== 'todos' ? $id('exGroup').value : null,
    entorno: entorno === 'todos' ? null : entorno,
  });
  listEl.innerHTML = resultados.length
    ? resultados.map(exerciseCardHtml).join('')
    : '<p class="small-muted mb-0">Ningun ejercicio coincide con esos filtros.</p>';
  if (countEl) countEl.textContent = `${resultados.length} ejercicios`;
}

function renderDraft() {
  const box = $id('routineDraft');
  if (box) box.innerHTML = draftHtml(draft.entries);
  const resumen = $id('routineResumen');
  if (resumen) {
    const r = resumenRutina(draft.entries);
    resumen.textContent = r.ejercicios
      ? `${r.ejercicios} ejercicios · ${r.seriesTotales} series en total`
      : '';
  }
  const nameEl = $id('routineName');
  if (nameEl && document.activeElement !== nameEl) nameEl.value = draft.name || '';
  const saveBtn = $id('routineSave');
  if (saveBtn) saveBtn.textContent = draft.editingId ? 'Guardar cambios' : 'Guardar rutina';
}

function renderMyRoutines() {
  const box = $id('myRoutines');
  if (!box) return;
  box.innerHTML = getToken()
    ? routinesListHtml(myRoutines)
    : '<p class="small-muted mb-0">Inicia sesión para guardar y ver tus rutinas.</p>';
}

async function loadMyRoutines() {
  if (!getToken()) {
    myRoutines = [];
    renderMyRoutines();
    return;
  }
  try {
    const data = await routinesApi.list();
    myRoutines = data.routines || [];
  } catch {
    myRoutines = [];
  }
  renderMyRoutines();
}

function requireLogin() {
  showToast('Para guardar rutinas debes iniciar sesion.');
  const modal = $id('modalLogin');
  if (modal && typeof bootstrap !== 'undefined') new bootstrap.Modal(modal).show();
}

function syncDraftFromInputs() {
  draft.name = $id('routineName')?.value || '';
  draft.location = $id('routineLocation')?.value || 'gimnasio';
}

async function handleSave() {
  syncDraftFromInputs();
  if (!draft.name.trim()) return showToast('Ponle un nombre a la rutina.');
  if (!draft.entries.length) return showToast('Añade al menos un ejercicio a la rutina.');
  if (draft.entries.some((e) => !(Number(e.sets) >= 1))) {
    return showToast('Revisa las series: cada ejercicio necesita al menos 1.');
  }
  if (!getToken()) return requireLogin();
  const payload = { name: draft.name.trim(), location: draft.location, exercises: draft.entries };
  try {
    const saved = draft.editingId
      ? await routinesApi.update(draft.editingId, payload)
      : await routinesApi.create(payload);
    draft.editingId = saved.id;
    saveDraft();
    renderDraft();
    showToast('Rutina guardada.', 'success');
    await loadMyRoutines();
    window.dispatchEvent(new CustomEvent('miplan-routines-changed'));
  } catch (err) {
    showToast(err.message || 'No se pudo guardar la rutina.');
  }
}

export function initRoutines() {
  const section = $id('entrenar');
  if (!section) return;
  loadDraft();

  const groupSelect = $id('exGroup');
  if (groupSelect) {
    groupSelect.innerHTML =
      '<option value="todos">Todos los grupos</option>' +
      EXERCISE_GROUPS.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join('');
  }
  if ($id('routineName')) $id('routineName').value = draft.name || '';
  if ($id('routineLocation') && draft.location) $id('routineLocation').value = draft.location;

  renderLibrary();
  renderDraft();
  renderMyRoutines();

  $id('exSearch')?.addEventListener('input', renderLibrary);
  groupSelect?.addEventListener('change', renderLibrary);
  document.querySelectorAll('input[name="exEnv"]').forEach((r) =>
    r.addEventListener('change', renderLibrary),
  );

  $id('exList')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.ex-add');
    if (!btn) return;
    const ejercicio = getExercise(btn.dataset.id);
    const entrada = crearEntradaRutina(ejercicio);
    if (!entrada) return;
    draft.entries.push(entrada);
    saveDraft();
    renderDraft();
  });

  $id('routineDraft')?.addEventListener('input', (e) => {
    const input = e.target.closest('.draft-input');
    if (!input) return;
    const idx = Number(input.dataset.idx);
    const field = input.dataset.field;
    if (!draft.entries[idx]) return;
    if (field === 'sets') draft.entries[idx].sets = Number(input.value) || 0;
    else if (field === 'reps') draft.entries[idx].reps = input.value;
    else if (field === 'weightKg') {
      draft.entries[idx].weightKg = input.value === '' ? null : Number(input.value);
    }
    saveDraft();
    const resumen = $id('routineResumen');
    if (resumen) {
      const r = resumenRutina(draft.entries);
      resumen.textContent = r.ejercicios ? `${r.ejercicios} ejercicios · ${r.seriesTotales} series en total` : '';
    }
  });

  $id('routineDraft')?.addEventListener('click', (e) => {
    const moveBtn = e.target.closest('.draft-move');
    const removeBtn = e.target.closest('.draft-remove');
    if (moveBtn) {
      const idx = Number(moveBtn.dataset.idx);
      const dir = Number(moveBtn.dataset.dir);
      const target = idx + dir;
      if (target < 0 || target >= draft.entries.length) return;
      [draft.entries[idx], draft.entries[target]] = [draft.entries[target], draft.entries[idx]];
    } else if (removeBtn) {
      draft.entries.splice(Number(removeBtn.dataset.idx), 1);
    } else {
      return;
    }
    saveDraft();
    renderDraft();
  });

  $id('routineSave')?.addEventListener('click', handleSave);
  $id('routineNew')?.addEventListener('click', () => {
    draft = { name: '', location: 'gimnasio', editingId: null, entries: [] };
    if ($id('routineName')) $id('routineName').value = '';
    if ($id('routineLocation')) $id('routineLocation').value = 'gimnasio';
    saveDraft();
    renderDraft();
  });

  $id('myRoutines')?.addEventListener('click', async (e) => {
    const loadBtn = e.target.closest('.routine-load');
    const deleteBtn = e.target.closest('.routine-delete');
    if (loadBtn) {
      try {
        const routine = await routinesApi.get(loadBtn.dataset.id);
        draft = {
          name: routine.name,
          location: routine.location || 'gimnasio',
          editingId: routine.id,
          entries: JSON.parse(JSON.stringify(routine.exercises || [])),
        };
        if ($id('routineName')) $id('routineName').value = draft.name;
        if ($id('routineLocation')) $id('routineLocation').value = draft.location;
        saveDraft();
        renderDraft();
        $id('routineBuilder')?.scrollIntoView({ behavior: 'smooth' });
      } catch (err) {
        showToast(err.message || 'No se pudo cargar la rutina.');
      }
      return;
    }
    if (deleteBtn) {
      if (!confirm('¿Borrar esta rutina? Esta accion no se puede deshacer.')) return;
      try {
        await routinesApi.remove(deleteBtn.dataset.id);
        if (draft.editingId === Number(deleteBtn.dataset.id)) draft.editingId = null;
        saveDraft();
        renderDraft();
        await loadMyRoutines();
        window.dispatchEvent(new CustomEvent('miplan-routines-changed'));
        showToast('Rutina borrada.', 'success');
      } catch (err) {
        showToast(err.message || 'No se pudo borrar la rutina.');
      }
    }
  });

  window.addEventListener('miplan-auth-change', () => {
    loadMyRoutines();
  });
  window.addEventListener('miplan-routines-changed', () => {
    loadMyRoutines();
  });
  loadMyRoutines();
}
