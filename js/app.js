import {productShareMarkup,mountProductSharing,productShareUrl} from './catalog/product-share.js?v=20261204';
'use strict';

import { subscribeCatalog } from './catalog/catalog-service.js?v=discovery-pages-1';
import {hydrateRatings} from './catalog/product-ratings.js';
import {productReactionMarkup,hydrateProductReactions} from './catalog/product-reactions.js';
import {mountShoppingAffection} from './catalog/shopping-affection.js';
import {routinePairings} from './catalog/routine-pairings.js';

import {
    loadProducts,
    isCatalogKit,
    searchProducts,
    loadSources
} from './catalog/catalog-service.js?v=discovery-pages-1';

import { formatCurrency } from './utils/formatters.js';
import { installProductImageFallbacks } from './catalog/image-fallback.js';

installProductImageFallbacks();
mountProductSharing();


const partnerCode = (new URLSearchParams(location.search).get('cupom') || '').slice(0,60);
if (partnerCode) for (const link of document.querySelectorAll('a[href="/pages/monte-seu-ritual.html"]')) link.href='/pages/monte-seu-ritual.html?cupom='+encodeURIComponent(partnerCode);
const CATALOG_PAGE_SIZE = 8;

import { flashUrl, offerPricing, priceMarkup } from './marketing/flash-display.js';

let flashCampaign = null;
function storefrontPrice(product) {
    const offer = String(product.sku) === flashCampaign?.flashSku && offerPricing(flashCampaign);
    return offer ? priceMarkup(offer) + `<a class="flash-link" href="${flashUrl}">Ver promoção relâmpago ↗</a>`
        : `<span class="price">${formatCurrency(product.price)}</span>`;
}
async function loadStorefrontOffer() {
    try {
        const response = await fetch('/api/storefront/hero', { cache: 'no-store' });
        if (!response.ok) return;
        flashCampaign = (await response.json()).data;
        if (!offerPricing(flashCampaign)) return;
        const refresh = () => { void renderCatalog(); renderStoreHighlights(); };
        refresh();
        const expire = () => {
            if (offerPricing(flashCampaign)) return;
            clearInterval(timer);
            flashCampaign = null;
            refresh();
        };
        const timer = setInterval(expire, 1000);
        window.addEventListener('pageshow', expire);
    } catch { /* Regular catalog stays available. */ }
}
void loadStorefrontOffer();

let catalogProducts = [];
let catalogSources = [];

let catalogPage = 1;
let catalogCategory = 'todos';
let kitsOnly = !new URLSearchParams(location.search).get('search');
let catalogSourceId = 'todos';
let catalogSearch = new URLSearchParams(location.search).get('search') || '';

let catalogSort = 'priority';

const CART_STORAGE_KEY = 'aurea-cart';

let shoppingAffection = null;
let products = [];
let cart = [];

let selectedProductSku = null;
let modalQuantity = 1;
let lastProductTriggerEl = null;

const productsEl = document.querySelector('#products');
const filtersEl = document.querySelector('#filters');

// Controles visuais da vitrine
const searchInputEl = document.querySelector('#searchInput');
if (searchInputEl) searchInputEl.value=catalogSearch;
const sortSelectEl = document.querySelector('#sortSelect');
const sourceSelectEl = document.querySelector('#catalogSourceFilter');
const brandButtonsEl = document.querySelector('#catalogBrandButtons');
const catalogResultCountEl = document.querySelector('#catalogResultCount');
const paginationEl = document.querySelector('#pagination');

const cartItemsEl = document.querySelector('#cartItems');
const cartCountEl = document.querySelector('#cartCount');
const cartTotalEl = document.querySelector('#cartTotal');
const cartSummaryEl = document.querySelector('#cartSummary');

const cartDrawerEl = document.querySelector('#cartDrawer');
const backdropEl = document.querySelector('#backdrop');

const productModalEl = document.querySelector('#productModal');
const productModalBackdropEl = document.querySelector('#productModalBackdrop');
const closeProductModalButton = document.querySelector('#closeProductModal');

const productModalImageEl = document.querySelector('#productModalImage');
const productModalCategoryEl = document.querySelector('#productModalCategory');
const productModalTitleEl = document.querySelector('#productModalTitle');
const productModalDescriptionEl = document.querySelector('#productModalDescription');
const productModalWeightEl = document.querySelector('#productModalWeight');
const productModalStockEl = document.querySelector('#productModalStock');
const productModalPriceEl = document.querySelector('#productModalPrice');

const modalQuantityEl = document.querySelector('#modalQuantity');
const modalDecreaseButton = document.querySelector('#modalDecrease');
const modalIncreaseButton = document.querySelector('#modalIncrease');
const modalAddToCartButton = document.querySelector('#modalAddToCart');

