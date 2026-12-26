'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {quoteShipping,configuration}=require('./melhor-envio-service');
const {authorizeShipping}=require('./shipping-provider');
const env={SHIPPING_PROVIDER:'melhor_envio',MELHOR_ENVIO_TOKEN:'private-test-token',MELHOR_ENVIO_USER_AGENT:'Fios Perfeitos (test@example.com)',CORREIOS_PACKAGE_TARE_GRAMS:'100',CORREIOS_PACKAGE_MAX_ITEMS:'3'};
const input={cep:'01001-000',items:[{sku:'A',quantity:2}]};
function result(overrides={}) {return {id:1,name:'PAC',company:{id:1},price:'10.00',custom_price:'25.90',delivery_time:2,custom_delivery_time:6,packages:[{}],...overrides};}
function dependencies(overrides={}) {return {env,lookup:async()=>({active:true,shippingWeightGrams:500,price:40}),fetch:async()=>({ok:true,json:async()=>[result(),result({id:2,name:'SEDEX',custom_price:'35.50',custom_delivery_time:3})]}),...overrides};}
test('production quote uses server weights and values, known box and customized rates',async()=>{
    const deps=dependencies({fetch:async(url,options)=>{
        assert.equal(url,'https://www.melhorenvio.com.br/api/v2/me/shipment/calculate');
        assert.equal(options.headers.Authorization,'Bearer private-test-token');
        const body=JSON.parse(options.body);
        assert.deepEqual(body.volumes,[{length:16,width:24,height:8,weight:1.1,insurance:80}]);
        assert.deepEqual(body.from,{postal_code:'04883000'}); assert.deepEqual(body.to,{postal_code:'01001000'});
        assert.equal(body.services,'1,2'); assert.equal(options.redirect,'error');
        return {ok:true,json:async()=>[result()]};
    }});
    const quote=await quoteShipping({...input,weight:1,cost:0},deps);
    assert.equal(quote.options[0].cost,25.9);assert.equal(quote.options[0].transitDays,6);assert.equal(quote.options[0].preparationDays,3);
    assert.doesNotMatch(JSON.stringify(quote),/private-test-token|test@example/);
});
test('configuration requires account and explicit safe package capacity',()=>{
    assert.throws(()=>configuration({}));
    for(const values of [{MELHOR_ENVIO_TOKEN:''},{CORREIOS_PACKAGE_MAX_ITEMS:''},{CORREIOS_PACKAGE_TARE_GRAMS:''},{SHIPPING_PACKAGE_MAX_WEIGHT_GRAMS:'3000'}]) assert.throws(()=>configuration({...env,...values}));
});
test('authorized fixed weight includes box and allows products without measured shipping weights',async()=>{
    const fixedEnv={...env,CORREIOS_PACKAGE_TARE_GRAMS:'40',CORREIOS_PACKAGE_MAX_ITEMS:'4',SHIPPING_WEIGHT_MODE:'fixed',SHIPPING_PACKAGE_FIXED_WEIGHT_GRAMS:'2000'};
    for(const quantity of [1,4]) {
        const quote=await quoteShipping({cep:input.cep,items:[{sku:'A',quantity}],weight:1},dependencies({env:fixedEnv,lookup:async()=>({price:40,weight:'250ml'}),fetch:async(url,options)=>{
            const body=JSON.parse(options.body); assert.equal(body.volumes[0].weight,2); assert.equal(body.volumes[0].insurance,40*quantity);
            return {ok:true,json:async()=>[result()]};
        }}));
        assert.equal(quote.options[0].estimatedWeight,true);assert.equal(quote.options[0].quoteWeightGrams,2000);
    }
    const multi=await quoteShipping({cep:input.cep,items:[{sku:'A',quantity:11}]},dependencies({env:fixedEnv}));
    assert.equal(multi.options[0].packageCount,4);assert.equal(multi.options[0].cost,103.6);assert.equal(multi.options[0].quoteWeightGrams,8000);
    const estimated=await quoteShipping({cep:input.cep,items:[{sku:'A',quantity:11}]},dependencies({env:fixedEnv,lookup:async()=>({price:40,weight:'250ml'})}));
    assert.equal(estimated.options[0].packageCount,3);assert.equal(estimated.options[0].cost,77.7);
    const split=await quoteShipping(input,dependencies({env:fixedEnv,lookup:async()=>({price:40,shippingWeightGrams:1100})}));
    assert.equal(split.options[0].packageCount,2);
    await assert.rejects(quoteShipping(input,dependencies({env:fixedEnv,lookup:async()=>null})),e=>e.code==='SHIPPING_PRODUCT_DATA_MISSING');
    for(const value of ['','0','NaN','2040']) assert.throws(()=>configuration({...fixedEnv,SHIPPING_PACKAGE_FIXED_WEIGHT_GRAMS:value}));
});
test('missing shipping weights, overweight and capacity do not call provider',async()=>{
    const notCalled=async()=>assert.fail('provider should not be called');
    await assert.rejects(quoteShipping(input,dependencies({lookup:async()=>({price:40,weight:'500ml'}),fetch:notCalled})),e=>e.code==='SHIPPING_PRODUCT_DATA_MISSING');
    await assert.rejects(quoteShipping(input,dependencies({lookup:async()=>({price:40,shippingWeightGrams:2000}),fetch:notCalled})),e=>e.code==='PACKAGE_CAPACITY');
    const multi=await quoteShipping({...input,items:[{sku:'A',quantity:4}]},dependencies());assert.equal(multi.options[0].packageCount,2);
});
test('only valid single-package PAC and SEDEX with price and deadline are offered',async()=>{
    const rows=[result(),result({id:99}),result({error:'unavailable'}),result({custom_price:'bad'}),result({custom_delivery_time:null}),result({custom_delivery_time:''}),result({packages:[{},{}]}),result({company:{id:9}})];
    const quote=await quoteShipping(input,dependencies({fetch:async()=>({ok:true,json:async()=>rows})}));
    assert.equal(quote.options.length,1);
});
test('provider errors are sanitized and never become free shipping',async()=>{
    for(const fetch of [async()=>{throw Error('private-test-token');},async()=>({ok:false}),async()=>({ok:true,json:async()=>({errors:'secret'})}),async()=>({ok:true,json:async()=>[result({custom_price:'0'})]})]) {
        await assert.rejects(quoteShipping(input,dependencies({fetch})),error=>error.code==='SHIPPING_UNAVAILABLE'&&!error.message.includes('private-test-token'));
    }
});
test('checkout requotes server side and rejects altered or stale service selections',async()=>{
    await assert.rejects(authorizeShipping({...input,selection:{code:'me:1',cost:0.01}},dependencies()),e=>e.code==='SHIPPING_QUOTE_CHANGED');
    await assert.rejects(authorizeShipping({...input,selection:{code:'03298',cost:25.9}},dependencies()),e=>e.code==='SHIPPING_QUOTE_CHANGED');
    const shipping=await authorizeShipping({...input,selection:{code:'me:1',cost:25.9}},dependencies());
    assert.equal(shipping.cost,25.9);assert.equal(shipping.provider,'melhor_envio');assert.equal(shipping.carrier,'Correios');
});
test('provider authentication errors retain safe diagnostic codes without leaking body or credentials',async()=>{
    for(const [status,code] of [[401,'SHIPPING_AUTH_FAILED'],[403,'SHIPPING_ACCESS_DENIED'],[422,'SHIPPING_PROVIDER_REQUEST_INVALID']]) {
        const diagnostics=[];
        await assert.rejects(quoteShipping(input,dependencies({diagnostic:data=>diagnostics.push(data),fetch:async()=>({ok:false,status,json:async()=>({token:'private-test-token',address:'private'})})})),error=>error.code===code&&!/private|token/i.test(error.message));
        assert.deepEqual(diagnostics,[{stage:'http',provider:'melhor_envio',httpStatus:status}]);
    }
});
test('invalid service diagnostics contain only safe flags, not upstream error text',async()=>{
    const diagnostics=[];
    await assert.rejects(quoteShipping(input,dependencies({diagnostic:data=>diagnostics.push(data),fetch:async()=>({ok:true,json:async()=>[result({error:'private-test-token private address'})]})})),error=>error.code==='SHIPPING_UNAVAILABLE');
    assert.equal(diagnostics[0].providerError,true);
    assert.doesNotMatch(JSON.stringify(diagnostics),/private|address|token/i);
});

