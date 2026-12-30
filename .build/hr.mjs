// Build the staff page (hr/index.html): every person's data is encrypted with that person's own password.
// usage: node hr.mjs <app index.html> <data dir> <hr template> <out hr/index.html>
// data dir: months.txt payroll.txt expenses.txt sig.txt leaves.txt privhr.txt (saved by the db tools with as_file)
import fs from 'fs';import path from 'path';import vm from 'vm';import {createHash} from 'crypto';
const [tpl,dir,hrTpl,out]=process.argv.slice(2);
const html=fs.readFileSync(tpl,'utf8');
const rows=f=>{const p=path.join(dir,f);if(!fs.existsSync(p))return[];return fs.readFileSync(p,'utf8').split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{try{return JSON.parse(l)}catch{return null}}).filter(o=>o&&o.data)};
const one=f=>(rows(f)[0]||{}).data||null;
const priv=one('privhr.txt')||{},users=(priv.users||[]).filter(u=>u.user&&u.pass&&u.salt&&u.key&&!u.off),open=priv.open||{};
if(!users.length)throw new Error('no staff users in priv/hr');
if(users.some(u=>String(u.pass).length<10))throw new Error('a staff password is too short');
if(new Set(users.map(u=>u.user.toLowerCase())).size<users.length)throw new Error('duplicate staff user names');
/* ---- run the app's own slip and 50 ทวิ code with a stand-in page ---- */
const js=html.match(/<script id="app-js">\n([\s\S]*?)<\/script>/)[1],MARK='/* ---------- calc ---------- */';
if(js.split(MARK).length!==2)throw new Error('template changed: calc marker not found');
const P=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>'':k==='then'?undefined:k===Symbol.iterator?function*(){}:k==='length'?0:k==='forEach'?()=>{}:P(),apply:()=>P(),construct:()=>P(),set:()=>true});
const g={console:{log(){},warn(){},error(){}},crypto,TextEncoder,TextDecoder,atob,btoa,Intl,setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){},addEventListener(){},matchMedia:()=>P(),location:{hash:'',href:''},navigator:{},history:P(),localStorage:{getItem:()=>null,setItem(){},removeItem(){}},document:P(),claude:P(),requestAnimationFrame(){},MutationObserver:P(),ResizeObserver:P(),IntersectionObserver:P(),getComputedStyle:()=>P(),scrollTo(){}};
g.window=g;g.self=g;vm.createContext(g);
vm.runInContext(js.replace(MARK,"window.T={get S(){return S},setM(m){M=m},setDb(d){db=d},get prSlipPage(){return prSlipPage},get prYtd(){return prYtd},get prCalc(){return prCalc},get prXL(){return prXL},get prU(){return prU},get prOtHrs(){return prOtHrs},get payDay(){return payDay},get w50Page(){return w50Page},get seqOf(){return seqOf},get wht(){return wht}};"),g);
const T=g.T,S=T.S,num=v=>+v||0,r2=v=>Math.round((v+Number.EPSILON)*100)/100;
const LOGO='@@L@@',SIG='@@S@@',sig=(one('sig.txt')||{}).img||'';
g.document={querySelector:q=>q==='header img'?{src:LOGO}:null};S.sig=sig?{img:SIG}:null;
const months=rows('months.txt').sort((a,b)=>a.id<b.id?-1:1),pay=rows('payroll.txt').map(r=>({id:r.id,...r.data})),exp=rows('expenses.txt').map(r=>({id:r.id,...r.data})),leaves=rows('leaves.txt').map(r=>r.data);
if(!months.length||!pay.length)throw new Error('no months or payroll');
T.setDb({collection:()=>({get:async()=>({docs:pay.map(d=>({data:()=>d}))})})});
const core=n=>String(n||'').replace(/^(นางสาว|นาง|นาย)\s*/,'').replace(/\s+/g,''),fm=v=>Number(v).toLocaleString('en-US',{maximumFractionDigits:2}),digits=v=>String(v||'').replace(/\D/g,'');
const mask=a=>{a=digits(a);return a.length===10?'xxx-x-x'+a.slice(5,9)+'-'+a[9]:a.length>4?'x'.repeat(a.length-4)+a.slice(-4):''};
const vacOf=k=>{for(const y of Object.keys(priv.vac||{}).sort().reverse()){const v=priv.vac[y];if((v.who||[]).includes(k))return {y,n:v.n,x:v.x,days:v.days,at:(v.at||{})[k],set:v.set}}return undefined};
const people={};let nSlip=0,n50=0,skipped=0;
for(const u of users){
  const mine=pay.filter(r=>core(r.name)===u.key).sort((a,b)=>a.m<b.m?-1:a.m>b.m?1:num(a.ord)-num(b.ord));
  if(!mine.length){skipped++;continue}
  const last=mine[mine.length-1],lastM=mine.filter(r=>r.m===last.m)[0],M={};
  for(const {id:m,data:set} of months){
    if(m<mine[0].m)continue;const R=mine.filter(r=>r.m===m);
    if(!open[m]){M[m]=null;continue}if(!R.length)continue;
    T.setM(m);S.set=set;S.payroll=pay.filter(r=>r.m===m);S.expenses=exp;S.months=months.map(x=>x.id);
    const i=[],o=[],d=[],Y=await T.prYtd(R);let net=0;
    R.forEach((r,k)=>{const c=T.prCalc(r),two=r.t==='40(2)',h=T.prOtHrs(r);net+=c.pay;
      const L=[[two?'ค่าสอน'+(num(r.days)&&num(r.rate)?' ('+fm(r.days)+' '+T.prU(r)+' × '+fm(r.rate)+')':''):k?r.pos||'เงินเดือน':'เงินเดือน',num(r.base)],['ค่าเดินทาง',num(r.travel)],['เบี้ยขยัน',num(r.dil)],['โบนัส',num(r.bonus)],['ค่าล่วงเวลา'+(h?' ('+fm(h)+' ชม.)':''),c.ot],['ค่าวันลากิจที่ไม่ได้ใช้'+(num(r.kitD)?' ('+fm(r.kitD)+' วัน)':''),num(r.kit)],[T.prXL(r,'ค่าคอมมิชชั่น / เงินเพิ่ม'),num(r.extra)]].filter(e=>e[1]);i.push(...L);
      o.push(...[[two?'ภาษีหัก ณ ที่จ่าย 3%':'ภาษีหัก ณ ที่จ่าย',c.tax],['ประกันสังคม',c.sso],['เบิกเงินล่วงหน้า',c.adv]].filter(e=>e[1]));
      if(Math.abs(r2(L.reduce((a,e)=>a+e[1],0)-c.tax-c.sso-c.adv)-c.pay)>.005)throw new Error('a slip does not add up');
      d.push({t:'สลิปเงินเดือน'+(k?' ('+(r.pos||'ใบที่ '+(k+1))+')':''),p:[T.prSlipPage(r,Y[k])]});nSlip++;
      const e=exp.find(x=>x.id===r.expId);if(two&&e&&e.whtNo){const x={...e,tin:e.tin||r.tin,addr:e.addr||r.addr};x.w=T.wht(x);if(x.w.must){if(Math.abs(num(x.w.tax)-c.tax)>.005)throw new Error('50 ทวิ tax differs from payroll');const q=T.seqOf(x);d.push({t:'ใบ 50 ทวิ เลขที่ '+(String(e.whtNo).split(/\s*-\s*/)[1]||e.whtNo),p:[T.w50Page(x,q,1,S.sig?SIG:''),T.w50Page(x,q,2,S.sig?SIG:'')]});n50++}}});
    const a=R.length===1&&R[0].acct?(R[0].bank||'')+' '+mask(R[0].acct):'';
    M[m]={i,o,net:r2(net),bank:a.trim(),pay:T.payDay(),d};
  }
  people[u.user]={u,data:{n:u.nick||'',f:lastM.name,p:lastM.pos||'',two:lastM.t==='40(2)',vac:vacOf(u.key),ks:(priv.kit||{})[u.key]||undefined,m:M,v:leaves.filter(v=>v.key===u.key).map(({m,kind,from,to,days,why,doc,docAt,pay,sub})=>({m,kind,from,to,days,why,doc,docAt,pay,sub})).sort((a,b)=>a.from<b.from?-1:1),sig}};
}
/* ---- lock ---- */
const b64=u=>Buffer.from(u).toString('base64'),IT=300000,enc=new TextEncoder(),BOX={};
for(const [user,{u,data}] of Object.entries(people)){
  const base=await crypto.subtle.importKey('raw',enc.encode(user.trim().toLowerCase()+'\u0000'+u.pass),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:Buffer.from(u.salt,'base64'),iterations:IT,hash:'SHA-256'},base,256),k=await crypto.subtle.importKey('raw',bits,'AES-GCM',false,['encrypt']);
  const iv=crypto.getRandomValues(new Uint8Array(12)),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,enc.encode(JSON.stringify(data)));
  BOX[createHash('sha256').update('sornsit-hr|'+user.trim().toLowerCase()).digest('hex').slice(0,24)]={s:u.salt,iv:b64(iv),c:b64(ct)};
}
const css=[...html.matchAll(/<style data-app>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n').match(/[^{}]*\{[^{}]*\}/g).map(x=>x.trim()).filter(x=>/^\.(w-|pg-w)/.test(x)).join('');
const logo=html.match(/<header[\s\S]*?<\/header>/)[0].match(/<img[^>]*src="(data:image[^"]+)"/)[1];
const bk=new Date(Date.now()+7*3600e3),TH=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'],at=bk.getUTCDate()+' '+TH[bk.getUTCMonth()]+' '+String(bk.getUTCFullYear()+543).slice(-2)+' '+String(bk.getUTCHours()).padStart(2,'0')+':'+String(bk.getUTCMinutes()).padStart(2,'0')+' น.';
let page=fs.readFileSync(hrTpl,'utf8');
for(const [k,v] of [['/*DOCCSS*/',css],['@@LOGO@@',logo],['"@@BOX@@"',JSON.stringify({it:IT,at,u:BOX})]]){if(page.split(k).length!==2)throw new Error('hr template changed: '+k);page=page.replace(k,()=>v)}
for(const r of pay){const w=core(r.name),n=String(r.name||'').trim().split(/\s+/).slice(-1)[0];if((n.length>3&&page.includes(n))||page.includes(w)||(digits(r.tin).length===13&&page.includes(digits(r.tin)))||(digits(r.acct).length>8&&page.includes(digits(r.acct))))throw new Error('safety check failed: readable staff data in the page')}
if(users.some(u=>page.includes(u.pass)||page.includes(u.user))||(sig&&page.includes(sig.slice(-200))))throw new Error('safety check failed: secret in the page');
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,page);
console.log(JSON.stringify({ok:true,at,staff:Object.keys(people).length,skipped,open:Object.keys(open).filter(m=>open[m]).length,slips:nSlip,w50:n50,leaves:leaves.length,bytes:page.length}));
