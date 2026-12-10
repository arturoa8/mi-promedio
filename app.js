// Interfaz y guardado en este dispositivo.
const KEY='mi-promedio:v1';
const $=id=>document.getElementById(id), open=new Set(), updaters=[];
let data={cycles:[]}, settings={...DEFAULTS};
// Qué promedia la cabecera y qué ciclo está abierto. Nada de esto se guarda.
let view='all', current=null, anim=null;
// Ciclo que se está cerrando y si ya se pidió volver.
let closing=null, leaving=false;
// Qué notas cuenta el promedio grande ('proj', 'real' o 'closed'); se recuerda.
let count=null;
try{count=localStorage.getItem(KEY+':contar')}catch(e){}
const picked=new Set(), HUES=[250,185,150,95,70,35,10,345,310,275];
const calm=matchMedia('(prefers-reduced-motion: reduce)');
const hue=i=>HUES[i%HUES.length];

function el(tag,props={},...kids){const n=Object.assign(document.createElement(tag),props);n.append(...kids);return n}
function button(text,onclick,className=''){return el('button',{type:'button',textContent:text,onclick,className})}
function warn(text){$('aviso').textContent=text}
// Íconos de línea fina (trazos fijos).
const ICONS={plus:'M8 3v10M3 8h10',arrow:'M4.5 11.5l7-7M5.5 4.5h6v6',back:'M13 8H3M7 4L3 8l4 4'};
function icon(name,className='chip'){
  return el('span',{className,innerHTML:'<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="'+ICONS[name]+'"/></svg>'});
}
// Promedio grande: los decimales van atenuados.
function setNumber(node,text){
  const [whole,dec]=text.split('.');
  node.replaceChildren(whole,dec?el('span',{className:'dec',textContent:'.'+dec}):'');
}
// Entrada escalonada: se quita al terminar para que no se repita al redibujar.
const staggers=new WeakMap();
function stagger(target,name,items){
  [...items].forEach((n,i)=>n.style.setProperty('--n',Math.min(i,8)));
  // El plazo anterior se anula: si no, cortaba la entrada al volver a abrir enseguida.
  clearTimeout(staggers.get(target));
  target.classList.add(name);staggers.set(target,setTimeout(()=>target.classList.remove(name),950));
}
const EASE='cubic-bezier(.23,1,.32,1)';
// Entrada de lo recién agregado: solo ese elemento, no lo que se redibuja.
function appear(node){
  if(!calm.matches)node?.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:260,easing:EASE});
}
// Salida de lo que se va a borrar; con "reducir movimiento" solo se desvanece.
const fadeOut=node=>node.animate([{opacity:1},calm.matches?{opacity:0}:{opacity:0,transform:'scale(.97)'}],{duration:180,easing:EASE,fill:'forwards'}).finished;
// La entrada de la portada: al abrir la app y al cargar una carrera entera.
const introduce=()=>stagger(document.body,'intro',[document.querySelector('.hero'),...$('grid').children]);
const allCourses=cycles=>cycles.flatMap(c=>c.m);
const total=cycles=>totals(allCourses(cycles),settings);
const plural=(n,word)=>n+' '+word+(n===1?'':'s');
const approved=n=>plural(n,'crédito')+(n===1?' aprobado':' aprobados');
let toastTimer=null;
function toast(text){
  const t=$('st');if(text)t.textContent=text;
  t.classList.toggle('show',!!text);clearTimeout(toastTimer);
  if(text)toastTimer=setTimeout(()=>t.classList.remove('show'),1600);
}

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
    toast('Guardado');warn('');
    if(matchMedia('(display-mode: standalone)').matches)navigator.storage?.persist?.();
    return true;
  }catch(e){toast('');warn('No se pudo guardar. Exporta un respaldo para no perder tus cambios.');return false}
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
// Pide un segundo toque; "ask" es lo que dice mientras lo espera.
function remove(text,fn,node,ask='¿Seguro? Toca otra vez'){
  const b=button(text,null,'quiet end');let armed=false,gone=false;
  b.onclick=async()=>{
    if(!armed){
      const label=b.ariaLabel;
      armed=true;b.textContent=ask;b.classList.add('armed');if(label)b.ariaLabel=ask+' '+label;
      setTimeout(()=>{armed=false;b.textContent=text;b.classList.remove('armed');if(label)b.ariaLabel=label},3000);
      return;
    }
    if(gone)return;
    gone=true;
    if(node)await fadeOut(node);
    fn();save();render();
  };
  return b;
}
function fold(key,className){
  const d=el('details',{open:open.has(key),className});
  d.ontoggle=()=>d.open?open.add(key):open.delete(key);
  const name=el('b'),detail=el('small'),val=el('span',{className:'val'}),body=el('div',{className:'body'});
  d.append(el('summary',{},el('span',{className:'label'},name,detail),val),body);
  return {d,body,name,detail,val};
}

