const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../../../js/catalog/product-share.js'),'utf8');
const sharing=import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('compartilhamento usa endereço público do produto e preserva somente cupom válido',async()=>{
 const {productShareUrl}=await sharing;
 assert.equal(productShareUrl('SKU 01','PARCEIRO_10'),'https://www.fiosperfeitos.com.br/produto/SKU%2001?cupom=PARCEIRO_10');
 assert.equal(productShareUrl('SKU/01',''), 'https://www.fiosperfeitos.com.br/produto/SKU%2F01');
 for(const coupon of ['?token=secret','<script>','A'.repeat(61),'https://evil.test'])assert.equal(new URL(productShareUrl('SKU',coupon)).search,'');
 for(const sku of ['',null,'x'.repeat(161),'bad\nvalue'])assert.equal(productShareUrl(sku),'');
});
test('controles escapam nomes e oferecem cópia, WhatsApp e fallback sem dados privados',async()=>{
 const {productShareMarkup}=await sharing;
 const html=productShareMarkup({sku:'SKU-1',name:'Produto <img onerror="bad">',password:'secret'},{coupon:'CUPOM',compact:true});
 assert.match(html,/<details/);assert.match(html,/data-product-copy/);assert.match(html,/data-product-native/);assert.match(html,/https:\/\/wa.me\/\?text=/);assert.match(html,/readonly/);assert.match(html,/aria-live="polite"/);
 assert.doesNotMatch(html,/<img|password|secret/);assert.match(html,/&lt;img/);
 const url=/href="https:\/\/wa.me\/\?text=([^"]+)"/.exec(html)[1];assert.match(decodeURIComponent(url),/\/produto\/SKU-1\?cupom=CUPOM/);
});
test('página do produto contém ponto de compartilhamento mesmo com produto indisponível',()=>{
 const {renderProduct}=require('./product-pages');const html=renderProduct({sku:'SKU-1',name:'Produto',price:30,stock:0}).html;
 assert.match(html,/id="productSharing" data-sku="SKU-1"/);assert.match(html,/product-sharing.css/);assert.match(html,/product-page.js\?v=sharing-1/);assert.match(html,/Produto indisponível/);
});
