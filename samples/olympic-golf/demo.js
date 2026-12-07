'use strict';
(() => {
 const $=id=>document.getElementById(id),dialog=$('detail');let previousFocus=null,visits=0;
 const posts=[
  {id:'sale',tab:'sales',category:'Sale Events',title:'Season Golf Apparel & Gear Sale — Up to 30% OFF',type:'sale',art:'👕',label:'30% OFF',body:['This is an illustrative sale post for the Encore presentation, not an active Olympic Golf promotion.','A real store post can show the approved offer, selected items, conditions and end date. Customers can open the details directly from the storefront.']},
  {id:'drivers',tab:'products',category:'Recommended Products',title:'Titleist GT & TaylorMade Qi — Driver Preview',type:'product',art:'🏌',label:'DRIVERS',body:['Product presentation example. Models, stock, specifications and prices must be confirmed by the store.','This layout can feature an approved product photo and description, with a call-to-store link for availability.']},
  {id:'welcome',tab:'notices',category:'Notices',title:'Welcome to Olympic Golf!',type:'notice',art:'⛳',label:'WELCOME',body:['Welcome to this Olympic Golf mobile-storefront concept.','Use the category tabs to explore sample updates, try the demonstration visit card, and scan the QR to return to the sample.']},
  {id:'coupon',tab:'coupons',category:'Coupons',title:'Your store coupon, ready to discover',type:'sale',art:'🎟',label:'COUPON',body:['Coupon layout preview only. No discount can be redeemed from this sample.','After approval, the store can publish its own coupon terms, eligibility and validity dates.']}
 ];
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 function open(title,lines){previousFocus=document.activeElement;$('detail-title').textContent=title;$('detail-body').replaceChildren(...lines.map(p=>el('p',p)));dialog.showModal();}
 function close(){dialog.close();if(previousFocus?.isConnected)previousFocus.focus();}
 function render(tab){$('feed').replaceChildren();for(const p of posts.filter(p=>tab==='latest'?p.tab!=='coupons':p.tab===tab)){const b=el('button',undefined,'post');b.type='button';const thumb=el('span',undefined,'thumb '+p.type);thumb.setAttribute('aria-hidden','true');thumb.append(el('small','OLYMPIC GOLF'),el('span',p.art,'art'),el('b',p.label));const copy=el('span');copy.append(el('span',p.category,'category'),el('h2',p.title),el('span','SAMPLE · TAP TO EXPLORE','tag'));b.append(thumb,copy);b.addEventListener('click',()=>open(p.title,p.body));$('feed').append(b);}}
 document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render(b.dataset.tab);}));
 $('close-dialog').addEventListener('click',close);$('done').addEventListener('click',close);
 dialog.addEventListener('cancel',()=>{if(previousFocus?.isConnected)previousFocus.focus();});
 $('visit-card').addEventListener('click',()=>{open('My Visit Card — Demo',['Try a sample visit stamp. This presentation does not register a customer, save a membership or send messages.']);const row=el('div',undefined,'demo-stamps');const draw=()=>{row.replaceChildren();for(let i=0;i<5;i++)row.append(el('span',i<visits?'✓':'⛳','stamp'+(i<visits?' active':'')));};draw();const b=el('button','Add a demo visit','demo-action');b.type='button';b.addEventListener('click',()=>{visits=Math.min(5,visits+1);draw();b.disabled=visits===5;if(visits===5)b.textContent='Demo card complete';});$('detail-body').append(row,b);});
 $('archive-item').addEventListener('click',()=>open('Golf essentials — Sample archive',['Past posts stay accessible without crowding the latest updates.','This sample does not represent a current offer.']));
 $('manager').addEventListener('click',()=>open('Store manager — Presentation only',['The live manager account is not connected to this sample.','A store owner can publish approved products, events, notices and coupons from the Encore manager after onboarding. No login information is requested here.']));
 render('latest');
})();
