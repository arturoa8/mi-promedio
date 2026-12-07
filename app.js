// Interfaz y guardado en este dispositivo.
const KEY='mi-promedio:v1';
const $=id=>document.getElementById(id), open=new Set(), updaters=[];
let data={cycles:[]}, settings={...DEFAULTS};

function el(tag,props={},...kids){const n=Object.assign(document.createElement(tag),props);n.append(...kids);return n}
function button(text,onclick,className=''){return el('button',{type:'button',textContent:text,onclick,className})}
function warn(text){$('aviso').textContent=text}
const allCourses=cycles=>cycles.flatMap(c=>c.m);
const total=cycles=>totals(allCourses(cycles),settings.rounding);

// ---- guardado ----
function load(){
  let raw=null;
  try{raw=localStorage.getItem(KEY)}catch(e){warn('Este navegador no permite guardar datos. Lo que escribas se perderá al cerrar.');return}
  if(raw===null){data={cycles:[]};settings={...DEFAULTS};return}
  try{
    const d=cleanData(JSON.parse(raw));
    data={cycles:d.cycles};settings=d.settings??{...DEFAULTS};
  }catch(e){
    try{localStorage.setItem(KEY+':danado',raw)}catch(_){}
    warn('No se pudieron leer tus datos guardados. Se apartó una copia y puedes cargar un respaldo.');
  }
}
function save(){
  try{
    localStorage.setItem(KEY,JSON.stringify({cycles:data.cycles,settings}));
    $('st').textContent='Guardado en este dispositivo';warn('');
    if(matchMedia('(display-mode: standalone)').matches)navigator.storage?.persist?.();
    return true;
  }catch(e){$('st').textContent='';warn('No se pudo guardar. Exporta un respaldo para no perder tus cambios.');return false}
}

// ---- cursos y ciclos ----
function refresh(){updaters.forEach(f=>f())}
function field(label,value,oninput,mode){
  const i=el('input',{value:value??'',maxLength:mode?20:200,autocomplete:'off'});
  if(mode)i.inputMode=mode;
  i.oninput=()=>{if(mode)digitsOnly(i);oninput(i.value);save();refresh()};
  return el('label',{},label,i);
}
function digitsOnly(i){const c=i.value.replace(/[^\d.,]/g,'');if(c!==i.value)i.value=c}
function remove(text,fn){
  const b=button(text);let armed=false;
  b.onclick=()=>{
    if(!armed){armed=true;b.textContent='¿Seguro? Toca otra vez';b.classList.add('bad');setTimeout(()=>{armed=false;b.textContent=text;b.classList.remove('bad')},3000);return}
    fn();save();render();
  };
  return b;
}
function fold(key,title,val){
  const d=el('details',{open:open.has(key)});
  d.ontoggle=()=>d.open?open.add(key):open.delete(key);
  const body=el('div',{className:'body'});
  d.append(el('summary',{},title,val),body);
  return [d,body];
}

function evaluations(body,m){
  const ev=parse(m.e).map((x,i)=>({...x,n:m.en?.[i]??''}));
  const set=()=>{m.e=pack(ev);if(ev.some(x=>x.n))m.en=ev.map(x=>x.n);else delete m.en};
  if(ev.length)body.append(el('div',{className:'row head'},el('span',{},'Evaluación'),el('span',{},'Peso %'),el('span',{},'Nota'),el('span')));
  ev.forEach((x,i)=>{
    const input=(key,aria,placeholder,mode)=>{
      const f=el('input',{value:x[key],placeholder,ariaLabel:aria+' de la evaluación '+(i+1),autocomplete:'off',maxLength:mode?20:100});
      if(mode)f.inputMode=mode;
      f.oninput=()=>{if(mode)digitsOnly(f);x[key]=f.value;set();save();refresh()};
      return f;
    };
    const del=button('×',()=>{ev.splice(i,1);set();save();render()});
    del.ariaLabel='Quitar evaluación '+(i+1);
    body.append(el('div',{className:'row'},input('n','Nombre','Ej. Parcial'),input('p','Peso','0','decimal'),input('g','Nota','–','decimal'),del));
  });
  if(ev.length)body.append(el('p',{className:'mut',textContent:'Deja la nota vacía si está pendiente.'}));
  return button('+ Evaluación',()=>{ev.push({p:'0',g:'',n:''});set();save();render()});
}

