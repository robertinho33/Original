const carousel = document.querySelector('.home-campaigns');
if (carousel) {
    const slides = [...carousel.querySelectorAll('.campaign-slide')];
    const dots = [...carousel.querySelectorAll('[data-campaign-index]')];
    const pause = carousel.querySelector('[data-campaign-pause]');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0, timer, paused = reducedMotion.matches, hovering = false;
    function show(next) {
        index = (next + slides.length) % slides.length;
        slides.forEach((slide, i) => { slide.hidden = i !== index; });
        dots.forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === index)));
        carousel.querySelector('.campaign-position').textContent = `${index + 1} de ${slides.length}`;
    }
    function schedule() {
        clearTimeout(timer);
        pause.textContent = paused ? 'Retomar rolagem' : 'Pausar rolagem';
        pause.setAttribute('aria-pressed', String(paused));
        if (!paused && !hovering && !document.hidden && !carousel.contains(document.activeElement)) {
            timer = setTimeout(() => { show(index + 1); schedule(); }, 7000);
        }
    }
    function select(next) { show(next); schedule(); }
    carousel.querySelector('[data-campaign-prev]').addEventListener('click', () => select(index - 1));
    carousel.querySelector('[data-campaign-next]').addEventListener('click', () => select(index + 1));
    dots.forEach((dot, i) => dot.addEventListener('click', () => select(i)));
    pause.addEventListener('click', () => { paused = !paused; schedule(); });
    carousel.addEventListener('mouseenter', () => { hovering = true; schedule(); });
    carousel.addEventListener('mouseleave', () => { hovering = false; schedule(); });
    carousel.addEventListener('focusin', schedule);
    carousel.addEventListener('focusout', () => queueMicrotask(schedule));
    document.addEventListener('visibilitychange', schedule);
    reducedMotion.addEventListener('change', () => { paused = reducedMotion.matches; schedule(); });
    carousel.addEventListener('keydown', event => {
        if (event.target.closest('a')) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault(); select(index + (event.key === 'ArrowRight' ? 1 : -1));
        }
    });
    schedule();
}
