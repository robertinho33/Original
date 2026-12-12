export function renderProductQr(container, data) {
    if (!container) return;
    container.replaceChildren(); container.hidden = true;
    if (!data?.png?.startsWith('data:image/png;base64,') || !data.url) return;
    let url; try { url = new URL(data.url); } catch { return; }
    if (url.origin !== 'https://www.fiosperfeitos.com.br' || !url.pathname.startsWith('/produto/')) return;
    const title=document.createElement('h2'); title.textContent='Compartilhe seu primeiro produto';
    const text=document.createElement('p'); text.textContent=(data.name||'Produto da vitrine')+' — o QR Code leva ao produto com o cupom desta parceria.';
    const img=document.createElement('img');img.src=data.png;img.alt='QR Code do primeiro produto da vitrine';img.width=240;img.height=240;img.style.cssText='display:block;max-width:100%;height:auto;background:white;margin:16px 0';
    const download=document.createElement('a');download.href=data.png;download.download='fios-perfeitos-produto-qr.png';download.className='outline-button';download.textContent='Baixar QR Code';
    const open=document.createElement('a');open.href=url.href;open.className='quiet-link';open.textContent='Abrir produto';open.style.marginLeft='16px';
    container.append(title,text,img,download,open);container.hidden=false;
}
