import { calcularMacros } from './domain/macros.js';
import { MEAL_SHARE, generarMenuSemanal, loadFoodData, sustituirPlato } from './domain/menu.js';
import { generarPlanEntrenamiento } from './domain/training.js';
import { getToken, resultsApi, dailyLogsApi } from './api/client.js';
import { totalesConsumido } from './domain/activity.js';
import { initAuth, saveProfile } from './ui/auth.js';
import { initMyPlans } from './ui/myPlans.js';
import { initReveal } from './ui/reveal.js';
import { initActivities, setHoyDatos, setActivityWeight } from './ui/activities.js';
import { initRoutines } from './ui/routines.js';
import { initSessions, setSessionWeight } from './ui/sessions.js';
import { initRoutineGenerator } from './ui/routineGenerator.js';
import { initProgress, setProgresoContext } from './ui/progress.js';
import { hoyISO, macrosHtml, planHtml } from './ui/render.js';
import { $id, showToast } from './ui/dom.js';

const LAST_PLAN_KEY = 'miplan_lastPlan';
let foodDataCache = null;
let consumedHoy = {};

function fmt(n) {
  return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function initNav() {
  const navMain = $id('navMain');
  if (navMain && typeof bootstrap !== 'undefined') {
    navMain.querySelectorAll('a.nav-link').forEach((a) => {
      a.addEventListener('click', () => {
        bootstrap.Collapse.getInstance(navMain)?.hide();
      });
    });
  }

  $id('navMyPlansBtn')?.addEventListener('click', () => {
    const modal = $id('modalMyPlans');
    if (modal && typeof bootstrap !== 'undefined') new bootstrap.Modal(modal).show();
  });
}

// Contador animado de kcal (respeta prefers-reduced-motion).
function animateCount(el, target) {
  const format = (n) =>
    String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = format(target);
    return;
  }
  const duration = 800;
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = format(target * eased);
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function readLastPlan() {
  try {
    const raw = localStorage.getItem(LAST_PLAN_KEY);
    const plan = raw ? JSON.parse(raw) : null;
    return plan && plan.macros && plan.menu && plan.entrenamiento ? plan : null;
  } catch {
    return null;
  }
}

function writeLastPlan(plan) {
  try {
    localStorage.setItem(LAST_PLAN_KEY, JSON.stringify(plan));
  } catch {
    /* sin almacenamiento local */
  }
}

// Pinta ficha + semana de un plan (recién calculado o restaurado).
function renderPlan(plan, { scroll = false } = {}) {
  const { macros: res, menu, entrenamiento } = plan;
  const caloriesText = $id('caloriesText');
  const macrosList = $id('macrosList');
  const planGenerated = $id('planGenerated');
  const resultCard = $id('resultCard');

  if (caloriesText) {
    caloriesText.textContent =
      `Objetivo: ${fmt(res.calories)} kcal/día · TDEE aprox. ${fmt(res.tdee)} kcal` +
      (res.bmr ? ` · BMR ${fmt(res.bmr)} kcal` : '');
  }
  if (macrosList) {
    macrosList.innerHTML = macrosHtml(res, {
      weight: plan.form?.weight,
      goal: plan.form?.goal,
      activityFactor: plan.form?.activityFactor,
    });
  }
  const kcalEl = document.getElementById('kcalCount');
  if (kcalEl) animateCount(kcalEl, res.calories);
  if (planGenerated) {
    planGenerated.innerHTML = planHtml(menu, entrenamiento, {
      targetKcal: res.calories,
      fechaInicio: plan.fechaInicio || null,
      consumed: consumedHoy,
      checklist: true,
      hoy: hoyISO(),
      foodData: foodDataCache,
    });
  }
  setHoyDatos({
    objetivoKcal: res.calories,
    consumidoKcal: totalesConsumido(consumedHoy).kcal,
  });
  setActivityWeight(plan.form?.weight);
  setSessionWeight(plan.form?.weight);
  setProgresoContext({ objetivo: plan.form?.goal, kcalActual: res.calories });
  if (resultCard) {
    resultCard.classList.remove('d-none');
    $id('weekEmpty')?.classList.add('d-none');
    if (scroll) resultCard.scrollIntoView({ behavior: 'smooth' });
  }
}

function readFormData() {
  const radio = (name, fallback) =>
    document.querySelector(`input[name="${name}"]:checked`)?.value || fallback;
  return {
    sex: radio('sex', 'male'),
    goal: radio('goal', 'maintain'),
    age: Number($id('age')?.value || 0),
    weight: Number($id('weight')?.value || 0),
    height: Number($id('height')?.value || 0),
    activityFactor: Number(radio('activity', '1.55')),
    diets: {
      vegetariano: Boolean($id('dietVegetariano')?.checked),
      sinGluten: Boolean($id('dietSinGluten')?.checked),
      maxMinutos: $id('dietRapido')?.checked ? 20 : null,
    },
  };
}

// Preview en vivo: recalcula BMR/TDEE/macros al teclear, sin enviar el form.
function updatePreview() {
  const set = (id, val) => {
    const el = $id(id);
    if (el) el.textContent = val;
  };
  const setBar = (id, pct) => {
    const el = $id(id);
    if (el) el.style.width = `${Math.max(0, Math.min(100, Math.round(pct)))}%`;
  };
  const fd = readFormData();
  if (!fd.age || !fd.weight || !fd.height) {
    set('prevKcal', '—'); set('prevBmr', '—'); set('prevTdee', '—'); set('prevProtein', '—');
    set('prevProteinG', '—'); set('prevFatG', '—'); set('prevCarbsG', '—');
    setBar('prevBarProtein', 0); setBar('prevBarFat', 0); setBar('prevBarCarbs', 0);
    set('prevNote', 'Rellena edad, peso y altura y verás tu objetivo al instante, sin botón.');
    return;
  }
  const res = calcularMacros(fd);
  const goalLabel = { loss: 'perder', gain: 'ganar', maintain: 'mantener' }[fd.goal] || 'mantener';
  set('prevKcal', fmt(res.calories));
  set('prevBmr', fmt(res.bmr));
  set('prevTdee', fmt(res.tdee));
  set('prevProtein', `${res.proteinG} g`);
  set('prevProteinG', `${res.proteinG} g`);
  set('prevFatG', `${res.fatG} g`);
  set('prevCarbsG', `${res.carbsG} g`);
  setBar('prevBarProtein', (res.proteinCal / res.calories) * 100);
  setBar('prevBarFat', (res.fatCal / res.calories) * 100);
  setBar('prevBarCarbs', (res.carbsG * 4 * 100) / res.calories);
  set(
    'prevNote',
    `Objetivo para ${goalLabel}: ${fmt(res.calories)} kcal · TDEE ${fmt(res.tdee)} · BMR ${fmt(res.bmr)}. ` +
      'Pulsa «Calcular mi plan» para ver menú y entrenamiento.',
  );
}

function initExamples(form) {
  document.querySelectorAll('[data-example]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = btn.dataset;
      const setRadio = (name, value) => {
        const input = document.querySelector(`input[name="${name}"][value="${value}"]`);
        if (input) input.checked = true;
      };
      setRadio('sex', d.sex || 'male');
      setRadio('goal', d.goal || 'maintain');
      setRadio('activity', d.activity || '1.55');
      if ($id('age')) $id('age').value = d.age || '';
      if ($id('weight')) $id('weight').value = d.weight || '';
      if ($id('height')) $id('height').value = d.height || '';
      updatePreview();
      form.requestSubmit();
    });
  });
}

