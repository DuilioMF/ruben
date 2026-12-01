/* Rubén: proyección fiscal por empresa, primera etapa. */
(function(){
'use strict';
const root=document.getElementById('ruben-tax-panel');
if(!root)return;
const $=id=>document.getElementById(id);
const company=$('company-select'),date=$('dashboard-date');
const fmt=new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'});
const defs=[['iva','IVA','manual'],['iibb','Ingresos Brutos','sales'],['drei','DReI','sales'],['ganancias','Ganancias (reserva)','manual'],['cheque','Débitos y créditos','manual'],['otros','Otros impuestos','manual']];
let revision=0,context=null,sales=null,settings={};
const status=$('ruben-tax-status'),rows=$('ruben-tax-rows'),config=$('ruben-tax-config');
const amount=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
function key(){const u=window.RubenAuth?.state?.user?.id;return u&&context?'ruben.tax.v1:'+u+':'+context.company:null}
function read(){try{return JSON.parse(localStorage.getItem(key())||'{}')||{}}catch(_){return {}}}
function save(){try{if(!key())throw Error('Sin sesión');localStorage.setItem(key(),JSON.stringify(settings));return true}catch(_){status.textContent='No se pudo guardar la configuración local.';return false}}
function input(value,onChange){const i=make('input');i.type='number';i.min='0';i.step='0.01';i.value=value??'';i.style.maxWidth='130px';i.addEventListener('input',()=>onChange(i.value));return i}
function render(){
 rows.replaceChildren();let total=0,missing=0,active=0;
 for(const [id,label,method] of defs){const t=settings[id];if(!t?.on)continue;active++;
 const tr=make('tr');const rate=amount(t.rate);const period=t.periods?.[context.month]||{};const manual=amount(period.base),credit=amount(period.credit);
 let base=method==='sales'?sales:manual;let gross=base===null?null:method==='sales'?(rate===null?null:Math.max(0,base)*rate/100):Math.max(0,base);
 let due=gross===null?null:Math.max(0,gross-(credit??0));
 if(due===null)missing++;else total+=due;
 for(const value of [label,base===null?'Pendiente':fmt.format(base),gross===null?'—':fmt.format(gross),due===null?'—':fmt.format(due)])tr.append(make('td',value));
 rows.append(tr);
 }
 $('ruben-tax-total').textContent=!active?'Sin impuestos configurados':(missing?'Subtotal parcial: ':'Total estimado: ')+fmt.format(total);
 $('ruben-tax-sales').textContent=sales===null?'Ventas netas: sin datos verificados':'Ventas netas del mes (consulta): '+fmt.format(sales);
}
function renderConfig(){
 config.replaceChildren();
 for(const [id,label,method] of defs){
 const t=settings[id]??(settings[id]={on:false,rate:'',periods:{}});t.periods??={};const p=t.periods[context.month]??(t.periods[context.month]={base:'',credit:''});
 const row=make('div');row.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 0';
 const l=make('label');const ck=make('input');ck.type='checkbox';ck.checked=!!t.on;ck.addEventListener('change',()=>{t.on=ck.checked;save();render()});l.append(ck,document.createTextNode(' '+label));row.append(l);
 const add=(name,el)=>{const w=make('label',name+' ');w.append(el);row.append(w)};
 if(method==='sales')add('Alícuota %',input(t.rate,v=>{t.rate=v;save();render()}));
 else add('Importe determinado del mes',input(p.base,v=>{p.base=v;save();render()}));
 add('Créditos computables',input(p.credit,v=>{p.credit=v;save();render()}));
 config.append(row);
 }
}
$('ruben-tax-toggle').addEventListener('click',()=>{if(!context)return;config.hidden=!config.hidden;$('ruben-tax-toggle').setAttribute('aria-expanded',String(!config.hidden))});
window.RubenTax={clear(){revision++;context=null;sales=null;settings={};rows.replaceChildren();config.replaceChildren();config.hidden=true;$('ruben-tax-toggle').setAttribute('aria-expanded','false');$('ruben-tax-total').textContent='—';$('ruben-tax-sales').textContent='';status.textContent='Esperando datos de la empresa…'},async load(active,selectedDate){
 this.clear();const token=revision;const id=String(active?.id??'');if(!id||id!==company.value||!window.RubenAuth?.state?.authorized)return;
 context={company:id,month:selectedDate.slice(0,7)};settings=read();renderConfig();render();status.textContent='Consultando ventas facturadas del mes…';
 try{
 const data=await window.RubenAuth.invoke('sales_detail',{date:selectedDate,period:'month',estado:'Facturado'});
 if(token!==revision||company.value!==id||date.value!==selectedDate||!window.RubenAuth?.state?.authorized)return;
 if(String(data.active_company?.id??'')!==id||!Array.isArray(data.items))throw Error('Respuesta sin empresa o comprobantes verificables');
 const seen=new Set();let sum=0;
 for(const item of data.items){const n=amount(item.neto),invoice=String(item.account_invoice_id??'');const type=String(item.tipo??'').toLowerCase();
 if(!invoice||invoice==='0'||seen.has(invoice)||n===null||!type)throw Error('Comprobantes sin identificación, tipo o neto verificable');
 seen.add(invoice);const credit=/nota.*cr[eé]dito|refund|^nc\b/.test(type);
 if(!credit&&n<0)throw Error('Signo de comprobante requiere revisión');
 if(!credit&&!/factura|invoice|nota.*d[eé]bito|^fc\b|^nd\b/.test(type))throw Error('Tipo de comprobante requiere revisión');
 sum+=credit?-Math.abs(n):n;
 }
 sales=sum;status.textContent='Ventas consultadas: '+seen.size+' comprobantes. Base de ventas preliminar; validar exenciones y jurisdicción.';
 }catch(e){if(token!==revision)return;sales=null;status.textContent='Ventas no verificadas: '+(e.message||'error de consulta');}
 render();
}};
company.addEventListener('change',()=>window.RubenTax.clear(),true);
date.addEventListener('change',()=>window.RubenTax.clear(),true);
})();
