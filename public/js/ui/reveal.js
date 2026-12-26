// Reveal al hacer scroll con IntersectionObserver (estático, sin librerías).
// Solo se aplica a bloques ya presentes en el DOM al cargar; respeta
// prefers-reduced-motion y nunca oculta nada si no hay IntersectionObserver.
const REVEAL_SELECTOR =
  '.tool-lead, .live-preview, .tool-panel, .photo-band, .week-empty, .calc-steps-list li, .limitsNow';

export function initReveal() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;

  const elements = [...document.querySelectorAll(REVEAL_SELECTOR)];
  elements.forEach((el, i) => {
    el.classList.add('reveal');
    el.style.transitionDelay = `${(i % 4) * 60}ms`;
  });

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.08 },
  );
  elements.forEach((el) => observer.observe(el));
}
