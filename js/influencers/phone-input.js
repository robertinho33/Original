(function(root){
 'use strict';
 function normalize(value){const digits=String(value??'').replace(/\D/g,'');return /^55\d{10,11}$/.test(digits)?digits.slice(2):digits;}
 function valid(value){return /^[+\d\s().-]+$/u.test(String(value??''))&&/^\d{10,11}$/.test(normalize(value));}
 function validate(input){const ok=valid(input.value);input.setCustomValidity(ok?'':'Informe o DDD e o número completo cadastrado, com 10 ou 11 dígitos. Não é necessário usar pontuação.');return ok;}
 const api={normalize,valid,validate};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else{
  root.FPPortalPhone=api;
  const input=document.getElementById('portalPhone');
  if(input){input.addEventListener('input',()=>input.setCustomValidity(''));input.addEventListener('blur',()=>{if(valid(input.value))input.value=normalize(input.value);});}
 }
})(globalThis);