function courseView(cy,m,key){
  const name=el('span'),grade=el('b'),[d,body]=fold(key,name,grade),info=el('p'),over=el('p',{className:'bad'});
  body.append(el('div',{className:'two'},field('Curso',m.n,v=>m.n=v),field('Créditos',m.c,v=>m.c=num(v)??0,'decimal')));
  let target=settings.pass;
  const acts=el('div',{className:'acts'});
  if(m.e===undefined){
    body.append(el('div',{className:'two'},field('Nota final',m.g,v=>m.g=v,'decimal')),over);
  }else{
    const add=evaluations(body,m);
    const t=el('input',{value:target,inputMode:'decimal'});
    t.oninput=()=>{digitsOnly(t);target=num(t.value)??settings.pass;refresh()};
    body.append(info,over,el('div',{className:'two'},el('label',{},'Nota que quiero en el curso',t)));
    acts.append(add);
  }
  acts.append(remove('Borrar curso',()=>cy.m.splice(cy.m.indexOf(m),1)));
  body.append(acts);
  updaters.push(()=>{
    const r=course(m,settings.rounding);
    name.textContent=m.n||'Curso sin nombre';
    grade.textContent=r.g===null?'pendiente':m.e!==undefined&&/^dec/.test(settings.rounding)?r.g.toFixed(+settings.rounding.slice(3)):r.g;
    grade.className=r.g!==null&&r.g<settings.pass?'bad':'';
    const grades=m.e===undefined?[m.g??'']:parse(m.e).map(x=>x.g);
    const high=grades.some(g=>num(g)>settings.max);
    over.textContent=high?'Hay una nota mayor que la máxima ('+settings.max+'). Revísala.':'';
    over.hidden=!high;
    if(m.e===undefined)return;
    if(r.total!==100){info.textContent='Los pesos suman '+r.total+'%, deben sumar 100%.';info.className='bad';return}
    info.className='';
    if(!r.pend){info.textContent='Promedio sin redondear: '+r.sum.toFixed(2);return}
    const need=(target-ROUNDING[settings.rounding].offset-r.sum)*100/r.pend, n=Math.ceil(need*10-1e-9)/10;
    info.textContent=need<=0?'Ya aseguraste un '+target+'.':n>settings.max?'Ya no alcanza para un '+target+'.':'Necesitas '+n.toFixed(1)+' en promedio en el '+r.pend+'% pendiente.';
  });
  return d;
}

function cycleView(cy,i){
  const title=el('span'),val=el('b'),[d,body]=fold('c'+i,title,val),acc=el('div',{className:'mut gap'});
  body.append(el('div',{className:'two'},field('Nombre del ciclo',cy.n,v=>cy.n=v)),acc);
  if(!cy.m.length)body.append(el('p',{className:'mut',textContent:'Agrega los cursos de este ciclo con “+ Curso”.'}));
  cy.m.forEach((m,j)=>body.append(courseView(cy,m,'c'+i+'m'+j)));
  const add=button('+ Curso',()=>{cy.m.push({n:'',c:3,e:'25: 25: 25: 25:'});open.add('c'+i+'m'+(cy.m.length-1));save();render()});
  body.append(el('div',{className:'acts'},add,remove('Borrar ciclo',()=>{data.cycles.splice(i,1);open.clear()})));
  updaters.push(()=>{
    title.textContent=cy.n||'Ciclo sin nombre';
    val.textContent=avg(totals(cy.m,settings.rounding));
    acc.textContent=totals(cy.m,settings.rounding).c+' créditos con nota · PPA al cierre: '+avg(total(data.cycles.slice(0,i+1)));
  });
  return d;
}

function addCycle(){
  data.cycles.push({n:data.cycles.length?'Nuevo ciclo':'1er ciclo',m:[]});
  open.add('c'+(data.cycles.length-1));save();render();
}

