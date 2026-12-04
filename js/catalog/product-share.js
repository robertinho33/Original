const ORIGIN='https://www.fiosperfeitos.com.br';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function productShareUrl(sku,coupon=''){
 if(typeof sku!=='string'||!sku.trim()||sku.length>160||/[\x00-\x1f\x7f]/.test(sku))return '';
 const url=new URL('/produto/'+encodeURIComponent(sku),ORIGIN);
 if(typeof coupon==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(coupon))url.searchParams.set('cupom',coupon);
 return url.href;
}
export function productShareMarkup(product,{coupon='',compact=false}={}){
 const url=productShareUrl(String(product.sku??''),coupon);if(!url)return '';
 const name=String(product.name||'Produto Fios Perfeitos').slice(0,180),text=name+' — Fios Perfeitos\n'+url;
 const controls=`<div class="product-share-controls" data-share-sku="${esc(product.sku)}" data-share-name="${esc(name)}" data-share-coupon="${esc(coupon)}"><button type="button" class="product-share-button" data-product-native>Compartilhar</button><button type="button" class="product-share-button" data-product-copy>Copiar link</button><a class="product-share-button" href="https://wa.me/?text=${esc(encodeURIComponent(text))}" target="_blank" rel="noopener noreferrer">WhatsApp</a><label class="product-share-fallback" hidden>Link do produto<input type="text" readonly value="${esc(url)}"></label><p class="product-share-status" role="status" aria-live="polite"></p></div>`;
 return compact?`<details class="product-share"><summary>Compartilhar produto</summary>${controls}</details>`:`<section class="product-share" aria-label="Compartilhar produto">${controls}</section>`;
}
const mounted=new WeakSet();
export function mountProductSharing(root=document){
 if(mounted.has(root))return;mounted.add(root);
 root.addEventListener('click',async event=>{
  const button=event.target.closest?.('[data-product-copy],[data-product-native]');if(!button||!root.contains(button))return;
  event.preventDefault();event.stopPropagation();
  const controls=button.closest('[data-share-sku]'),message=controls.querySelector('[role=status]'),url=productShareUrl(controls.dataset.shareSku,controls.dataset.shareCoupon);
  if(!url)return;button.disabled=true;message.textContent='';
  try{
   if(button.hasAttribute('data-product-native')&&typeof navigator.share==='function'){
    try{await navigator.share({title:controls.dataset.shareName,text:controls.dataset.shareName+' — Fios Perfeitos',url});message.textContent='Opções de compartilhamento abertas.';}catch(error){if(error.name!=='AbortError')throw error;}return;
   }
   await navigator.clipboard.writeText(url);message.textContent='Link copiado. Pronto para compartilhar.';
  }catch{
   const fallback=controls.querySelector('.product-share-fallback');fallback.hidden=false;const field=fallback.querySelector('input');field.value=url;field.focus();field.select();message.textContent='Selecione e copie o link acima ou use WhatsApp.';
  }finally{button.disabled=false;}
 });
}