function escapeHTML(value) {
    return String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

function escapeAttribute(value) {
    return escapeHTML(value);
}

/* =========================================================
   SACOLA
   ========================================================= */

function loadCart() {
    try {
        const stored = JSON.parse(
            localStorage.getItem(CART_STORAGE_KEY) || '[]'
        );

        if (!Array.isArray(stored)) {
            return [];
        }

        return stored
            .filter(
                item =>
                    item &&
                    typeof item.sku === 'string' &&
                    Number.isInteger(item.quantity) &&
                    item.quantity > 0
            )
            .map(item => ({
                sku: item.sku,
                quantity: item.quantity
            }));
    } catch (error) {
        console.error('Erro ao carregar a sacola:', error);
        return [];
    }
}

function saveCart() {
    localStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify(cart)
    );
}

function getProductBySku(sku) {
    return catalogProducts.find(product => product.sku === sku) || products.find(product => product.sku === sku);
}

function getCartTotalQuantity() {
    return cart.reduce(
        (total, item) => total + item.quantity,
        0
    );
}

function getCartTotal() {
    return cart.reduce((total, item) => {
        const product = getProductBySku(item.sku);

        return product
            ? total + (product.price * item.quantity)
            : total;
    }, 0);
}

function addToCart(
    sku,
    quantity = 1,
    openDrawerAfter = true
) {
    const product = getProductBySku(sku);

    if (!product) {
        return;
    }

    const existing = cart.find(
        item => item.sku === sku
    );

    if (existing) {
        existing.quantity += quantity;
    } else {
        cart.push({
            sku,
            quantity
        });
    }

    saveCart();
    renderCart();

    if (openDrawerAfter) {
        openCart();
    }
}

function decreaseFromCart(sku) {
    const item = cart.find(
        cartItem => cartItem.sku === sku
    );

    if (!item) {
        return;
    }

    item.quantity -= 1;

    if (item.quantity <= 0) {
        cart = cart.filter(
            cartItem => cartItem.sku !== sku
        );
    }

    saveCart();
    renderCart();
}

function removeFromCart(sku) {
    cart = cart.filter(
        item => item.sku !== sku
    );

    saveCart();
    renderCart();
}

/* =========================================================
   VML-14 â€” CAMADA DE CATÃLOGO
   ========================================================= */

function normalizeCatalogText(value) {
    return String(value ?? '')
        .trim()
        .toLocaleLowerCase('pt-BR');
}

function getCatalogCategories() {
    return [
        ...new Set(
            catalogProducts
                .map(product => product.category)
                .filter(Boolean)
        )
    ].sort((a, b) =>
        String(a).localeCompare(
            String(b),
            'pt-BR'
        )
    );
}

function getCatalogSources() {
    return catalogSources
        .filter(
            source => source?.visible !== false
        )
        .sort((a, b) =>
            String(a.name || a.id || '')
                .localeCompare(
                    String(b.name || b.id || ''),
                    'pt-BR'
                )
        );
}

function startCatalogRealtime() {
    subscribeCatalog(updatedProducts => {
        catalogProducts = Array.isArray(updatedProducts)
            ? updatedProducts
            : [];

        products = catalogProducts;

        try {
            renderCatalog();
            renderStoreHighlights();
        } catch (error) {
            console.error(
                '[CATALOG] Falha ao atualizar vitrine:',
                error
            );
        }
    });
}

async function refreshCatalog() {
    const [
        loadedProducts,
        loadedSources
    ] = await Promise.all([
        loadProducts(),
        loadSources()
    ]);

    catalogProducts = Array.isArray(loadedProducts)
        ? loadedProducts
        : [];

    catalogSources = Array.isArray(loadedSources)
        ? loadedSources
        : [];

    products = catalogProducts;
    renderStoreHighlights();
    shoppingAffection?.render();

    return catalogProducts;
}

async function getCatalogResults() {
    const filters = {
        kitsOnly,
        featuredPages: !kitsOnly && !catalogSearch.trim() && catalogCategory === 'todos'
            && catalogSourceId === 'todos' && catalogSort === 'priority',
        category:
            catalogCategory === 'todos'
                ? ''
                : catalogCategory,

        sourceId:
            catalogSourceId === 'todos'
                ? ''
                : catalogSourceId,

        page: catalogPage,
        pageSize: CATALOG_PAGE_SIZE,

        sort: catalogSort,
        query: catalogSearch
    };

    return searchProducts(
        catalogSearch,
        filters
    );
}