// Nota que se quiere en cada curso; mientras no se cambie, la aprobatoria.
const wanted=new WeakMap(), goalOf=m=>wanted.get(m)??settings.pass;
const needText=n=>n>settings.max?'>'+settings.max:n===0?'✓':String(n);

function evaluations(body,m){
  const ev=parse(m.e).map((x,i)=>({...x,n:m.en?.[i]??'',h:m.x?.[i]??''}));
  const set=()=>{
    m.e=pack(ev);
    if(ev.some(x=>x.n))m.en=ev.map(x=>x.n);else delete m.en;
    if(ev.some(x=>x.h))m.x=ev.map(x=>x.h);else delete m.x;
  };
  if(ev.length)body.append(el('div',{className:'row head'},el('span',{},'Evaluación'),el('span',{},'Peso %'),el('span',{},'Nota'),el('span'),el('span')));
  ev.forEach((x,i)=>{
    const input=(key,aria,placeholder,mode)=>{
      const f=el('input',{value:x[key],placeholder,ariaLabel:aria+' de la evaluación '+(i+1),autocomplete:'off',maxLength:mode?20:100});
      if(mode)f.inputMode=mode;
      f.oninput=()=>{if(mode)digitsOnly(f);x[key]=f.value;set();save();refresh()};
      return f;
    };
    const row=el('div',{className:'row'});
    const del=remove('×',()=>{ev.splice(i,1);set()},row,'¿Borrar?');
    del.ariaLabel='Quitar evaluación '+(i+1);
    // Con "≈" puesto, la casilla guarda la nota esperada en vez de la real.
    let hoping=x.g===''&&x.h!=='';
    const grade=el('input',{value:hoping?x.h:x.g,inputMode:'decimal',autocomplete:'off',maxLength:20});
    grade.oninput=()=>{digitsOnly(grade);x[hoping?'h':'g']=grade.value;set();save();refresh()};
    const mark=button('≈',()=>{
      hoping=!hoping;x.h='';grade.value=x.g;set();save();refresh();grade.focus();
    },'quiet mark');
    mark.ariaLabel='Nota esperada de la evaluación '+(i+1);
    row.append(input('n','Nombre','Ej. Parcial'),input('p','Peso','0','decimal'),grade,mark,del);
    body.append(row);
    updaters.push(()=>{
      const real=!hoping&&x.g!=='';
      const need=!hoping&&!real&&num(x.p)>0?needed(m,settings,goalOf(m)):null;
      mark.style.visibility=real?'hidden':'';
      mark.ariaPressed=hoping;
      grade.ariaLabel=(hoping?'Nota esperada':'Nota')+' de la evaluación '+(i+1);
      grade.classList.toggle('hope',hoping);
      grade.classList.toggle('need',!!need);
      grade.classList.toggle('out',!!need&&need.n>settings.max);
      grade.placeholder=hoping?'?':need?needText(need.n):'–';
    });
  });
  if(ev.length)body.append(el('p',{className:'mut',textContent:'Deja vacía la nota que no ha salido: en naranja verás lo que necesitas. Toca ≈ para poner la que esperas.'}));
  const cards=()=>[...$('screen').querySelectorAll('.course')];
  return button('+ Evaluación',()=>{
    const j=cards().indexOf(body.parentElement);
    ev.push({p:'0',g:'',n:'',h:''});set();save();render();
    appear([...cards()[j].querySelectorAll('.row:not(.head)')].at(-1));
  });
}

