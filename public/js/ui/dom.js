export function $id(id) {
  return document.getElementById(id);
}

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// Aviso flotante (sustituye a los alert() de la version original).
export function showToast(message, type = 'danger') {
  const container = $id('toastContainer');
  if (!container || typeof bootstrap === 'undefined') {
    console.warn(message);
    return;
  }
  const el = document.createElement('div');
  el.className = `alert alert-${type} alert-dismissible fade show shadow-sm`;
  el.setAttribute('role', 'alert');
  el.innerHTML = `${escapeHtml(message)}<button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button>`;
  container.appendChild(el);
  setTimeout(() => {
    bootstrap.Alert.getOrCreateInstance(el).close();
  }, 4500);
}

export function closeModal(id) {
  const el = $id(id);
  if (el && typeof bootstrap !== 'undefined') {
    bootstrap.Modal.getInstance(el)?.hide();
  }
}