function renderFilters() {
    if (!filtersEl) {
        return;
    }

    const categories =
        getCatalogCategories();

    filtersEl.innerHTML = `
        <div class="catalog-filter-group">
            <button type="button" data-category="kits">Kits</button>
            <button
                type="button"
                class="active"
                data-category="todos"
            >
                Todos
            </button>

            ${categories.map(category => `
                <button
                    type="button"
                    data-category="${escapeAttribute(category)}"
                >
                    ${escapeHTML(category)}
                </button>
            `).join('')}
        </div>
    `;

    if (sourceSelectEl) {
        const selectedSource = sourceSelectEl.value || 'todos';
        sourceSelectEl.innerHTML = `
            <option value="todos">Todas as marcas</option>
            ${getCatalogSources().map(source => `
                <option value="${escapeAttribute(source.id)}">
                    ${escapeHTML(source.name || source.id)}
                </option>
            `).join('')}
        `;
        sourceSelectEl.value = selectedSource;
    }

    if (brandButtonsEl) {
        const logos = {ecobelle:'/assets/brands/ecobelle.png',inovax:'/assets/brands/inovax.jpg',brae:'/assets/brands/brae.png'};
        brandButtonsEl.innerHTML = `<button type="button" class="catalog-brand-button ${catalogSourceId === 'todos' ? 'is-selected' : ''}" data-brand-source="todos" aria-pressed="${catalogSourceId === 'todos'}"><span class="all-brand-symbol" aria-hidden="true">✳</span><span>Todas as marcas</span></button>` + getCatalogSources().map(source => `<button type="button" class="catalog-brand-button brand-filter-${escapeAttribute(source.id)} ${catalogSourceId === source.id ? 'is-selected' : ''}" data-brand-source="${escapeAttribute(source.id)}" aria-pressed="${catalogSourceId === source.id}" aria-label="Filtrar por ${escapeAttribute(source.name || source.id)}">${logos[source.id] ? `<img src="${logos[source.id]}" alt="${escapeAttribute(source.name || source.id)}" loading="lazy">` : `<span class="brand-wordmark">${escapeHTML(source.name || source.id)}</span>`}<span>${escapeHTML(source.name || source.id)}</span></button>`).join('');
        brandButtonsEl.querySelectorAll('[data-brand-source]').forEach(button => button.addEventListener('click', () => {
            catalogSourceId = button.dataset.brandSource || 'todos'; sourceSelectEl.value = catalogSourceId; catalogPage = 1; renderFilters(); renderCatalog(); document.getElementById('colecao')?.scrollIntoView({block:'start'});
        }));
    }
    filtersEl
        .querySelectorAll(
            'button[data-category]'
        )
        .forEach(button => {
            button.classList.toggle(
                'active',
                (kitsOnly ? button.dataset.category === 'kits' : button.dataset.category === catalogCategory)
            );

            button.addEventListener(
                'click',
                () => {
                    kitsOnly = button.dataset.category === 'kits';
                    catalogCategory = kitsOnly ? 'todos' : (button.dataset.category || 'todos');

                    catalogPage = 1;

                    renderFilters();
                    renderCatalog();
                }
            );
        });
}

function renderPagination(totalPages) {
    if (!paginationEl) {
        return;
    }

    if (catalogPage > totalPages) {
        catalogPage = totalPages;
    }

    if (totalPages <= 1) {
        paginationEl.innerHTML = '';
        return;
    }

    const buttons = [];

    buttons.push(`
        <button
            type="button"
            class="pagination-button"
            data-page="${catalogPage - 1}"
            ${catalogPage === 1 ? 'disabled' : ''}
            aria-label="Página anterior"
        >
            Anterior
        </button>
    `);

    const start = Math.max(
        1,
        catalogPage - 2
    );

    const end = Math.min(
        totalPages,
        start + 4
    );

    for (
        let page = start;
        page <= end;
        page += 1
    ) {
        buttons.push(`
            <button
                type="button"
                class="pagination-button ${
                    page === catalogPage
                        ? 'active'
                        : ''
                }"
                data-page="${page}"
                aria-current="${
                    page === catalogPage
                        ? 'page'
                        : 'false'
                }"
            >
                ${page}
            </button>
        `);
    }

    buttons.push(`
        <button
            type="button"
            class="pagination-button"
            data-page="${catalogPage + 1}"
            ${
                catalogPage === totalPages
                    ? 'disabled'
                    : ''
            }
            aria-label="Próxima página"
        >
            Próxima
        </button>
    `);

    paginationEl.innerHTML =
        buttons.join('');

    paginationEl
        .querySelectorAll(
            'button[data-page]'
        )
        .forEach(button => {
            button.addEventListener(
                'click',
                () => {
                    const page =
                        Number(
                            button.dataset.page
                        );

                    if (
                        !Number.isInteger(page) ||
                        page < 1 ||
                        page > totalPages
                    ) {
                        return;
                    }

                    catalogPage = page;

                    renderCatalog();

                    productsEl?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start'
                    });
                }
            );
        });
}