// ---- notas dentro de las barras ----
// Resorte sin rebote: si el destino cambia a medio camino, sigue desde donde va.
const moving=new Set();let frame=0,last=0;
// Lo que cada barra está mostrando, para no repetir la animación al redibujar.
let shown=new WeakMap();
function spring(s,target,delay=0){
  s.target=target;s.wait=delay/1000;
  if(calm.matches||(s.x===target&&!s.v)){s.x=target;s.v=0;moving.delete(s);s.draw();return}
  s.draw();moving.add(s);
  if(!frame){last=performance.now();frame=requestAnimationFrame(tick)}
}
function tick(now){
  const dt=Math.max(0,(now-last)/1000),w=2*Math.PI/.45;last=Math.max(last,now);
  for(const s of moving){
    let step=dt;
    if(s.wait>0){s.wait-=dt;if(s.wait>0)continue;step=-s.wait}
    const d=s.x-s.target,c=s.v+w*d,e=Math.exp(-w*step);
    s.x=s.target+(d+c*step)*e;s.v=(s.v-w*c*step)*e;
    if(Math.abs(s.x-s.target)<.03&&Math.abs(s.v)<.2){s.x=s.target;s.v=0;moving.delete(s)}
    s.draw();
  }
  frame=moving.size?requestAnimationFrame(tick):0;
}
// El ancho de cada barra es su peso; el relleno y el número, la nota.
function gradeStrip(m){
  const node=el('span',{className:'strip'});node.setAttribute('role','img');
  const before=shown.get(m)??[];
  const items=parse(m.e).map((_,i)=>{
    // El número va dos veces: oscuro sobre el fondo y blanco recortado con el relleno.
    const under=el('b'),over=el('b'),fill=el('span',{className:'fill'},over);
    const weight=el('small'),name=el('small',{className:'pname'});
    const part=el('span',{className:'part'},el('span',{className:'track'},under,fill),weight,name);
    node.append(part);
    const s={x:before[i]?.x??0,v:0,target:0,empty:true,text:'–',digits:0,fresh:!before[i]};
    s.draw=()=>{
      fill.style.clipPath='inset('+(100-Math.max(0,Math.min(100,s.x/settings.max*100)))+'% 0 0 0)';
      under.textContent=over.textContent=s.empty?'–':s.x===s.target?s.text:s.x.toFixed(s.digits);
    };
    return {s,part,fill,weight,name};
  });
  shown.set(m,items.map(t=>t.s));
  function update(){
    const parts=parse(m.e),spoken=[];
    const whole=roundsParts(m,settings),need=needed(m,settings,goalOf(m));
    node.hidden=!parts.some(x=>num(x.p)>0);
    parts.forEach((x,i)=>{
      const t=items[i];if(!t)return;
      const p=num(x.p)||0,real=partGrade(x.g,whole),label=m.en?.[i]??'';
      // Cada barra es una nota real, la que se espera o la que se necesita.
      const hope=real===null?hopeOf(m,i,whole):null;
      const ask=real===null&&hope===null&&p&&need?need.n:null;
      const g=real??hope??(ask===null?null:Math.min(ask,settings.max));
      t.part.hidden=!p;t.part.style.flex=p+' '+p+' 30px';
      t.part.classList.toggle('pending',g===null);
      t.part.classList.toggle('hope',hope!==null);
      t.part.classList.toggle('need',ask!==null);
      t.part.classList.toggle('out',ask!==null&&ask>settings.max);
      t.weight.textContent=p+'%';t.name.textContent=label;
      t.fill.classList.toggle('low',real!==null&&real<settings.pass);
      t.s.empty=g===null;t.s.text=ask!==null?needText(ask):String(g??'–');t.s.digits=(String(g??'').split('.')[1]??'').length;
      spring(t.s,g??0,t.s.fresh?170+i*55:0);t.s.fresh=false;
      const said=ask!==null?(ask>settings.max?'ya no alcanza':'necesitas '+ask):hope!==null?'esperas '+hope:real??'pendiente';
      if(p)spoken.push((label||'Evaluación '+(i+1))+', '+p+'%: '+said);
    });
    node.setAttribute('aria-label',spoken.join('; '));
  }
  return {node,update};
}

