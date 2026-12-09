const navigation = document.querySelector('.mobile-shop-nav');
const count = document.getElementById('cartCount');
const mobileCount = navigation.querySelector('[data-shop-cart-count]');

function syncCartCount() {
    const quantity = Number(count.textContent);
    mobileCount.textContent = quantity > 0 ? ` (${quantity})` : '';
}

navigation.addEventListener('click', (event) => {
    const action = event.target.closest('[data-shop-action]');
    if (!action) return;

    const control = document.getElementById(action.dataset.shopAction);
    if (control instanceof HTMLInputElement) {
        control.focus();
        control.scrollIntoView({ block: 'nearest' });
    } else {
        control.click();
    }
});

new MutationObserver(syncCartCount).observe(count, {
    childList: true,
    characterData: true,
    subtree: true
});
syncCartCount();

const mobileLayout = matchMedia('(max-width: 700px)');
const headerActions = document.querySelectorAll('.store-header-actions button');

function syncHeaderTabStops() {
    headerActions.forEach((button) => {
        button.tabIndex = mobileLayout.matches ? -1 : 0;
    });
}

mobileLayout.addEventListener('change', syncHeaderTabStops);
syncHeaderTabStops();