function initMacrosForm(foodData) {
  const form = $id('macrosForm');
  if (!form) return;
  initExamples(form);
  form.addEventListener('input', updatePreview);
  form.addEventListener('change', updatePreview);
  updatePreview();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = readFormData();
    if (!formData.age || !formData.weight || !formData.height) {
      return showToast('Introduce edad, peso y altura validos.');
    }

    const res = calcularMacros(formData);
    const plan = {
      form: formData,
      fechaInicio: hoyISO(),
      macros: res,
      menu: generarMenuSemanal(res, foodData, formData.diets),
      entrenamiento: generarPlanEntrenamiento(formData),
    };
    renderPlan(plan, { scroll: true });
    writeLastPlan(plan);

    if (getToken()) await saveProfile({ macros: res, form: formData });
  });

  $id('resetBtn')?.addEventListener('click', () => {
    form.reset();
    $id('resultCard')?.classList.add('d-none');
    $id('weekEmpty')?.classList.remove('d-none');
    const planGenerated = $id('planGenerated');
    if (planGenerated) planGenerated.innerHTML = '';
    try {
      localStorage.removeItem(LAST_PLAN_KEY);
    } catch {
      /* sin almacenamiento local */
    }
  });
}

function initSavePlan() {
  const btn = document.querySelector('.save-plan-btn');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    if (btn.disabled) return;

    const lastPlan = readLastPlan();
    if (!lastPlan) return showToast('Calcula un plan primero antes de guardarlo.');

    if (!getToken()) {
      showToast('Para guardar un plan debes iniciar sesion.');
      const modal = $id('modalLogin');
      if (modal && typeof bootstrap !== 'undefined') new bootstrap.Modal(modal).show();
      return;
    }

    btn.disabled = true;
    const previousText = btn.textContent;
    btn.textContent = 'Guardando...';
    try {
      const json = await resultsApi.create({
        resultData: lastPlan,
        summary: `Plan ${lastPlan.form?.goal || ''} — ${fmt(lastPlan.macros.calories)} kcal — ${new Date().toLocaleString()}`,
      });
      try {
        localStorage.setItem('miplan_lastSavedResultId', String(json.id || ''));
      } catch {
        /* sin almacenamiento local */
      }
      showToast('Plan guardado correctamente.', 'success');
      btn.textContent = 'Guardado';
    } catch (err) {
      showToast(err.message || 'No se pudo guardar el plan.');
      btn.textContent = previousText;
    } finally {
      btn.disabled = false;
    }
  });
}