function courseView(cy,m,key){
  const {d,body,name,detail,val}=fold(key,'course'),info=el('p'),over=el('p',{className:'bad'}),goal=el('label',{className:'goal'});
  const strip=m.e===undefined?null:gradeStrip(m);
  if(strip)d.firstChild.append(strip.node);
  body.append(el('div',{className:'two name'},field('Curso',m.n,v=>m.n=v),field('Créditos',m.c,v=>m.c=num(v)??0,'decimal')));
  const acts=el('div',{className:'acts'});
  if(m.e===undefined){
    body.append(el('div',{className:'two'},field('Nota final',m.g,v=>m.g=v,'decimal')),over);
  }else{
    const add=evaluations(body,m);
    const exact=el('input',{type:'checkbox',checked:!!m.exact});
    exact.onchange=()=>{if(exact.checked)m.exact=true;else delete m.exact;save();refresh()};
    const exactRow=el('label',{className:'check'},exact,'En este curso no se redondean los exámenes');
    body.append(exactRow);
    updaters.push(()=>{exactRow.hidden=!settings.parts});
    const t=el('input',{value:goalOf(m),inputMode:'decimal'});
    t.oninput=()=>{digitsOnly(t);const v=num(t.value);v===null?wanted.delete(m):wanted.set(m,v);refresh()};
    goal.append('Nota que quiero en el curso',t);
    body.append(goal,info,over);
    acts.append(add);
  }
  acts.append(remove('Borrar curso',()=>cy.m.splice(cy.m.indexOf(m),1),d));
  body.append(acts);
  updaters.push(()=>{
    const r=course(m,settings);
    name.textContent=m.n||'Curso sin nombre';
    detail.textContent=plural(num(m.c)||0,'crédito')+(r.pend&&r.total===100?' · falta el '+r.pend+'%':'');
    const fmt=g=>m.e!==undefined&&/^dec/.test(settings.rounding)?g.toFixed(+settings.rounding.slice(3)):g;
    // Sin nota final pero con todo lo pendiente "esperado": se muestra proyectada.
    const guess=r.g===null?hoped(m,settings):null;
    val.textContent=r.g!==null?fmt(r.g):guess!==null?'≈ '+fmt(guess):'pendiente';
    val.className='val'+(r.g!==null?(r.g<settings.pass?' bad':''):guess!==null?' hope':' pend');
    const grades=m.e===undefined?[m.g??'']:[...parse(m.e).map(x=>x.g),...m.x??[]];
    const high=grades.some(g=>num(g)>settings.max);
    over.textContent=high?'Hay una nota mayor que la máxima ('+settings.max+'). Revísala.':'';
    over.hidden=!high;
    if(m.e===undefined)return;
    strip.update();
    goal.hidden=!(r.total===100&&r.pend);
    if(r.total!==100){info.textContent='Los pesos suman '+r.total+'%, deben sumar 100%.';info.className='result bad';return}
    info.className='result';
    if(!r.pend){info.textContent='Promedio antes de redondear: '+r.sum.toFixed(2);return}
    const target=goalOf(m),need=needed(m,settings,target);
    if(!need){info.textContent='Con lo que esperas terminarías con '+fmt(guess)+'.';return}
    const hoping=parse(m.e).some((x,i)=>num(x.g)===null&&num(m.x?.[i]??'')!==null);
    const text=need.n===0?'ya aseguraste un '+target+'.':need.n>settings.max?'ya no alcanza para un '+target+'.':
      'necesitas '+need.n+(need.count===1?' en la evaluación que falta':' en cada una de las '+need.count+' que faltan')+' para un '+target+'.';
    info.textContent=hoping?'Si sacas lo que esperas, '+text:text[0].toUpperCase()+text.slice(1);
  });
  return d;
}

// ---- inicio: una portada por ciclo ----
function chosen(base=data.cycles){
  if(view==='last')return lastCycles(base,3,settings,$('summers').checked);
  if(view==='pick')return data.cycles.filter(c=>picked.has(c));
  return base;
}
// Opciones que dan un número distinto ahora mismo, la que está puesta y sus ciclos.
function counting(){
  const closed=closedCycles(data.cycles,settings),now=allCourses(chosen());
  const done=total(closed).c;
  const has={
    proj:totals(now,settings,hoped).c>totals(now,settings).c,
    real:true,
    // Al elegir ciclos a mano ya se decide cuáles entran.
    closed:view!=='pick'&&done>0&&total(data.cycles).c>done
  };
  const mode=has[count]?count:count==='closed'||!has.proj?'real':'proj';
  return {mode,has,closed,list:mode==='closed'?chosen(closed):chosen()};
}
const pendingIn=cy=>cy.m.filter(m=>course(m,settings).g===null).length;

