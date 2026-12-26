import { authApi, profileApi, getToken, saveToken, clearToken } from '../api/client.js';
import { $id, showToast, closeModal } from './dom.js';
import { macrosHtml } from './render.js';
import { setHoyDatos, setActivityWeight } from './activities.js';
import { setProgresoContext } from './progress.js';

// Muestra/oculta los botones de Entrar/Registrarse y el item de logout
// en la navbar segun haya sesion iniciada o no.
function setAuthUI(loggedIn) {
  document
    .querySelectorAll('[data-bs-target="#modalLogin"], [data-bs-target="#modalRegister"]')
    .forEach((el) => {
      const item = el.closest('.nav-item') || el;
      // !important inline: gana a la utilidad d-lg-flex de Bootstrap.
      if (loggedIn) item.style.setProperty('display', 'none', 'important');
      else item.style.removeProperty('display');
    });

  let logoutItem = $id('navLogoutItem');
  if (loggedIn && !logoutItem) {
    const ul = document.querySelector('.navbar-nav');
    if (!ul) return;
    logoutItem = document.createElement('li');
    logoutItem.className = 'nav-item';
    logoutItem.id = 'navLogoutItem';
    const link = document.createElement('a');
    link.className = 'nav-link';
    link.href = '#';
    link.id = 'navLogout';
    link.textContent = 'Mi cuenta / Salir';
    link.addEventListener('click', (e) => {
      e.preventDefault();
      logout();
    });
    logoutItem.appendChild(link);
    ul.appendChild(logoutItem);
  }
  if (logoutItem) logoutItem.style.display = loggedIn ? '' : 'none';

  // Avisa a otros modulos (Hoy/actividades, comido diario) del cambio de sesion.
  window.dispatchEvent(new CustomEvent('miplan-auth-change', { detail: { loggedIn } }));
}

function logout() {
  clearToken();
  setAuthUI(false);
  const resultCard = $id('resultCard');
  if (resultCard) resultCard.classList.add('d-none');
  showToast('Has cerrado sesion.', 'success');
}

export async function saveProfile(data) {
  if (!getToken()) return false;
  try {
    await profileApi.save(data);
    return true;
  } catch (err) {
    console.warn('No se pudo guardar el perfil:', err.message);
    return false;
  }
}

// Carga el perfil guardado y repinta las macros (sin usar HTML de la BD:
// los datos antiguos podian traer un campo html, que se ignora siempre).
async function loadProfileToUI() {
  if (!getToken()) return;
  try {
    const json = await profileApi.get();
    const macros = json.data?.macros;
    // Si ya hay un plan calculado/restaurado en pantalla, no lo pisamos con
    // el resumen del perfil (quedarían ficha y semana desincronizados).
    const hayPlanEnPantalla = Boolean($id('planGenerated')?.firstElementChild);
    if (macros && typeof macros.calories === 'number' && !hayPlanEnPantalla) {
      const caloriesText = $id('caloriesText');
      const macrosList = $id('macrosList');
      const resultCard = $id('resultCard');
      if (caloriesText) {
        const fmt = (n) =>
          String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        caloriesText.textContent =
          `Objetivo: ${fmt(macros.calories)} kcal/día · TDEE aprox. ${fmt(macros.tdee)} kcal` +
          (macros.bmr ? ` · BMR ${fmt(macros.bmr)} kcal` : '');
      }
      if (macrosList) macrosList.innerHTML = macrosHtml(macros);
      setHoyDatos({ objetivoKcal: macros.calories });
      setProgresoContext({ objetivo: json.data?.form?.goal, kcalActual: macros.calories });
      if (macros.proteinG) setActivityWeight(macros.proteinG / 2);
      if (resultCard) {
        resultCard.classList.remove('d-none');
        $id('weekEmpty')?.classList.add('d-none');
      }
    }
    setAuthUI(true);
  } catch {
    setAuthUI(false);
  }
}

async function handleAuthSubmit(event, kind) {
  event.preventDefault();
  const payload =
    kind === 'register'
      ? {
          name: $id('regName')?.value.trim() || undefined,
          email: $id('regEmail')?.value.trim(),
          password: $id('regPassword')?.value,
        }
      : {
          email: $id('loginEmail')?.value.trim(),
          password: $id('loginPassword')?.value,
        };
  const submitBtn = event.target.querySelector('[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;
  try {
    const data =
      kind === 'register' ? await authApi.register(payload) : await authApi.login(payload);
    saveToken(data.token);
    closeModal(kind === 'register' ? 'modalRegister' : 'modalLogin');
    showToast(
      kind === 'register'
        ? 'Registrado y logueado correctamente'
        : `Bienvenido ${data.user.name || data.user.email}`,
      'success',
    );
    setAuthUI(true);
    await loadProfileToUI();
  } catch (err) {
    showToast(err.message || 'Error de autenticacion');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

export function initAuth() {
  $id('formRegister')?.addEventListener('submit', (e) => handleAuthSubmit(e, 'register'));
  $id('formLogin')?.addEventListener('submit', (e) => handleAuthSubmit(e, 'login'));
  setAuthUI(Boolean(getToken()));
  loadProfileToUI();
}