// Pestañas Menu / Entrenamiento / Lista, botón ↻ y checkbox "Comido" (delegación).
function initPlanInteractions() {
  const container = $id('planGenerated');
  if (!container) return;
  container.addEventListener('change', (e) => {
    const cb = e.target.closest('.meal-consumed');
    if (cb) handleConsumed(cb);
  });
  container.addEventListener('click', (e) => {
    const swapBtn = e.target.closest('.swap-btn');
    if (swapBtn) {
      handleSwap(swapBtn);
      return;
    }
    const tab = e.target.closest('.plan-tab');
    if (!tab) return;
    const name = tab.dataset.tab;
    container.querySelectorAll('.plan-tab').forEach((t) => {
      const active = t === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    container.querySelectorAll('.tab-pane').forEach((pane) => {
      pane.classList.toggle('d-none', pane.dataset.pane !== name);
    });
  });
}

function handleSwap(btn) {
  const lastPlan = readLastPlan();
  if (!lastPlan || !foodDataCache) return showToast('Calcula un plan primero.');
  const { dia, comida } = btn.dataset;
  const targetKcal = (lastPlan.macros.calories || 0) * (MEAL_SHARE[comida] || 0);
  const menuNuevo = sustituirPlato(
    lastPlan.menu,
    dia,
    comida,
    foodDataCache,
    targetKcal,
    lastPlan.form?.diets || {},
  );
  if (menuNuevo[dia]?.[comida]?.[0]?.nombre === lastPlan.menu[dia]?.[comida]?.[0]?.nombre) {
    return showToast('No hay otro plato disponible para esa comida esta semana.');
  }
  lastPlan.menu = menuNuevo;
  writeLastPlan(lastPlan);
  renderPlan(lastPlan);
  showToast('Plato cambiado. Recuerda volver a guardar el plan si quieres la nueva versión.', 'success');
}

// Comido hoy: marca/desmarca platos de la columna de hoy (daily-logs).
async function handleConsumed(cb) {
  if (!getToken()) {
    cb.checked = !cb.checked;
    showToast('Para registrar las comidas debes iniciar sesion.');
    const modal = $id('modalLogin');
    if (modal && typeof bootstrap !== 'undefined') new bootstrap.Modal(modal).show();
    return;
  }
  const lastPlan = readLastPlan();
  const plato = lastPlan?.menu?.[cb.dataset.dia]?.[cb.dataset.comida]?.[0];
  if (!plato) return;
  const comida = cb.dataset.comida;
  if (cb.checked) {
    consumedHoy = {
      ...consumedHoy,
      [comida]: {
        nombre: plato.nombre,
        kcal: plato.macros?.kcal || 0,
        protein: plato.macros?.protein || 0,
        fat: plato.macros?.fat || 0,
        carbs: plato.macros?.carbs || 0,
      },
    };
  } else {
    consumedHoy = { ...consumedHoy };
    delete consumedHoy[comida];
  }
  try {
    await dailyLogsApi.put(hoyISO(), consumedHoy);
    setHoyDatos({ consumidoKcal: totalesConsumido(consumedHoy).kcal });
  } catch (err) {
    showToast(err.message || 'No se pudo guardar el registro de comida.');
    if (lastPlan) renderPlan(lastPlan);
  }
}

async function loadConsumedHoy() {
  if (!getToken()) {
    consumedHoy = {};
    return;
  }
  try {
    const data = await dailyLogsApi.get(hoyISO());
    consumedHoy = data.consumed || {};
  } catch {
    consumedHoy = {};
  }
  setHoyDatos({ consumidoKcal: totalesConsumido(consumedHoy).kcal });
  const plan = readLastPlan();
  if (plan) renderPlan(plan);
}

function initRestoreLastPlan() {
  const plan = readLastPlan();
  if (plan) renderPlan(plan);
}

// PWA (Fase 7): registra el service worker y ofrece instalar la app
// cuando el navegador dispara beforeinstallprompt.
function initPwa() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    $id('installAppItem')?.classList.remove('d-none');
  });
  $id('installAppBtn')?.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice.catch(() => null);
    deferredPrompt = null;
    $id('installAppItem')?.classList.add('d-none');
  });
}

async function init() {
  initPwa();
  foodDataCache = await loadFoodData();
  initReveal();
  initNav();
  initMacrosForm(foodDataCache);
  initPlanInteractions();
  initSavePlan();
  initRestoreLastPlan();
  initActivities();
  initRoutines();
  initSessions();
  initRoutineGenerator();
  initProgress();
  window.addEventListener('miplan-auth-change', (e) => {
    if (e.detail?.loggedIn) loadConsumedHoy();
    else {
      consumedHoy = {};
      setHoyDatos({ consumidoKcal: 0 });
      const plan = readLastPlan();
      if (plan) renderPlan(plan);
    }
  });
  loadConsumedHoy();
  initAuth();
  initMyPlans();

  const yearEl = $id('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();
}

document.addEventListener('DOMContentLoaded', init);
