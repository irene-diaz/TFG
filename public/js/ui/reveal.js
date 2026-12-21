// Reveals al hacer scroll con IntersectionObserver (sustituye a AOS).
// Respeta prefers-reduced-motion: si esta activado no se oculta nada.
const REVEAL_SELECTOR =
  '.eyebrow, .hero-title, .hero-sub, .hero-ctas, .hero-stats, .product-card, .section-title, ' +
  '.section-lead, .service-card, .testimonial, .glass, .photo-card, .display-outline';

export function initReveal() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;

  const elements = [...document.querySelectorAll(REVEAL_SELECTOR)];
  elements.forEach((el, i) => {
    el.classList.add('reveal');
    el.style.transitionDelay = `${(i % 4) * 70}ms`;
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
    { threshold: 0.12 },
  );
  elements.forEach((el) => observer.observe(el));
}