async function renderCatalog() {
    document.querySelectorAll('[data-store-query]').forEach(button => {
        const selected = button.dataset.storeQuery === 'kit' ? kitsOnly : !kitsOnly && catalogSearch === button.dataset.storeQuery;
        button.setAttribute('aria-pressed', String(selected));
    });
    filtersEl?.querySelectorAll('[data-category]').forEach(button => {
        const selected = kitsOnly ? button.dataset.category === 'kits' : button.dataset.category === catalogCategory;
        button.classList.toggle('active', selected);
        button.setAttribute('aria-pressed', String(selected));
    });
    if (!productsEl) {
        return;
    }

    productsEl.setAttribute("aria-busy", "true");
    productsEl.innerHTML = `
        <div class="catalog-empty">
            <p>Carregando catálogo...</p>
        </div>
    `;

    try {
        const result =
            await getCatalogResults();

        const items =
            Array.isArray(result)
                ? result
                : (
                    Array.isArray(result?.items)
                        ? result.items
                        : []
                );

        const total =
            Number.isFinite(result?.total)
                ? result.total
                : items.length;

        if (catalogResultCountEl) {
            catalogResultCountEl.textContent =
                `${total} ${total === 1 ? 'produto' : 'produtos'}`;
        }

        products =
            items.length
                ? items
                : products;

        productsEl.setAttribute('aria-busy', 'false');
        if (!items.length) {
            if (catalogResultCountEl) {
                catalogResultCountEl.textContent = '0 produtos';
            }
            productsEl.innerHTML = `
                <div class="catalog-empty">
                    <p>
                        Nenhum produto encontrado. Tente outro termo ou ajuste os filtros.
                    </p>
                </div>
            `;

            renderPagination(0);
            return;
        }

        productsEl.innerHTML =
            items.map(product => {
                const image =
                    product.image
                        ? `
                            <img
                                class="product-image" decoding="async" width="300" height="300"
                                src="${escapeAttribute(
                                    product.image
                                )}"
                                alt="${escapeAttribute(
                                    product.name
                                )}"
                                loading="lazy" decoding="async" width="640" height="640"
                            >
                        `
                        : `
                            <div
                                class="product-image-placeholder product-image-fallback"
                                role="img"
                                aria-label="Foto do produto indisponível"
                            >
                                ${product.sourceId === 'truss' ? 'Imagem indisponível' : 'Fios Perfeitos'}
                            </div>
                        `;

                const weight =
                    product.weight
                        ? `
                            <small
                                class="product-weight"
                            >
                                ${escapeHTML(
                                    product.weight
                                )}
                            </small>
                        `
                        : '';

                const source =
                    product.sourceName
                        ? `
                            <small
                                class="product-source"
                            >
                                ${escapeHTML(
                                    product.sourceName
                                )}
                            </small>
                        `
                        : '';

                const stock =
                    Number.isFinite(
                        Number(product.stock)
                    )
                        ? `
                            <small
                                class="product-stock"
                                data-stock="${Number(product.stock)}"
                            >
                                Estoque: ${Number(product.stock)}
                            </small>
                        `
                        : '';

                return `
                    <article
                        class="product"
                        data-product-sku="${escapeAttribute(
                            product.sku
                        )}"
                    >
                        <div class="product-visual">
                            <button class="product-detail-button" type="button" aria-label="Ver detalhes de ${escapeAttribute(product.name)}">${image}</button>

                            <span class="tag">
                                ${escapeHTML(
                                    product.category ||
                                    'Produto'
                                )}
                            </span>
                        </div>

                        <div class="product-info">
                            <h3><a href="${escapeAttribute(productShareUrl(String(product.sku),partnerCode))}">
                                ${escapeHTML(
                                    product.name
                                )}</a>
                            </h3>

                            <p>
                                ${escapeHTML(
                                    product.description ||
                                    ''
                                )}
                            </p>

                            ${source}
                            <div class="product-rating" data-rating-sku="${escapeAttribute(product.sku)}" aria-live="polite">☆☆☆☆☆ · Carregando avaliações</div>
                            ${productReactionMarkup(product.sku)}
                            ${weight}
                            ${stock}

                            <div class="product-bottom">
                                ${storefrontPrice(product)}

                                <button
                                    class="add"
                                    type="button"
                                    data-add="${escapeAttribute(
                                        product.sku
                                    )}"
                                    aria-label="Adicionar ${escapeAttribute(
                                        product.name
                                    )} à sacola"
                                >
                                    Adicionar <span aria-hidden="true">→</span>
                                </button>
                            </div>
                            ${productShareMarkup(product,{coupon:partnerCode,compact:true})}
                        </div>
                    </article>
                `;
            }).join('');

        renderPagination(result.totalPages || 1);
        void hydrateRatings(productsEl);
        void hydrateProductReactions(productsEl);

    } catch (error) {
        console.error(
            'Erro ao renderizar catálogo:',
            error
        );

        if (catalogResultCountEl) {
            catalogResultCountEl.textContent = 'Catálogo indisponível';
        }

        productsEl.innerHTML = `
            <div class="catalog-empty">
                <p>
                    Não foi possível carregar o catálogo.
                </p>
            </div>
        `;

        productsEl.setAttribute('aria-busy', 'false');
        renderPagination(0);
    }
}

/* =========================================================
   SACOLA â€” RENDER E MODAIS
   ========================================================= */