function cover(cy,i){
  const name=el('b'),value=el('strong'),detail=el('small');
  const b=el('button',{type:'button',className:'cover'},el('span',{className:'core'},name,value,detail,icon('arrow','go')));
  b.dataset.i=i;b.style.setProperty('--h',hue(i));
  b.onclick=()=>{
    if(view!=='pick'){openCycle(i);return}
    picked.has(cy)?picked.delete(cy):picked.add(cy);refresh();
  };
  updaters.push(()=>{
    const t=totals(cy.m,settings),p=totals(cy.m,settings,hoped),guess=p.c>t.c;
    const pending=pendingIn(cy),included=counting().list.includes(cy);
    name.textContent=cy.n||'Ciclo sin nombre';
    setNumber(value,avg(guess?p:t,2));
    if(guess)value.prepend(el('span',{className:'approx',textContent:'≈'}));
    detail.textContent=(guess?'Proyectado · ':'')+plural(cy.m.length,'curso')+' · '+plural(guess?p.ok:t.ok,'crédito')+(pending?' · '+plural(pending,'pendiente'):'');
    b.classList.toggle('now',i===data.cycles.length-1);
    b.classList.toggle('summer',isSummer(cy));
    b.classList.toggle('off',view!=='all'&&!included);
    if(view==='pick')b.setAttribute('aria-pressed',included);else b.removeAttribute('aria-pressed');
  });
  return b;
}

function header(){
  const graded=data.cycles.filter(c=>totals(c.m,settings).c);
  $('views').hidden=graded.length<2&&view==='all';
  const {mode,has,closed,list}=counting();
  const t=totals(allCourses(list),settings,mode==='proj'?hoped:undefined);
  $('what').textContent=view==='all'?'Promedio ponderado de la carrera':view==='pick'?'Promedio de los ciclos elegidos':list.map(c=>c.n||'Ciclo sin nombre').join(' · ')||'Aún no hay ciclos que contar';
  setNumber($('ppa'),avg(t));$('ppa').classList.toggle('empty',!t.c);
  $('ppa').classList.toggle('guess',mode==='proj');
  $('count').hidden=!has.proj&&!has.closed;
  for(const b of $('count').children){
    b.hidden=!has[b.dataset.count];
    b.setAttribute('aria-pressed',b.dataset.count===mode);
    if(b.dataset.count==='closed')b.textContent='Hasta '+(closed.at(-1)?.n||'el anterior');
  }
  document.querySelector('.seg').style.setProperty('--at',['all','last','pick'].indexOf(view));
  const left=data.cycles.slice(closed.length).map(c=>c.n||'Ciclo sin nombre').join(', ');
  $('sub').textContent=approved(t.ok)+(mode==='proj'?' contando lo que esperas':mode==='closed'?' · sin contar '+left:'');
  $('sumwrap').hidden=view!=='last'||!data.cycles.some(isSummer);
  $('hint').hidden=view!=='pick';
  for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===view);
}

// Meta: cuánto promediar en los créditos que faltan, sobre toda la carrera.
function goalResult(){
  const t=total(data.cycles),goal=num($('mt').value),n=num($('mc').value),r=$('mr');
  if(goal===null||!n){r.textContent='Completa ambos campos.';return}
  const need=(goal*(t.c+n)-t.s)/n;
  r.textContent=need>settings.max?'No es posible con '+n+' créditos.':need<=0?'Ya está asegurado.':'Necesitas promediar '+need.toFixed(2)+' en esos '+n+' créditos.';
}

