const carousel = document.querySelector('.home-campaigns');
if (carousel) {
    const slides = [...carousel.querySelectorAll('.campaign-slide')];
    const dots = [...carousel.querySelectorAll('[data-campaign-index]')];
    let index = 0;
    function show(next) {
        index = (next + slides.length) % slides.length;
        slides.forEach((slide, i) => { slide.hidden = i !== index; });
        dots.forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === index)));
        carousel.querySelector('.campaign-position').textContent = `${index + 1} de ${slides.length}`;
    }
    carousel.querySelector('[data-campaign-prev]').addEventListener('click', () => show(index - 1));
    carousel.querySelector('[data-campaign-next]').addEventListener('click', () => show(index + 1));
    dots.forEach((dot, i) => dot.addEventListener('click', () => show(i)));
    carousel.addEventListener('keydown', event => {
        if (event.target.closest('a')) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault(); show(index + (event.key === 'ArrowRight' ? 1 : -1));
        }
    });
}
