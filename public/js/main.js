import { calcularMacros } from './domain/macros.js';
import { generarMenuSemanal, loadFoodData } from './domain/menu.js';
import { generarPlanEntrenamiento } from './domain/training.js';
import { getToken, resultsApi } from './api/client.js';
import { initAuth, saveProfile } from './ui/auth.js';
import { initMyPlans } from './ui/myPlans.js';
import { initReveal } from './ui/reveal.js';
import { macrosHtml, planHtml } from './ui/render.js';
import { $id, showToast } from './ui/dom.js';

const LAST_PLAN_KEY = 'miplan_lastPlan';

function initNav() {
  const nav = $id('siteNav');
  if (nav) {
    const onScroll = () => {
      const solid = window.scrollY > 40;
      nav.classList.toggle('solid', solid);
      nav.classList.toggle('default', !solid);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bg = $id('heroBg');
  if (bg && !reduceMotion) {
    window.addEventListener(
      'scroll',
      () => {
        const y = Math.max(-30, -window.scrollY * 0.12);
        bg.style.backgroundPosition = `center ${40 + y}%`;
      },
      { passive: true },
    );
  }

  // Cerrar el menu movil al pulsar un enlace (antes estaba duplicado en un
  // script inline de index.html, junto con otro listener de scroll y de AOS).
  const navMain = $id('navMain');
  if (navMain && typeof bootstrap !== 'undefined') {
    navMain.querySelectorAll('a.nav-link').forEach((a) => {
      a.addEventListener('click', () => {
        bootstrap.Collapse.getInstance(navMain)?.hide();
      });
    });
  }
}

// Contador animado de kcal (respeta prefers-reduced-motion).
function animateCount(el, target) {
  const format = (n) => Math.round(n).toLocaleString('es-ES');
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

function initMacrosForm(foodData) {
  const form = $id('macrosForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const radio = (name, fallback) =>
      document.querySelector(`input[name="${name}"]:checked`)?.value || fallback;
    const formData = {
      sex: radio('sex', 'male'),
      goal: radio('goal', 'maintain'),
      age: Number($id('age')?.value || 0),
      weight: Number($id('weight')?.value || 0),
      height: Number($id('height')?.value || 0),
      activityFactor: Number(radio('activity', '1.55')),
    };
    if (!formData.age || !formData.weight || !formData.height) {
      return showToast('Introduce edad, peso y altura validos.');
    }

    const res = calcularMacros(formData);
    const menuSemanal = generarMenuSemanal(res, foodData);
    const planEntrenamiento = generarPlanEntrenamiento(formData);

    const caloriesText = $id('caloriesText');
    const macrosList = $id('macrosList');
    const planGenerated = $id('planGenerated');
    const resultCard = $id('resultCard');
    if (caloriesText) {
      caloriesText.innerHTML = `Calorías diarias: <strong>${res.calories} kcal</strong> · TDEE aprox. ${res.tdee} kcal`;
    }
    if (macrosList) macrosList.innerHTML = macrosHtml(res);
    const kcalEl = document.getElementById('kcalCount');
    if (kcalEl) animateCount(kcalEl, res.calories);
    if (planGenerated) planGenerated.innerHTML = planHtml(menuSemanal, planEntrenamiento);
    if (resultCard) {
      resultCard.classList.remove('d-none');
      resultCard.scrollIntoView({ behavior: 'smooth' });
    }

    const lastPlan = {
      form: formData,
      macros: res,
      menu: menuSemanal,
      entrenamiento: planEntrenamiento,
    };
    try {
      localStorage.setItem(LAST_PLAN_KEY, JSON.stringify(lastPlan));
    } catch {
      /* sin almacenamiento local */
    }

    if (getToken()) await saveProfile({ macros: res });
  });

  $id('resetBtn')?.addEventListener('click', () => {
    form.reset();
    $id('resultCard')?.classList.add('d-none');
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

    const raw = (() => {
      try {
        return localStorage.getItem(LAST_PLAN_KEY);
      } catch {
        return null;
      }
    })();
    if (!raw) return showToast('Calcula un plan primero antes de guardarlo.');

    let lastPlan;
    try {
      lastPlan = JSON.parse(raw);
    } catch {
      return showToast('Plan corrupto. Calcula de nuevo.');
    }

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
        summary: `Plan ${lastPlan.form.goal} — ${new Date().toLocaleString()}`,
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

function initContact() {
  $id('contactForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    showToast('Gracias — tu mensaje ha sido enviado (simulado).', 'success');
    e.target.reset();
  });
}

// Pestanas Menu / Entrenamiento dentro de #planGenerated (delegacion).
function initPlanTabs() {
  const container = $id('planGenerated');
  if (!container) return;
  container.addEventListener('click', (e) => {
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

async function init() {
  const foodData = await loadFoodData();
  initReveal();

  const yearEl = $id('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  initNav();
  initMacrosForm(foodData);
  initPlanTabs();
  initContact();
  initSavePlan();
  initAuth();
  initMyPlans();
}

document.addEventListener('DOMContentLoaded', init);