// ---- pantalla de un ciclo ----
function cycleScreen(){
  const screen=$('screen'),i=current,cy=data.cycles[i],keep=screen.scrollTop;
  screen.textContent='';screen.style.setProperty('--h',hue(i));
  const title=el('h2'),value=el('p',{className:'big'}),meta=el('p',{className:'meta'});
  const tag=el('p',{className:'proj',textContent:'≈ Proyectado'}),real=el('p',{className:'meta'});
  const back=button('',leave,'back');
  back.append(icon('back'),'Mi carrera');
  const nav=el('nav',{className:'island-nav'},back);
  const top=el('header',{className:'top'},el('div',{className:'panel'},title,tag,value,meta,real));
  const inner=el('div',{className:'inner'});
  if(!cy.m.length)inner.append(el('p',{className:'mut',textContent:'Agrega los cursos de este ciclo con “Agregar curso”.'}));
  cy.m.forEach((m,j)=>inner.append(courseView(cy,m,'c'+i+'m'+j)));
  const add=button('',()=>{
    cy.m.push({n:'',c:3,e:'25: 25: 25: 25:'});open.add('c'+i+'m'+(cy.m.length-1));save();render();
    appear([...screen.querySelectorAll('.course')].at(-1));
  },'primary island wide');
  add.append(el('span',{},'Agregar curso'),icon('plus'));
  inner.append(add);
  const edit=fold('e'+i,'edit');
  edit.name.textContent='Editar ciclo';
  edit.body.append(
    field('Nombre del ciclo',cy.n,v=>cy.n=v),
    el('div',{className:'acts'},remove('Borrar ciclo',()=>{data.cycles.splice(i,1);picked.delete(cy);open.clear();current=null;leave()})));
  inner.append(el('div',{className:'sheet'},edit.d));
  screen.append(nav,top,inner);
  updaters.push(()=>{
    const t=totals(cy.m,settings),p=totals(cy.m,settings,hoped),guess=p.c>t.c,pending=pendingIn(cy);
    const until=allCourses(data.cycles.slice(0,i+1)),acc=avg(totals(until,settings));
    title.textContent=cy.n||'Ciclo sin nombre';
    setNumber(value,avg(guess?p:t));value.classList.toggle('empty',!t.c&&!guess);
    tag.hidden=real.hidden=!guess;
    meta.textContent=approved(guess?p.ok:t.ok)+(pending?' · '+plural(pending,'pendiente'):'')+' · Acumulado al cierre: '+(guess?avg(totals(until,settings,hoped)):acc);
    real.textContent=t.c?'Solo con notas reales: '+avg(t)+' · acumulado '+acc:'Todavía no hay notas reales en este ciclo.';
  });
  screen.scrollTop=keep;
}

// La pantalla crece desde la portada que se tocó y vuelve a ella al salir.
function clipTo(tile){
  const a=tile.firstChild.getBoundingClientRect(),s=$('screen').getBoundingClientRect();
  return 'inset('+(a.top-s.top)+'px '+(s.right-a.right)+'px '+(s.bottom-a.bottom)+'px '+(a.left-s.left)+'px round 25px)';
}
const FULL='inset(0px 0px 0px 0px round 0px)';
const tileOf=i=>$('grid').querySelector('[data-i="'+i+'"]');
// Dónde estaba la portada. En iPhone el teclado puede desplazarla por debajo del ciclo abierto.
let homeY=0;
// Recorte que hay ahora en pantalla si la transición va a medias.
function clipNow(){
  const c=getComputedStyle($('screen')).clipPath;
  return c.startsWith('inset')?c:null;
}

function showCycle(i,animate){
  const screen=$('screen');
  // Si se vuelve a entrar al ciclo que se estaba cerrando, sigue desde donde iba.
  const from=closing===i?clipNow():null;
  anim?.cancel();closing=null;screen.style.pointerEvents='';
  if(current===null)homeY=scrollY;
  current=i;screen.hidden=false;shown=new WeakMap();
  $('home').inert=true;document.documentElement.classList.add('locked');
  render();screen.scrollTop=0;
  // La portada se busca después de redibujar: la que se tocó ya no está en la página.
  const tile=animate?tileOf(i):null;
  if(tile){
    if(!calm.matches)stagger(screen,'enter',screen.querySelector('.inner').children);
    anim=screen.animate(calm.matches?[{opacity:0},{opacity:1}]:[{clipPath:from??clipTo(tile)},{clipPath:FULL}],{duration:calm.matches?180:320,easing:'cubic-bezier(.32,.72,0,1)'});
  }
  screen.querySelector('.back').focus({preventScroll:true});
}
function openCycle(i){leaving=false;history.pushState({cycle:i},'');showCycle(i,true)}

