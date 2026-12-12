function loadImage(src) {
    return new Promise((resolve, reject) => {
        const image=new Image(); image.onload=()=>resolve(image); image.onerror=reject;
        image.src=src;
    });
}
function lines(ctx, value, width, maxLines) {
    const words=String(value||'').split(/\s+/);const result=[];let line='';
    for(const word of words){if(ctx.measureText((line?line+' ':'')+word).width>width&&line){result.push(line);line=word;}else line+=(line?' ':'')+word;}
    if(line)result.push(line);
    if(result.length>maxLines){result.length=maxLines;result[maxLines-1]+='…';}
    return result.map(line=>{while(ctx.measureText(line).width>width&&line.length>1)line=line.slice(0,-2)+'…';return line;});
}
async function identifiedImage(data) {
    const qr=await loadImage(data.png),canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1440;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,1080,1440);
    ctx.textAlign='center';ctx.fillStyle='#123d32';ctx.font='bold 38px Arial';ctx.fillText('FIOS PERFEITOS',540,76);
    let photo=null;
    try {const url=new URL(data.influencer?.image,location.origin);if(url.origin===location.origin)photo=await loadImage(url.href);} catch { /* Public name remains available when the profile photo cannot load. */ }
    ctx.save();ctx.beginPath();ctx.arc(540,190,74,0,Math.PI*2);ctx.clip();ctx.fillStyle='#e4eee8';ctx.fillRect(466,116,148,148);
    if(photo){const size=Math.min(photo.naturalWidth,photo.naturalHeight);ctx.drawImage(photo,(photo.naturalWidth-size)/2,(photo.naturalHeight-size)/2,size,size,466,116,148,148);}else{ctx.fillStyle='#123d32';ctx.font='bold 46px Arial';ctx.fillText((data.influencer?.name||'FP').split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase(),540,207);}ctx.restore();
    ctx.fillStyle='#123d32';ctx.font='bold 42px Arial';lines(ctx,data.influencer?.name||'Indicação da loja',940,2).forEach((line,i)=>ctx.fillText(line,540,325+i*50));
    ctx.font='28px Arial';ctx.fillText('Minha indicação para cuidar dos seus fios',540,425);
    ctx.font='bold 34px Arial';lines(ctx,data.name,930,2).forEach((line,i)=>ctx.fillText(line,540,490+i*43));
    ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,200,575,680,680);
    ctx.fillStyle='#123d32';ctx.font='bold 34px Arial';lines(ctx,'Cupom: '+data.coupon,940,2).forEach((line,i)=>ctx.fillText(line,540,1300+i*39));
    ctx.font='23px Arial';ctx.fillText('Escaneie para ver o produto e usar meu cupom.',540,1395);
    return canvas.toDataURL('image/png');
}
export function renderProductQr(container, data) {
    if (!container) return;
    container.replaceChildren(); container.hidden = true;
    if (!data?.png?.startsWith('data:image/png;base64,') || !data.url) return;
    let url; try { url = new URL(data.url); } catch { return; }
    if (url.origin !== 'https://www.fiosperfeitos.com.br' || !url.pathname.startsWith('/produto/')) return;
    const title=document.createElement('h2'); title.textContent='Compartilhe sua indicação';
    const text=document.createElement('p'); text.textContent=(data.influencer?.name||'')+' · '+(data.name||'Produto da vitrine')+' · Cupom '+(data.coupon||url.searchParams.get('cupom')||'');
    const img=document.createElement('img');img.src=data.png;img.alt='QR Code identificado da indicação de '+(data.influencer?.name||'parceiro');img.width=300;img.style.cssText='display:block;max-width:100%;height:auto;background:white;margin:16px 0';
    const download=document.createElement('a');download.href=data.png;download.download='fios-perfeitos-'+(data.influencer?.name||'parceiro').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').toLowerCase()+'-qr.png';download.className='outline-button';download.textContent='Baixar QR Code identificado';
    const open=document.createElement('a');open.href=url.href;open.className='quiet-link';open.textContent='Abrir produto';open.style.marginLeft='16px';
    container.append(title,text,img,download,open);container.hidden=false;
    identifiedImage(data).then(png=>{if(img.parentNode===container){img.src=png;download.href=png;}}).catch(()=>{text.textContent+=' · Não foi possível montar a imagem identificada. Recarregue para tentar novamente.';});
}
