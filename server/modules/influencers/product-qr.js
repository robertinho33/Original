'use strict';
const QRCode = require('qrcode');
const cache = new Map();
async function createProductQr(product, coupon) {
  const sku=typeof product?.sku==='string'?product.sku.trim():'';
  if(!sku || sku.length>160 || /[\u0000-\u001f]/.test(sku) || !/^[a-zA-Z0-9_-]{1,60}$/.test(coupon||''))return null;
  const url='https://www.fiosperfeitos.com.br/produto/'+encodeURIComponent(sku)+'?'+new URLSearchParams({cupom:coupon});
  let png=cache.get(url);
  if(!png){png=await QRCode.toDataURL(url,{width:900,margin:4,errorCorrectionLevel:'M'});if(cache.size>=100)cache.delete(cache.keys().next().value);cache.set(url,png);}
  return {url,png,name:String(product.name||sku).slice(0,180)};
}
module.exports={createProductQr};