function render(){
  updaters.length=0;
  const list=$('list');list.textContent='';
  data.cycles.forEach((cy,i)=>list.prepend(cycleView(cy,i)));
  const empty=!data.cycles.length;
  $('guia').hidden=!empty;$('meta').hidden=empty;$('addc').hidden=empty;
  updaters.push(()=>{
    const t=total(data.cycles);
    $('ppa').textContent=avg(t);$('sub').textContent=t.c+' créditos con nota';
    const goal=num($('mt').value),n=num($('mc').value),r=$('mr');
    if(goal===null||!n){r.textContent='Completa ambos campos.';return}
    const need=(goal*(t.c+n)-t.s)/n;
    r.textContent=need>settings.max?'No es posible con '+n+' créditos.':need<=0?'Ya está asegurado.':'Necesitas promediar '+need.toFixed(2)+' en esos '+n+' créditos.';
  });
  refresh();
}

// ---- ajustes ----
function showSettings(){
  $('s-pass').value=settings.pass;$('s-max').value=settings.max;$('s-round').value=settings.rounding;
  $('s-msg').textContent='';
}
function changeSettings(){
  try{
    settings=cleanSettings({pass:num($('s-pass').value),max:num($('s-max').value),rounding:$('s-round').value});
    $('s-msg').textContent='';save();render();
  }catch(e){
    // Se conserva lo anterior; los campos quedan como están para poder corregirlos.
    $('s-msg').textContent=e.message+' No se aplicó el cambio.';
  }
}

// ---- respaldo ----
function backupMessage(text,bad=false){const n=$('b-msg');n.textContent=text;n.className=bad?'bad':'mut'}

async function exportData(){
  const day=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  const name='mi-promedio-respaldo-'+day+'.json';
  const file=new File([JSON.stringify({cycles:data.cycles,settings},null,1)],name,{type:'application/json'});
  // En iPhone/iPad la hoja de compartir permite "Guardar en Archivos".
  const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(ios&&navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file]});backupMessage('Respaldo compartido.');return}
    catch(e){if(e.name==='AbortError')return}
  }
  const a=el('a',{href:URL.createObjectURL(file),download:name});
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  backupMessage('Respaldo descargado: '+name);
}

const plural=(n,word)=>n+' '+word+(n===1?'':'s');
const describe=cycles=>plural(cycles.length,'ciclo')+' y '+plural(allCourses(cycles).length,'curso');

async function importData(file){
  let next;
  try{
    if(file.size>2e6)throw new Error('El archivo es demasiado grande para ser un respaldo.');
    let parsed;
    try{parsed=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}catch(e){throw new Error('El archivo no es un JSON válido.')}
    next=cleanData(parsed);
  }catch(e){backupMessage('No se importó. '+e.message,true);alert('No se importó. '+e.message);return}
  const nextSettings=next.settings??settings;
  const t=totals(allCourses(next.cycles),nextSettings.rounding);
  const question='El archivo tiene '+describe(next.cycles)+' (PPA '+avg(t)+', '+t.c+' créditos).\n\n'+
    (data.cycles.length?'Reemplazará tus datos actuales ('+describe(data.cycles)+'). ¿Continuar?':'¿Cargarlo?');
  if(!confirm(question)){backupMessage('Importación cancelada. No cambió nada.');return}
  data={cycles:next.cycles};settings=nextSettings;open.clear();
  const saved=save();showSettings();render();
  backupMessage(saved?'Respaldo importado.':'Se cargó el respaldo, pero no se pudo guardar.',!saved);
}

// ---- inicio ----
for(const [value,r] of Object.entries(ROUNDING))$('s-round').append(el('option',{value,textContent:r.label}));
$('mt').oninput=$('mc').oninput=refresh;
$('addc').onclick=$('first').onclick=addCycle;
$('s-pass').onchange=$('s-max').onchange=$('s-round').onchange=changeSettings;
$('export').onclick=exportData;
$('import').onclick=$('first-import').onclick=()=>$('file').click();
$('file').onchange=()=>{const f=$('file').files[0];$('file').value='';if(f)importData(f)};
// Si la app está abierta en dos pestañas, evita que una pise a la otra.
addEventListener('storage',e=>{if(e.key===KEY){load();showSettings();render()}});

load();showSettings();render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