function hideCycle(instant){
  const screen=$('screen'),i=current;
  if(screen.hidden||closing!==null)return;
  const from=clipNow()??FULL;
  anim?.cancel();current=null;
  $('home').inert=false;document.documentElement.classList.remove('locked');
  // Se cierra el teclado y se vuelve a donde estaba, antes de medir la portada.
  document.activeElement?.blur?.();scrollTo(0,homeY);
  const tile=i===null||instant?null:tileOf(i);
  const done=()=>{closing=null;screen.style.pointerEvents='';screen.hidden=true;screen.textContent=''};
  if(instant||(i!==null&&!tile)){done();render();return}
  // Mientras se cierra, los toques llegan a las portadas de abajo.
  closing=i??-1;screen.style.pointerEvents='none';
  // Un ciclo borrado ya no tiene portada a la que volver: se desvanece.
  const frames=tile&&!calm.matches?[{clipPath:from},{clipPath:clipTo(tile)}]:[{opacity:1},{opacity:0}];
  const a=anim=screen.animate(frames,{duration:!tile?180:calm.matches?150:240,easing:tile?'cubic-bezier(.32,.72,0,1)':EASE,fill:'forwards'});
  a.onfinish=()=>{if(anim!==a)return;done();a.cancel()};
  tile?.focus({preventScroll:true});
}
// Se vuelve una sola vez: un segundo toque antes de "popstate" retrocedía de más y salía de la app.
function leave(){
  if(leaving||history.state?.cycle===undefined)return;
  leaving=true;history.back();
}
// El botón "atrás" del celular cierra el ciclo en vez de salir de la app.
function syncScreen(instant){
  leaving=false;
  const i=history.state?.cycle;
  if(data.cycles[i])showCycle(i);else hideCycle(instant);
}

function addCycle(){
  data.cycles.push({n:data.cycles.length?'Nuevo ciclo':'1er ciclo',m:[]});
  const i=data.cycles.length-1;
  open.add('e'+i);save();render();openCycle(i);
}

function render(){
  updaters.length=0;
  const grid=$('grid');grid.textContent='';
  for(let i=data.cycles.length-1;i>=0;i--)grid.append(cover(data.cycles[i],i));
  const empty=!data.cycles.length;
  if(empty)view='all';
  $('guia').hidden=!empty;$('meta').hidden=empty;$('addc').hidden=empty;
  updaters.push(header,goalResult);
  if(data.cycles[current])cycleScreen();
  refresh();
}

