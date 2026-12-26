'use strict';
const {AppError}=require('../../core/app-error');
const capacityError=()=>new AppError('Um produto ou a quantidade de volumes excede a capacidade de envio automático. Escolha o frete da loja ou consulte o atendimento.',{status:422,code:'PACKAGE_CAPACITY'});

// Use the existing measured box and per-box item limit; never infer dimensions from ml.
async function planPackages(items,config,lookup,priceFor) {
    const limit=config.fixedWeight ?? config.maxWeight;
    const boxes=[];
    const units=[];
    for(const item of items) {
        const product=await lookup(item.sku);
        const grams=Number(product?.shippingWeightGrams);
        const known=Number.isFinite(grams)&&grams>0;
        const price=priceFor ? priceFor(product || {}) : 0;
        if(!product || product.active===false || (!known && config.fixedWeight==null) || (priceFor && (!Number.isFinite(price)||price<=0)))
            throw new AppError('Este produto ainda não possui os dados necessários para cotar o frete.',{status:422,code:'SHIPPING_PRODUCT_DATA_MISSING'});
        if(known && grams+config.tare>limit) throw capacityError();
        for(let i=0;i<item.quantity;i++) {
            units.push({sku:item.sku,grams:known?grams:0,price});
            if(units.length>20*config.maxItems) throw capacityError();
        }
    }
    // First-fit decreasing by known weight, preserving the established item capacity.
    units.sort((a,b)=>b.grams-a.grams);
    for(const unit of units) {
        let box=boxes.find(b=>b.count<config.maxItems && b.grams+unit.grams<=limit);
        if(!box) {
            if(boxes.length>=20) throw capacityError();
            box={count:0,grams:config.tare,insurance:0,items:[]};
            boxes.push(box);
        }
        box.count++; box.grams+=unit.grams; box.insurance+=unit.price;
        const existing=box.items.find(i=>i.sku===unit.sku);
        if(existing) existing.quantity++; else box.items.push({sku:unit.sku,quantity:1});
    }
    return boxes.map(b=>({...b,weight:config.fixedWeight ?? b.grams}));
}

// Only offer a service if every volume can travel by that service.
function combineOptions(groups) {
    if(!groups.length) return [];
    return groups[0].flatMap(first=>{
        const matched=groups.map(g=>g.find(o=>o.code===first.code));
        if(matched.some(o=>!o)) return [];
        const {package:singlePackage,...base}=first;
        const packages=matched.flatMap(o=>o.packages || (o.package?[o.package]:[]));
        return [{...base,...(matched.length===1 && singlePackage?{package:singlePackage}:{}),
            packages,packageCount:matched.length,
            cost:matched.reduce((sum,o)=>sum+Math.round(o.cost*100),0)/100,
            transitDays:Math.max(...matched.map(o=>o.transitDays)),
            homeDelivery:matched.every(o=>o.homeDelivery),
            ...(first.estimatedWeight?{quoteWeightGrams:matched.reduce((sum,o)=>sum+o.quoteWeightGrams,0)}:{})}];
    }).sort((a,b)=>a.cost-b.cost);
}
module.exports={planPackages,combineOptions};
