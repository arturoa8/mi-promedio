// Cálculo del promedio y validación de datos. Sin DOM.

const num=s=>{s=String(s).trim().replace(',','.');return s===''||isNaN(+s)?null:+s};
const parse=e=>e.split(' ').filter(Boolean).map(t=>{const [p,g]=t.split(':');return {p,g:g||''}});
const pack=a=>a.map(x=>x.p+':'+x.g).join(' ');

// offset: cuánto antes de la meta ya redondea hacia ella (para "nota que necesitas").
const ROUNDING={
  int:  {label:'Al entero (.5 hacia arriba)',offset:0.5,  fn:x=>Math.floor(x+0.5+1e-9)},
  dec1: {label:'A 1 decimal',                offset:0.05, fn:x=>Math.floor(x*10+0.5+1e-9)/10},
  dec2: {label:'A 2 decimales',              offset:0.005,fn:x=>Math.floor(x*100+0.5+1e-9)/100},
  trunc:{label:'Al entero, hacia abajo',     offset:0,    fn:x=>Math.floor(x+1e-9)},
  none: {label:'Sin redondeo',               offset:0,    fn:x=>Math.round(x*1e9)/1e9}
};
// parts: cada examen se redondea al entero (.5 hacia arriba) antes de promediar,
// salvo en los cursos marcados "exact": hay profesores que no redondean.
const DEFAULTS={pass:11,max:20,rounding:'int',parts:true};
const roundsParts=(m,rules)=>rules.parts&&!m.exact;
const partGrade=(g,whole)=>{const n=num(g);return n===null||!whole?n:Math.floor(n+0.5+1e-9)};

function course(m,rules=DEFAULTS){
  if(m.e===undefined){const g=num(m.g??'');return {g,raw:g}}
  let sum=0,done=0,pend=0;
  const whole=roundsParts(m,rules);
  for(const x of parse(m.e)){const p=num(x.p)||0,g=partGrade(x.g,whole);if(g===null)pend+=p;else{sum+=p*g/100;done+=p}}
  const total=done+pend;
  return {raw:sum,sum,pend,total,g:pend===0&&total===100?ROUNDING[rules.rounding].fn(sum):null};
}
// "x": la nota que se espera en cada evaluación que aún no sale, en el mismo orden que "e".
// La nota real manda: "x" solo cuenta donde "e" está vacía.
const hopeOf=(m,i,whole)=>partGrade(m.x?.[i]??'',whole);
// Nota del curso contando las esperadas; null si todavía falta alguna.
function hoped(m,rules=DEFAULTS){
  if(m.e===undefined||!m.x)return course(m,rules).g;
  return course({...m,e:pack(parse(m.e).map((x,i)=>num(x.g)===null?{p:x.p,g:m.x[i]??''}:x))},rules).g;
}
// Lo que hay que sacar en cada evaluación sin nota ni esperada para que el curso llegue a "target".
// n=0: ya está asegurado. null: no falta ninguna o los pesos no suman 100.
function needed(m,rules,target){
  const whole=roundsParts(m,rules);let sum=0,total=0,open=0,count=0;
  parse(m.e).forEach((x,i)=>{
    const p=num(x.p)||0,g=partGrade(x.g,whole)??hopeOf(m,i,whole);
    total+=p;
    if(g!==null)sum+=p*g/100;else if(p){open+=p;count++}
  });
  if(total!==100||!open)return null;
  const raw=(target-ROUNDING[rules.rounding].offset-sum)*100/open;
  return {n:raw<=1e-9?0:whole?Math.ceil(raw-1e-9):Math.ceil(raw*10-1e-9)/10,count};
}
const finalGrade=(m,rules)=>course(m,rules).g;
// Con gradeOf=hoped sale el promedio proyectado; los oficiales usan solo notas reales.
// c: créditos que promedian (también los desaprobados); ok: solo los aprobados, que son los que se acumulan.
function totals(ms,rules,gradeOf=finalGrade){let c=0,s=0,ok=0;for(const m of ms){const g=gradeOf(m,rules),cr=num(m.c)||0;if(g!==null){c+=cr;s+=cr*g;if(g>=rules.pass)ok+=cr}}return {c,s,ok}}
// PPP y PPA van con 4 decimales, como en la universidad; las portadas, con 2.
const avg=(t,decimals=4)=>t.c?(t.s/t.c).toFixed(decimals):'–';
const isSummer=cy=>/verano/i.test(cy.n);
// Los últimos n ciclos que ya tienen alguna nota; los veranos se cuentan solo si se pide.
function lastCycles(cycles,n,rules,summers=false){
  return cycles.filter(cy=>(summers||!isSummer(cy))&&totals(cy.m,rules).c>0).slice(-n);
}

// Los ciclos hasta el último que ya tiene todas sus notas: se quitan los del final incompletos.
function closedCycles(cycles,rules){
  let n=cycles.length;
  while(n&&(!cycles[n-1].m.length||cycles[n-1].m.some(m=>course(m,rules).g===null)))n--;
  return cycles.slice(0,n);
}

// ---- validación ----
const NUMERIC=/^[\d.,]*$/;
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const isGrade=x=>(typeof x==='number'&&isFinite(x)&&x>=0)||(typeof x==='string'&&x.length<=20&&NUMERIC.test(x));
function check(ok,msg){if(!ok)throw new Error(msg)}