function renderCart() {
    if (!cartItemsEl) {
        return;
    }

    const validCart = cart.filter(
        item => getProductBySku(item.sku)
    );

    if (validCart.length !== cart.length) {
        cart = validCart;
        saveCart();
    }

    const totalQuantity =
        getCartTotalQuantity();

    if (cartCountEl) {
        cartCountEl.textContent =
            totalQuantity;
    }

    if (cartSummaryEl) {
        cartSummaryEl.textContent =
            totalQuantity === 1
                ? '1 item'
                : `${totalQuantity} itens`;
    }

    if (!cart.length) {
        cartItemsEl.innerHTML = `
            <div class="empty">
                Sua sacola está esperando por você.
            </div>
        `;

        if (cartTotalEl) {
            cartTotalEl.textContent =
                formatCurrency(0);
        }

        return;
    }

    cartItemsEl.innerHTML =
        cart.map(item => {
            const product =
                getProductBySku(item.sku);

            if (!product) {
                return '';
            }

            const image =
                product.image
                    ? `
                        <img
                            src="${escapeAttribute(
                                product.image
                            )}"
                            alt="${escapeAttribute(
                                product.name
                            )}"
                            loading="lazy"
                        >
                    `
                    : '';

            const subtotal =
                product.price *
                item.quantity;

            return `
                <div class="cart-row">
                    <div class="mini">
                        ${image}
                    </div>

                    <div class="cart-product-info">
                        <h4>
                            ${escapeHTML(
                                product.name
                            )}
                        </h4>

                        <small>
                            ${formatCurrency(
                                product.price
                            )} cada
                        </small>

                        <div class="quantity-control">
                            <button
                                type="button"
                                data-decrease="${escapeAttribute(
                                    product.sku
                                )}"
                            >
                                -
                            </button>

                            <span>
                                ${item.quantity}
                            </span>

                            <button
                                type="button"
                                data-increase="${escapeAttribute(
                                    product.sku
                                )}"
                            >
                                +
                            </button>
                        </div>

                        <strong>
                            ${formatCurrency(
                                subtotal
                            )}
                        </strong>
                    </div>

                    <button
                        class="remove"
                        type="button"
                        data-remove="${escapeAttribute(
                            product.sku
                        )}"
                    >
                        remover
                    </button>
                </div>
            `;
        }).join('');

    if (cartTotalEl) {
        cartTotalEl.textContent =
            formatCurrency(
                getCartTotal()
            );
    }
}

let cartReturnFocus = null;
function openCart() {
    cartReturnFocus = document.activeElement;
    if (cartDrawerEl) cartDrawerEl.inert = false;
    cartDrawerEl?.classList.add('open');
    backdropEl?.classList.add('show');
    requestAnimationFrame(() => document.getElementById('closeCart')?.focus());

    cartDrawerEl?.setAttribute(
        'aria-hidden',
        'false'
    );
}

document.getElementById('heroCampaignButton')?.addEventListener('click', event => {
    const href = event.currentTarget.getAttribute('href');
    if (href === '#cartItems') {
        event.preventDefault();
        openCart();
    } else if (href?.startsWith('#') && !document.getElementById(href.slice(1))) {
        event.preventDefault();
        document.getElementById('colecao')?.scrollIntoView({ behavior: 'smooth' });
    }
});

function closeCart() {
    if (cartDrawerEl?.contains(document.activeElement)) (cartReturnFocus?.isConnected ? cartReturnFocus : document.getElementById('openCart'))?.focus();
    if (cartDrawerEl) cartDrawerEl.inert = true;
    cartDrawerEl?.classList.remove('open');
    backdropEl?.classList.remove('show');

    cartDrawerEl?.setAttribute(
        'aria-hidden',
        'true'
    );
}

function updateModalQuantity() {
    if (!modalQuantityEl) {
        return;
    }

    modalQuantity = Math.max(
        1,
        Number.parseInt(
            modalQuantity,
            10
        ) || 1
    );

    modalQuantityEl.textContent =
        String(modalQuantity);
}

function getProductStock(product) {
    const stock =
        Number(product?.stock);

    if (!Number.isFinite(stock)) {
        return null;
    }

    return stock;
}

function updateModalStock(product) {
    if (!productModalStockEl) {
        return;
    }

    const stock =
        getProductStock(product);

    if (stock === null) {
        productModalStockEl.textContent =
            'Disponibilidade sob consulta';

        productModalStockEl.removeAttribute(
            'data-stock-state'
        );

        return;
    }

    if (stock <= 0) {
        productModalStockEl.textContent =
            'Produto indisponível';

        productModalStockEl.dataset.stockState =
            'out';

        return;
    }

    productModalStockEl.textContent =
        stock === 1
            ? '1 unidade disponível'
            : `${stock} unidades disponíveis`;

    productModalStockEl.dataset.stockState =
        'available';
}

function updateModalImage(product) {
    if (!productModalImageEl) {
        return;
    }

    productModalImageEl.closest('.product-modal-image')
        ?.querySelector('.product-modal-image-fallback')
        ?.remove();

    const image =
        String(
            product?.image || ''
        ).trim();

    const name =
        String(
            product?.name ||
            'Produto'
        ).trim();

    productModalImageEl.onerror = () => {
        productModalImageEl.removeAttribute(
            'src'
        );

        productModalImageEl.hidden =
            true;

        productModalImageEl.alt = '';
    };

    if (!image) {
        productModalImageEl.removeAttribute(
            'src'
        );

        productModalImageEl.hidden =
            true;

        productModalImageEl.alt = '';

        return;
    }

    productModalImageEl.hidden =
        false;

    productModalImageEl.alt =
        name;

    productModalImageEl.src =
        image;
}

