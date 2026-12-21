import { calcularMacros } from './domain/macros.js';
import { generarMenuSemanal, loadFoodData } from './domain/menu.js';
import { generarPlanEntrenamiento } from './domain/training.js';
import { getToken, resultsApi } from './api/client.js';
import { initAuth, saveProfile } from './ui/auth.js';
import { initMyPlans } from './ui/myPlans.js';
import { macrosHtml, menuHtml, trainingHtml } from './ui/render.js';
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

  const bg = $id('heroBg');
  if (bg) {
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

function initMacrosForm(foodData) {
  const form = $id('macrosForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = {
      sex: $id('sex')?.value || 'male',
      goal: $id('goal')?.value || 'maintain',
      age: Number($id('age')?.value || 0),
      weight: Number($id('weight')?.value || 0),
      height: Number($id('height')?.value || 0),
      activityFactor: Number($id('activity')?.value || 1.55),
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
      caloriesText.textContent = `Calorias diarias: ${res.calories} kcal · (TDEE aprox. ${res.tdee} kcal)`;
    }
    if (macrosList) macrosList.innerHTML = macrosHtml(res);
    if (planGenerated)
      planGenerated.innerHTML = menuHtml(menuSemanal) + trainingHtml(planEntrenamiento);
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

async function init() {
  const foodData = await loadFoodData();
  if (typeof AOS !== 'undefined') AOS.init({ duration: 700, once: true, offset: 90 });

  const yearEl = $id('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  initNav();
  initMacrosForm(foodData);
  initContact();
  initSavePlan();
  initAuth();
  initMyPlans();
}

document.addEventListener('DOMContentLoaded', init);
