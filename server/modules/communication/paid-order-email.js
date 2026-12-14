'use strict';
const RECIPIENT='robertinho33@gmail.com';
const clean=v=>String(v??'').replace(/[\r\n]+/g,' ').slice(0,1500);
const money=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function configuration(env=process.env){return env.SALES_EMAIL_ENABLED==='true'&&env.RESEND_API_KEY&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(env.SALES_EMAIL_FROM||'')?{key:env.RESEND_API_KEY,from:env.SALES_EMAIL_FROM}:null;}
function content(order){
 const a=order.address||order.shipping?.address||order.customer?.address||{},review=order.payment?.reviewRequired||order.stock?.status==='released'||order.stock?.reviewRequired;
 return ['FIOS PERFEITOS — PAGAMENTO CONFIRMADO',review?'ATENÇÃO: conferir estoque antes da expedição.':'Pagamento confirmado pelo provedor. Preparar pedido.',
 'Pedido: '+clean(order.orderNumber),'Cliente: '+clean(order.customer?.name),'E-mail: '+clean(order.customer?.email),'Telefone: '+clean(order.customer?.phone),'',
 'PRODUTOS',...(order.items||[]).map(i=>`${Number(i.quantity)||0}x ${clean(i.name||i.sku)} | SKU ${clean(i.sku)} | unitário ${money(i.unitPrice??i.price)} | subtotal ${money(Number(i.quantity)*(i.unitPrice??i.price??0))}`),'',
 'Subtotal: '+money(order.totals?.subtotal),'Desconto: '+money(order.totals?.discount),'Frete: '+money(order.totals?.shipping),'Total pago: '+money(order.totals?.total),
 'Forma de pagamento: '+clean(order.payment?.method),'Provedor: '+clean(order.payment?.provider),'Referência do pagamento: '+clean(order.payment?.transactionId||order.payment?.transactionNsu||order.payment?.receiptNsu),
 'Cupom: '+clean(order.coupon?.code||order.couponCode||''),'',order.deliveryMethod==='pickup'?'RETIRADA NA LOJA':'ENDEREÇO DE ENTREGA',
 ...(order.deliveryMethod==='pickup'?[]:['Destinatário: '+clean(a.recipient||order.customer?.name),'Rua: '+clean(a.street),'Número: '+clean(a.number),'Complemento: '+clean(a.complement),'Bairro: '+clean(a.neighborhood),'Cidade: '+clean(a.city),'UF: '+clean(a.state),'CEP: '+clean(a.cep||a.zipCode)]),
 'Entrega: '+clean(order.shippingDetails?.name),'Observações: '+clean(order.notes),'','Dados destinados exclusivamente ao atendimento e à expedição deste pedido.'].join('\n');
}
async function notifyPaidEmail(order,deps={}){
 if(order.payment?.mode!=='production'||order.payment?.status!=='paid'||!/^AUR-[A-F0-9]{16}$/.test(order.orderNumber||''))return {sent:false,reason:'not_paid_production'};
 const cfg=(deps.configuration||configuration)(),db=deps.db||require('../../infrastructure/firebase/firebase-admin').getFirestore();
 const ref=db.collection('orderNotifications').doc(order.orderNumber+'_admin_paid_email');
 const claimed=await db.runTransaction(async tx=>{const snap=await tx.get(ref);if(snap.exists&&snap.data().status!=='not_configured')return false;tx.set(ref,{orderNumber:order.orderNumber,channel:'email',recipient:RECIPIENT,status:cfg?'sending':'not_configured',createdAt:new Date().toISOString()});return true;});
 if(!claimed)return {sent:false,reason:'already_attempted'};
 if(!cfg)return {sent:false,reason:'not_configured'};
 let result;
 try{const response=await (deps.fetch||fetch)('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+cfg.key,'Content-Type':'application/json','Idempotency-Key':'paid-sale/'+order.orderNumber},body:JSON.stringify({from:cfg.from,to:[RECIPIENT],subject:'Pagamento confirmado — '+order.orderNumber,text:content(order)}),signal:AbortSignal.timeout(10000)});const data=await response.json();result=response.ok&&data.id?{sent:true,status:'accepted',messageId:String(data.id).slice(0,200)}:{sent:false,status:'needs_review',reason:'provider_rejected'};}catch{result={sent:false,status:'needs_review',reason:'provider_unavailable'};}
 await ref.update({...result,updatedAt:new Date().toISOString()});return result;
}
async function notifyConfirmedSale(order){return Promise.allSettled([Promise.resolve().then(()=>require('./paid-order-notification').notifyPaidOrder(order)),Promise.resolve().then(()=>notifyPaidEmail(order))]);}
module.exports={RECIPIENT,configuration,content,notifyPaidEmail,notifyConfirmedSale};
