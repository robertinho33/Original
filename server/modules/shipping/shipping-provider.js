'use strict';
const {AppError}=require('../../core/app-error');
function provider(env=process.env) {
    const name=String(env.SHIPPING_PROVIDER || 'correios');
    if(name==='correios') return require('./correios-service');
    if(name==='melhor_envio') return require('./melhor-envio-service');
    throw new AppError('A cotação automática ainda não está disponível.',{status:503,code:'SHIPPING_NOT_CONFIGURED'});
}
function configuration(env=process.env) {return provider(env).configuration(env);}
const STORE_CODE='store:fixed';
const STORE_OPTION=Object.freeze({code:STORE_CODE,name:'Frete da loja',cost:25,transitDays:5,preparationDays:0,deliveryMinDays:3,deliveryMaxDays:5,homeDelivery:true,provider:'store',carrier:'Fios Perfeitos'});
function storeQuote({cep,items}={}) {
    const destinationCep=String(cep || '').replace(/\D/g,'');
    if(!/^\d{8}$/.test(destinationCep)) throw new AppError('Informe um CEP válido para entrega.');
    require('./correios-service').normalizeItems(items);
    return {destinationCep,originCep:String(process.env.CORREIOS_ORIGIN_CEP || '04883000').replace(/\D/g,''),options:[{...STORE_OPTION}]};
}
async function quoteShipping(input,dependencies={}) {
    const base=storeQuote(input);
    try {
        const carrier=await provider(dependencies.env).quoteShipping(input,dependencies);
        return {...carrier,options:[...base.options,...carrier.options]};
    } catch(error) {
        // The independent store delivery remains available even if carriers are down.
        return {...base,carrierUnavailable:true,carrierErrorCode:error instanceof AppError?error.code:'SHIPPING_UNAVAILABLE'};
    }
}
async function authorizeShipping({cep,items,selection},dependencies={}) {
    if(!selection?.code || !Number.isFinite(selection.cost)) throw new AppError('Calcule a entrega e escolha uma opção dos Correios.');
    const quote=selection.code===STORE_CODE?storeQuote({cep,items}):await provider(dependencies.env).quoteShipping({cep,items},dependencies);
    const option=quote.options.find(item=>item.code===selection.code);
    if(!option || Math.round(option.cost*100)!==Math.round(selection.cost*100)) throw new AppError('A cotação mudou. Calcule a entrega novamente antes de pagar.',{status:409,code:'SHIPPING_QUOTE_CHANGED'});
    return {...option,carrier:option.carrier || 'Correios',originCep:quote.originCep,destinationCep:quote.destinationCep};
}
module.exports={configuration,quoteShipping,authorizeShipping};
