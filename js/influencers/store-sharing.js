import {renderProductQr} from './product-qr.js?v=2';
const origin='https://www.fiosperfeitos.com.br';
export function storeShareUrl(value){
 try{const url=new URL(value,origin);if(url.origin!==origin||url.pathname!=='/pages/vitrine-influenciador.html'||!url.searchParams.get('loja'))return '';return origin+url.pathname+'?'+new URLSearchParams({loja:url.searchParams.get('loja')});}catch{return '';}
}
export function mountStoreSharing(container){
 if(!container)return {update(){},reset(){}};
 const qr=document.createElement('section');qr.hidden=true;container.append(qr);let qrRequest=0;
 const copy=container.querySelector('[data-copy-store]'),whatsapp=container.querySelector('[data-share-store-whatsapp]'),message=container.querySelector('[data-share-message]'),field=container.querySelector('[data-share-url]');let current='';
 copy.addEventListener('click',async()=>{
  if(!current)return;
  try{await navigator.clipboard.writeText(current);message.textContent='Link copiado! Compartilhe na bio, nos stories ou nas mensagens.';}
  catch{field.focus();field.select();message.textContent='Selecione e copie o endereço acima para compartilhar.';}
 });
 return {
  update(value,name){const previous=current;current=storeShareUrl(value);if(current!==previous){const request=++qrRequest;renderProductQr(qr,null);if(current){const id=new URL(current).searchParams.get('loja');fetch('/api/discovery/stores/'+encodeURIComponent(id)).then(r=>r.ok?r.json():null).then(result=>{if(request===qrRequest&&result?.success)renderProductQr(qr,result.data.productQr);}).catch(()=>{});}}container.hidden=!current;field.value=current;message.textContent='';if(current)whatsapp.href='https://wa.me/?text='+encodeURIComponent('Conheça minha seleção de produtos na Fios Perfeitos'+(name?' — '+name:'')+': '+current);else whatsapp.removeAttribute('href');},
  reset(){qrRequest++;renderProductQr(qr,null);current='';container.hidden=true;field.value='';message.textContent='';whatsapp.removeAttribute('href');}
 };
}