function cleanSettings(s){
  check(isObj(s),'Los ajustes no tienen el formato esperado.');
  const {pass,max,rounding,parts}={...DEFAULTS,...s};
  check(typeof max==='number'&&isFinite(max)&&max>0&&max<=1000,'La nota máxima no es válida.');
  check(typeof pass==='number'&&isFinite(pass)&&pass>=0&&pass<=max,'La nota aprobatoria debe estar entre 0 y la máxima.');
  check(Object.hasOwn(ROUNDING,rounding),'El tipo de redondeo no es válido.');
  check(typeof parts==='boolean','El redondeo de exámenes no es válido.');
  return {pass,max,rounding,parts};
}

function cleanCourse(m,where){
  check(isObj(m),where+': no es un curso.');
  check(typeof m.n==='string'&&m.n.length<=200,where+': falta el nombre.');
  check(isGrade(m.c),where+': los créditos no son un número.');
  const out={n:m.n,c:m.c};
  if(m.e===undefined){
    const g=m.g??'';
    check(isGrade(g),where+': la nota no es un número.');
    out.g=g;
    return out;
  }
  check(typeof m.e==='string'&&m.e.length<=5000,where+': las evaluaciones no tienen el formato "peso:nota".');
  const tokens=m.e.split(' ').filter(Boolean);
  check(tokens.length<=100,where+': demasiadas evaluaciones.');
  for(const t of tokens){
    const parts=t.split(':');
    check(parts.length===2&&parts.every(p=>NUMERIC.test(p)),where+': evaluación no válida ("'+t.slice(0,30)+'").');
  }
  out.e=m.e;
  if(m.exact!==undefined){
    check(typeof m.exact==='boolean',where+': la marca de redondeo no es válida.');
    if(m.exact)out.exact=true;
  }
  // "en": nombres de las evaluaciones, en el mismo orden que "e" (opcional).
  if(m.en!==undefined){
    check(Array.isArray(m.en)&&m.en.length<=100&&m.en.every(n=>typeof n==='string'&&n.length<=100),where+': los nombres de evaluación no son válidos.');
    out.en=m.en.slice(0,tokens.length);
  }
  if(m.x!==undefined){
    check(Array.isArray(m.x)&&m.x.length<=100&&m.x.every(g=>typeof g==='string'&&g.length<=20&&NUMERIC.test(g)),where+': las notas esperadas no son válidas.');
    out.x=m.x.slice(0,tokens.length);
  }
  return out;
}

// Devuelve una copia limpia de {cycles, settings?} o lanza un Error con el motivo.
function cleanData(d){
  check(isObj(d)&&Array.isArray(d.cycles),'No es un respaldo de Mi promedio: falta la lista de ciclos.');
  check(d.cycles.length<=200,'Demasiados ciclos.');
  const cycles=d.cycles.map((cy,i)=>{
    const where='Ciclo '+(i+1);
    check(isObj(cy)&&typeof cy.n==='string'&&cy.n.length<=200&&Array.isArray(cy.m),where+': falta el nombre o la lista de cursos.');
    check(cy.m.length<=300,where+': demasiados cursos.');
    return {n:cy.n,m:cy.m.map((m,j)=>cleanCourse(m,where+', curso '+(j+1)))};
  });
  const out={cycles};
  if(d.settings!==undefined)out.settings=cleanSettings(d.settings);
  return out;
}

// ---- récord académico pegado desde el portal (formato Ulima) ----
// Columnas: ciclo, código, asignatura, vigencia, facultad, vez, créditos, nota…
// El ciclo solo viene en su primer curso. Se aceptan tabulaciones, espacios o saltos
// de línea entre columnas, porque cada navegador copia la tabla a su manera.
const ROW=/(?:(?<!\d)(20\d\d-\d)\s+)?(?<![\d.\/-])\d{3,6}\s+(?!\d{3})([^\t\r\n]+?)\s+\d{3,6}\s+\d{6}\s+(\d{1,2})\s+(\d{1,2}[.,]\d)(?!\d)(?=(?:\s+(\S+))?)/g;
// "LENG.COMUNICACION II" → "Leng. comunicacion II"
function tidy(name){
  const s=name.trim().toLowerCase().replace(/\.(?=\p{L})/gu,'. ').replace(/\s+/g,' ')
    .replace(/ (i{1,3}|iv|vi{0,3}|ix)$/,x=>x.toUpperCase());
  return s.charAt(0).toUpperCase()+s.slice(1);
}
// Devuelve los ciclos encontrados y los cursos que no traen una nota numérica ni están en curso.
function readRecord(text){
  const byPeriod=new Map(),skipped=[];let period='';
  for(const [,cycle,name,times,credits,next=''] of String(text).matchAll(ROW)){
    period=cycle??period;
    const m={n:(tidy(name)+(+times>1?' ('+times+'.ª vez)':'')).slice(0,200),c:num(credits)};
    // Tras los créditos va la nota; si está vacía, lo que sigue es la sección (3 o más cifras).
    if(/^\d{1,2}([.,]\d{1,2})?$/.test(next))m.g=num(next);
    else if(/^\p{L}{1,5}$/u.test(next)){skipped.push(m.n+' ('+next+')');continue}
    else m.e='25: 25: 25: 25:';
    if(!byPeriod.has(period))byPeriod.set(period,[]);
    byPeriod.get(period).push(m);
  }
  const cycles=[...byPeriod].sort(([a],[b])=>a.localeCompare(b))
    .map(([p,m])=>({n:!p?'Sin ciclo':p.endsWith('-0')?'Verano '+p:p,m}));
  return {cycles,skipped};
}

if(typeof module!=='undefined')module.exports={num,parse,pack,roundsParts,partGrade,course,hopeOf,hoped,needed,totals,avg,isSummer,lastCycles,closedCycles,cleanData,cleanSettings,readRecord,ROUNDING,DEFAULTS};