// ---- ajustes ----
function showSettings(){
  $('s-pass').value=settings.pass;$('s-max').value=settings.max;$('s-round').value=settings.rounding;
  $('s-parts').checked=settings.parts;
  $('s-msg').textContent='';
}
function changeSettings(){
  try{
    settings=cleanSettings({pass:num($('s-pass').value),max:num($('s-max').value),rounding:$('s-round').value,parts:$('s-parts').checked});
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

function replaceData(cycles,nextSettings){
  data={cycles};settings=nextSettings;open.clear();picked.clear();view='all';
  const saved=save();showSettings();render();
  scrollTo(0,0);introduce();
  return saved;
}

const describe=cycles=>plural(cycles.length,'ciclo')+' y '+plural(allCourses(cycles).length,'curso');

async function importData(file){
  let next;
  try{
    if(file.size>2e6)throw new Error('El archivo es demasiado grande para ser un respaldo.');
    let parsed;
    try{parsed=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}catch(e){throw new Error('El archivo no es un JSON válido.')}
    next=cleanData(parsed);
  }catch(e){backupMessage('No se importó. '+e.message,true);warn('No se importó. '+e.message);return}
  warn('');
  const nextSettings=next.settings??settings;
  const t=totals(allCourses(next.cycles),nextSettings);
  const question='El archivo tiene '+describe(next.cycles)+' (PPA '+avg(t)+', '+approved(t.ok)+').\n\n'+
    (data.cycles.length?'Reemplazará tus datos actuales ('+describe(data.cycles)+'). ¿Continuar?':'¿Cargarlo?');
  if(!confirm(question)){backupMessage('Importación cancelada. No cambió nada.');return}
  const saved=replaceData(next.cycles,nextSettings);
  backupMessage(saved?'Respaldo importado.':'Se cargó el respaldo, pero no se pudo guardar.',!saved);
}

// ---- récord pegado ----
let pasted=null;
function checkRecord(){
  const text=$('r-text').value,r=readRecord(text),msg=$('r-msg');
  pasted=r.cycles.length?r:null;
  $('r-load').disabled=!pasted;
  if(!pasted){msg.textContent=text.trim()?'No reconozco cursos en ese texto. Copia las filas completas del récord, desde el ciclo hasta la nota.':'';return}
  const all=allCourses(r.cycles),t=totals(all,settings),pending=all.filter(m=>m.e!==undefined).length;
  msg.textContent=[
    'Encontré '+describe(r.cycles)+': PPA '+avg(t)+', '+approved(t.ok)+'.',
    pending?'Los cursos sin nota ('+pending+') entran con 4 evaluaciones de 25%. Cámbialas por las reales.':'',
    r.cycles[0].n==='Sin ciclo'?'Hay cursos sin ciclo: copia desde la primera fila.':'',
    r.skipped.length?'No se cargan por no tener nota numérica: '+r.skipped.join(', ')+'.':''
  ].filter(Boolean).join('\n');
}
function openRecord(){$('r-text').value='';checkRecord();$('record').showModal()}
function loadRecord(){
  if(!pasted)return;
  if(data.cycles.length&&!confirm('Se reemplazarán tus datos actuales ('+describe(data.cycles)+'), incluidas las subnotas. Si quieres conservarlos, cancela y exporta antes un respaldo. ¿Continuar?'))return;
  let clean;
  try{clean=cleanData({cycles:pasted.cycles})}catch(e){$('r-msg').textContent=e.message;return}
  $('record').close();
  replaceData(clean.cycles,settings);
}

// ---- inicio ----
for(const [value,r] of Object.entries(ROUNDING))$('s-round').append(el('option',{value,textContent:r.label}));
$('mt').oninput=$('mc').oninput=refresh;
// Anima solo lo que la persona abre, no lo que se vuelve a dibujar.
document.addEventListener('click',e=>e.target.closest('summary')?.parentElement.classList.add('anim'));
$('addc').onclick=$('first').onclick=addCycle;
$('s-pass').onchange=$('s-max').onchange=$('s-round').onchange=$('s-parts').onchange=changeSettings;
$('export').onclick=exportData;
$('import').onclick=$('first-import').onclick=()=>$('file').click();
$('paste').onclick=$('first-record').onclick=openRecord;
$('r-text').oninput=checkRecord;
$('r-load').onclick=loadRecord;
$('r-cancel').onclick=()=>$('record').close();
$('file').onchange=()=>{const f=$('file').files[0];$('file').value='';if(f)importData(f)};
// Si la app está abierta en dos pestañas, evita que una pise a la otra.
addEventListener('storage',e=>{if(e.key===KEY){load();picked.clear();showSettings();render();syncScreen()}});
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>{
  view=b.dataset.view;
  if(view==='pick'&&!picked.size)for(const c of lastCycles(data.cycles,3,settings,true))picked.add(c);
  refresh();
};
$('summers').onchange=refresh;
for(const b of $('count').children)b.onclick=()=>{
  count=b.dataset.count;
  try{localStorage.setItem(KEY+':contar',count)}catch(e){}
  refresh();
};
$('aviso').onclick=()=>warn('');
// Si el gesto de volver del celular ya animó la pantalla, no se anima otra vez.
addEventListener('popstate',e=>syncScreen(e.hasUAVisualTransition));
addEventListener('keydown',e=>{if(e.key==='Escape'&&current!==null&&!e.target.matches?.('input,select'))leave()});
history.scrollRestoration='manual';
// Sin esto, Safari en iPhone no muestra el estado :active al tocar.
document.addEventListener('touchstart',()=>{},{passive:true});

load();showSettings();render();
introduce();
syncScreen();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