function renderProductModal(product) {
    if (!product) {
        return;
    }

    const category =
        String(
            product.category || ''
        ).trim() || 'Produto';

    const name =
        String(
            product.name || ''
        ).trim() || 'Produto';

    const description =
        String(
            product.description || ''
        ).trim() ||
        'Descrição não informada.';

    const weight =
        String(
            product.weight || ''
        ).trim() ||
        'Peso não informado';

    if (productModalCategoryEl) {
        productModalCategoryEl.textContent =
            category;
    }

    if (productModalTitleEl) {
        productModalTitleEl.textContent =
            name;
    }

    if (productModalDescriptionEl) {
        productModalDescriptionEl.textContent =
            description;
    }

    if (productModalWeightEl) {
        productModalWeightEl.textContent =
            weight;
    }

    if (productModalPriceEl) {
        const price =
            Number(product.price);

        productModalPriceEl.textContent =
            Number.isFinite(price)
                ? formatCurrency(price)
                : formatCurrency(0);
    }

    renderProductComplements(product);
    const savedActions=document.getElementById('modalShoppingReactions');if(savedActions){savedActions.innerHTML=productReactionMarkup(product.sku);void hydrateProductReactions(savedActions);}
    updateModalStock(product);
    updateModalImage(product);
    updateModalQuantity();

    if (modalAddToCartButton) {
        const stock =
            getProductStock(product);

        const unavailable =
            stock !== null &&
            stock <= 0;

        modalAddToCartButton.disabled =
            unavailable;

        modalAddToCartButton.textContent =
            unavailable
                ? 'Indisponível'
                : 'Adicionar à sacola';
    }
}

function renderProductComplements(product){
 const target=document.getElementById('productComplements');if(!target)return;const suggestions=routinePairings(product,catalogProducts,cart.map(row=>row.sku));target.hidden=!suggestions.length;
 target.innerHTML=suggestions.length?'<h3>Um carinho a mais na sua rotina</h3><p>Cuidados da mesma linha para você conhecer. Uma unidade de cada produto, somente se você escolher.</p>'+suggestions.map(other=>'<article><div><strong>'+escapeHTML(other.name)+'</strong><small>'+formatCurrency(other.price)+' individual</small></div><button type="button" data-add-pair="'+escapeAttribute(other.sku)+'">Adicionar os dois · '+formatCurrency(Number(product.price)+Number(other.price))+'</button></article>').join('')+'<p>O total soma os dois produtos, sem desconto adicional. Frete no checkout.</p><p data-pair-message role="status"></p>':'';
}
document.getElementById('productComplements')?.addEventListener('click',event=>{const button=event.target.closest('[data-add-pair]');if(!button)return;const base=getProductBySku(selectedProductSku),other=getProductBySku(button.dataset.addPair);if(!base||!other)return;const enough=[base,other].every(p=>Number(p.stock)>(cart.find(item=>item.sku===p.sku)?.quantity||0));if(!enough){document.querySelector('[data-pair-message]').textContent='A quantidade disponível mudou. Confira sua sacola antes de continuar.';return;}addToCart(base.sku,1,false);addToCart(other.sku,1,false);closeProductModal();openCart();});

function openProductModal(
    sku,
    triggerElement = null
) {
    const normalizedSku =
        String(sku || '').trim();

    if (
        !normalizedSku ||
        !productModalEl
    ) {
        return;
    }

    const product =
        getProductBySku(
            normalizedSku
        );

    if (!product) {
        console.error(
            'Produto não encontrado para o SKU:',
            normalizedSku
        );

        return;
    }

    selectedProductSku =
        normalizedSku;

    modalQuantity = 1;

    if (triggerElement) {
        lastProductTriggerEl =
            triggerElement;
    }

    renderProductModal(product);
    productModalEl.inert = false;

    productModalEl.classList.add(
        'open'
    );

    productModalEl.setAttribute(
        'aria-hidden',
        'false'
    );

    document.body.classList.add(
        'modal-open'
    );

    requestAnimationFrame(() => {
        closeProductModalButton?.focus();
    });
}

function closeProductModal() {
    if (!productModalEl) {
        return;
    }

    if (productModalEl.contains(document.activeElement)) lastProductTriggerEl?.focus();
    productModalEl.inert = true;
    productModalEl.classList.remove(
        'open'
    );

    productModalEl.setAttribute(
        'aria-hidden',
        'true'
    );

    document.body.classList.remove(
        'modal-open'
    );

    selectedProductSku = null;
    modalQuantity = 1;

    if (productModalStockEl) {
        productModalStockEl.removeAttribute(
            'data-stock-state'
        );
    }

    if (modalAddToCartButton) {
        modalAddToCartButton.disabled =
            false;

        modalAddToCartButton.textContent =
            'Adicionar à sacola';
    }

    const trigger =
        lastProductTriggerEl;

    lastProductTriggerEl = null;

    requestAnimationFrame(() => {
        if (
            trigger &&
            document.contains(trigger) &&
            typeof trigger.focus === 'function'
        ) {
            trigger.focus();
        }
    });
}

