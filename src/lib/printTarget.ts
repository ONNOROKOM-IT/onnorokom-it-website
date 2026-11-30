export function printTargetElement(element: HTMLElement | null): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (!element) {
    window.print();
    return;
  }

  document.querySelectorAll('[data-print-active="true"]').forEach((el) => {
    el.removeAttribute('data-print-active');
  });

  element.setAttribute('data-print-active', 'true');
  document.body.classList.add('printing-scoped');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    element.removeAttribute('data-print-active');
    document.body.classList.remove('printing-scoped');
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    window.print();
  }, 40);
  // Fallback cleanup if browser omits afterprint (e.g. iframe preview or cancelled dialog)
  setTimeout(cleanup, 3000);
}