test('store delivery is independent, has a fixed server-authorized price and deadline',async()=>{
    const {quoteShipping:quote,authorizeShipping}=require('./shipping-provider');
    const unavailable=dependencies({env:{SHIPPING_PROVIDER:'melhor_envio'}});
    const result=await quote(input,unavailable);
    assert.equal(result.carrierUnavailable,true);
    const store=result.options[0]; assert.equal(store.cost,25);assert.equal(store.deliveryMinDays,3);assert.equal(store.deliveryMaxDays,5);
    const authorized=await authorizeShipping({...input,selection:{code:store.code,cost:25}},unavailable);
    assert.equal(authorized.carrier,'Fios Perfeitos');assert.equal(authorized.cost,25);
    await assert.rejects(authorizeShipping({...input,selection:{code:store.code,cost:1}},unavailable),e=>e.code==='SHIPPING_QUOTE_CHANGED');
    await assert.rejects(quote({...input,cep:'123'},unavailable));
});
test('only services available for every box are offered; sum rates and use latest deadline',async()=>{
    let call=0;
    const quote=await quoteShipping({...input,items:[{sku:'A',quantity:5}]},dependencies({fetch:async()=>{
        const n=++call;
        return {ok:true,json:async()=>[result({custom_price:n===1?'12.34':'20.01',custom_delivery_time:n===1?2:5}),...(n===1?[result({id:2,name:'SEDEX'})]:[])]};
    }}));
    assert.equal(quote.options.length,1);assert.equal(quote.options[0].cost,32.35);assert.equal(quote.options[0].transitDays,5);assert.equal(quote.options[0].packageCount,2);
});