function increaseModalQuantity() {
    if (!selectedProductSku) {
        return;
    }

    modalQuantity =
        Math.max(
            1,
            (
                Number.parseInt(
                    modalQuantity,
                    10
                ) || 1
            ) + 1
        );

    updateModalQuantity();
}

function decreaseModalQuantity() {
    if (!selectedProductSku) {
        return;
    }

    modalQuantity =
        Math.max(
            1,
            (
                Number.parseInt(
                    modalQuantity,
                    10
                ) || 1
            ) - 1
        );

    updateModalQuantity();
}

function addModalProductToCart() {
    if (!selectedProductSku) {
        return;
    }

    const product =
        getProductBySku(
            selectedProductSku
        );

    if (!product) {
        closeProductModal();
        return;
    }

    const stock =
        getProductStock(product);

    if (
        stock !== null &&
        stock <= 0
    ) {
        return;
    }

    const quantity =
        Math.max(
            1,
            Number.parseInt(
                modalQuantity,
                10
            ) || 1
        );

    addToCart(
        selectedProductSku,
        quantity,
        false
    );

    closeProductModal();
    openCart();
}

/* =========================================================
   EVENTOS
   ========================================================= */

let catalogSearchTimer = 0;

searchInputEl?.addEventListener('input', event => {
    window.clearTimeout(catalogSearchTimer);
    catalogSearchTimer = window.setTimeout(() => {
        kitsOnly = false;
        catalogSearch = event.target.value.trim();
        catalogPage = 1;
        renderCatalog();
    }, 220);
});

sortSelectEl?.addEventListener('change', event => {
    catalogSort = event.target.value || 'priority';
    catalogPage = 1;
    renderCatalog();
});

sourceSelectEl?.addEventListener('change', event => {
    catalogSourceId = event.target.value || 'todos';
    catalogPage = 1;
    renderCatalog();
});

productsEl?.addEventListener(
    'click',
    event => {
        const addButton =
            event.target.closest(
                '[data-add]'
            );

        if (addButton) {
            event.stopPropagation();

            addToCart(
                addButton.dataset.add
            );

            return;
        }

        if (event.target.closest('button:not(.product-detail-button), input, select, textarea')) return;
        const productCard =
            event.target.closest(
                '[data-product-sku]'
            );

        if (event.target.closest('a[href]')) return;
        if (productCard) {
            openProductModal(
                productCard.dataset.productSku,
                event.target.closest('button, a') || productCard.querySelector('.product-detail-button')
            );
        }
    }
);

cartItemsEl?.addEventListener(
    'click',
    event => {
        const increaseButton =
            event.target.closest(
                '[data-increase]'
            );

        if (increaseButton) {
            return addToCart(
                increaseButton.dataset.increase,
                1,
                false
            );
        }

        const decreaseButton =
            event.target.closest(
                '[data-decrease]'
            );

        if (decreaseButton) {
            return decreaseFromCart(
                decreaseButton.dataset.decrease
            );
        }

        const removeButton =
            event.target.closest(
                '[data-remove]'
            );

        if (removeButton) {
            removeFromCart(
                removeButton.dataset.remove
            );
        }
    }
);

document
    .querySelector('#openCart')
    ?.addEventListener(
        'click',
        openCart
    );

document
    .querySelector('#closeCart')
    ?.addEventListener(
        'click',
        closeCart
    );

backdropEl?.addEventListener(
    'click',
    closeCart
);

closeProductModalButton?.addEventListener(
    'click',
    closeProductModal
);

productModalBackdropEl?.addEventListener(
    'click',
    closeProductModal
);

modalIncreaseButton?.addEventListener(
    'click',
    () => {
        modalQuantity += 1;
        updateModalQuantity();
    }
);

modalDecreaseButton?.addEventListener(
    'click',
    () => {
        if (modalQuantity > 1) {
            modalQuantity -= 1;
            updateModalQuantity();
        }
    }
);

modalAddToCartButton?.addEventListener(
    'click',
    () => {
        if (selectedProductSku) {
            addToCart(
                selectedProductSku,
                modalQuantity,
                false
            );

            closeProductModal();
            openCart();
        }
    }
);

document
    .querySelector('#checkout')
    ?.addEventListener(
        'click',
        () => {
            if (!cart.length) {
                alert(
                    'Adicione algum produto primeiro.'
                );

                return;
            }

            window.location.href =
                'pages/checkout.html' + (new URLSearchParams(location.search).get('cupom') ? '?cupom=' + encodeURIComponent(new URLSearchParams(location.search).get('cupom').slice(0,60)) : '');
        }
    );

/* =========================================================
   INICIALIZAÃ‡ÃƒO
   ========================================================= */

shoppingAffection=mountShoppingAffection({getCatalog:()=>catalogProducts,onAdd:sku=>addToCart(sku),onDetails:(sku,trigger)=>openProductModal(sku,trigger)});

async function init() {
    try {
        cart = loadCart();

        await refreshCatalog();

        renderFilters();

        await renderCatalog();

        renderCart();
        if (new URLSearchParams(location.search).get('sacola') === '1') openCart();
        if(location.hash==='#desejos')document.getElementById('openWishlist')?.click();

    } catch (error) {
        console.error(
            'Erro ao inicializar aplicação:',
            error
        );

        if (productsEl) {
            productsEl.innerHTML = `
                <div class="catalog-error">
                    <h3>
                        Não foi possível carregar o catálogo.
                    </h3>

                    <p>
                        Tente atualizar a página.
                    </p>
                </div>
            `;
        }
    }
}

init();

function activateCatalogRealtime() {
    if (
        document.readyState ===
        'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            startCatalogRealtime,
            { once: true }
        );

        return;
    }

    startCatalogRealtime();
}

activateCatalogRealtime();


function renderStoreHighlights(){
  const target=document.getElementById('storeHighlights');if(!target)return;
  const eligible=catalogProducts.filter(p=>isCatalogKit(p)&&p.active!==false&&!/^INATIVO\b/i.test(p.name||'')&&p.image&&Number(p.stock)>0&&Number(p.price)>0).sort((a,b)=>Number(b.featured)-Number(a.featured)||(Number(b.priority)||0)-(Number(a.priority)||0));
  const brands=[...new Set(eligible.map(p=>p.sourceId||''))],picks=[];
  for(let index=0;picks.length<8&&index<eligible.length;index++){for(const brand of brands){const product=eligible.filter(p=>(p.sourceId||'')===brand)[index];if(product)picks.push(product);if(picks.length===8)break;}}
  target.innerHTML=picks.map(p=>`<article class="store-highlight-card"><button type="button" class="store-highlight-visual" data-featured-detail="${escapeAttribute(p.sku)}" aria-label="Ver detalhes de ${escapeAttribute(p.name)}"><img src="${escapeAttribute(p.image)}" alt="${escapeAttribute(p.name)}" class="product-image" width="240" height="240" loading="lazy" decoding="async"></button><div><small>${escapeHTML(p.sourceName||'Fios Perfeitos')}</small><h3>${escapeHTML(p.name)}</h3>${productReactionMarkup(p.sku)}${storefrontPrice(p)}<button type="button" data-featured-add="${escapeAttribute(p.sku)}" aria-label="Adicionar ${escapeAttribute(p.name)} à sacola">Adicionar à sacola</button></div></article>`).join('')||'<p>Nenhum kit em destaque no momento.</p>';target.setAttribute('aria-busy','false');void hydrateProductReactions(target);
}
document.addEventListener('click',event=>{
  const query=event.target.closest('[data-store-query]');
  if(query){kitsOnly=query.dataset.storeQuery === 'kit';catalogSearch=kitsOnly ? '' : query.dataset.storeQuery;catalogCategory='todos';catalogSourceId='todos';catalogPage=1;if(searchInputEl)searchInputEl.value=catalogSearch;if(sourceSelectEl)sourceSelectEl.value='todos';renderFilters();void renderCatalog();document.getElementById('colecao')?.scrollIntoView({block:'start'});}
  const add=event.target.closest('[data-featured-add]');if(add){addToCart(add.dataset.featuredAdd);return;}
  const detail=event.target.closest('[data-featured-detail]');if(detail)openProductModal(detail.dataset.featuredDetail,detail);
});
searchInputEl?.addEventListener('keydown',event=>{if(event.key!=='Enter')return;event.preventDefault();clearTimeout(catalogSearchTimer);kitsOnly=false;catalogSearch=searchInputEl.value.trim();catalogPage=1;void renderCatalog();document.getElementById('colecao')?.scrollIntoView({block:'start'});});

// Keep keyboard navigation inside the open cart and restore focus on close.
cartDrawerEl?.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); closeCart(); return; }
    if (event.key !== 'Tab') return;
    const controls = [...cartDrawerEl.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), [tabindex="0"]')].filter(node => !node.hidden && node.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
});
document.getElementById('openCart')?.addEventListener('click', () => document.getElementById('closeCart')?.focus());

productModalEl?.addEventListener('keydown', event => {
    if (event.key === 'Escape') {event.preventDefault(); closeProductModal(); return;}
    if (event.key !== 'Tab') return;
    const controls=[...productModalEl.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), [tabindex="0"]')].filter(node=>!node.hidden&&node.getClientRects().length);
    const first=controls[0],last=controls.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
});

// Escape also works if pressed before the panel receives keyboard focus.
document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (productModalEl?.classList.contains('open')) { event.preventDefault(); closeProductModal(); }
    else if (cartDrawerEl?.classList.contains('open')) { event.preventDefault(); closeCart(); }
});
