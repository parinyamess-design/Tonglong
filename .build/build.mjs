// Build the password-locked teacher page from the app template + database exports.
// usage: node build.mjs <app index.html> <data dir> <out index.html>
// data dir holds files saved by the db tools (as_file): months.txt students.txt exams.txt events.txt expenses.txt meta.txt sig.txt priv.txt
import fs from 'fs';import path from 'path';
const [tpl,dir,out]=process.argv.slice(2);
const html=fs.readFileSync(tpl,'utf8');
const rows=f=>{const p=path.join(dir,f);if(!fs.existsSync(p))return[];return fs.readFileSync(p,'utf8').split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{try{return JSON.parse(l)}catch{return null}}).filter(o=>o&&o.data)};
const one=f=>(rows(f)[0]||{}).data||null;
const js=html.match(/<script id="app-js">\n([\s\S]*?)<\/script>/)[1];
const css=[...html.matchAll(/<style data-app>([\s\S]*?)<\/style>/g)].map(m=>'<style>'+m[1]+'</style>').join('\n');
const header=html.match(/<header[\s\S]*?<\/header>/)[0];
const code=js.slice(js.indexOf('const b64='),js.indexOf('async function loadPriv'));
const {lockSnap,UNLOCK_JS}=new Function(code+';return {lockSnap,UNLOCK_JS}')();
const stub=JSON.parse('"'+js.match(/const stub="((?:[^"\\]|\\.)*)";/)[1]+'"');
const months=rows('months.txt').map(r=>r.id).sort();
if(!months.length)throw new Error('no months');
const M=months[months.length-1];
const priv=one('priv.txt')||{};const users=(priv.users||[]).filter(u=>u.user&&u.pass);
if(!users.length)throw new Error('no teacher users in priv/main');
const TH=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const bk=new Date(Date.now()+7*3600e3);
const at=bk.getUTCDate()+' '+TH[bk.getUTCMonth()]+' '+String(bk.getUTCFullYear()+543).slice(-2)+' '+String(bk.getUTCHours()).padStart(2,'0')+':'+String(bk.getUTCMinutes()).padStart(2,'0')+' น.';
const R={};for(const c of ['students','exams','events','expenses','calls','payroll','stmts'])R[c]=rows(c+'.txt');
const others=rows('others.txt').map(r=>({id:r.id,...r.data}));
const monthData=m=>{const coll=c=>R[c].filter(r=>r.data.m===m).map(r=>({id:r.id,...r.data}));const calls={};R.calls.filter(r=>r.data.m===m).forEach(r=>{calls[r.id]=r.data});
 return {set:(rows('months.txt').find(r=>r.id===m)||{}).data||{},calls,students:coll('students'),exams:coll('exams'),events:coll('events'),expenses:coll('expenses').map(({tin,addr,...x})=>x),payroll:coll('payroll').map(({tin,addr,acct,bank,expId,advDate,...x})=>x),stmts:coll('stmts').filter(x=>/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(x.img||'')).sort((a,b)=>a.p-b.p).map(({p,n,img})=>({p,n,img}))}};
const ALL={};for(const m of months)ALL[m]=monthData(m);
const snap={M,at,...ALL[M],others,meta:one('meta.txt')||{},sig:one('sig.txt'),payees:[],ALL};
const lock=await lockSnap(snap,users);
const SHIM=String.raw`
;if(window.SNAP&&SNAP.ALL){S.months=Object.keys(SNAP.ALL).sort();subMonth=function(){var d=SNAP.ALL[M]||{};Object.assign(S,{set:d.set||{},calls:d.calls||{},students:d.students||[],exams:d.exams||[],events:d.events||[],expenses:d.expenses||[],payroll:d.payroll||[]});loaded={payees:1,set:1,students:1,exams:1,events:1,expenses:1};typeof loadPrev==='function'&&loadPrev();setSync('· ข้อมูล ณ '+SNAP.at+' · เดือน'+mLabel(M))};subMonth();fillMonths();render()}
`;
const ANCH='hot?.ready?hot.ready(start):start(hot?.data??{});';
if(js.split(ANCH).length!==2)throw new Error('template changed: month picker anchor not found');
const js2=js.replace(ANCH,ANCH+SHIM);
const page='<!DOCTYPE html>\n<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>สถาบันกวดวิชาสอนศิษย์</title>'
 +'<link href="https://fonts.googleapis.com/css2?family=Kanit:wght@400;500;600&family=Sarabun:wght@400;500;600;700&display=swap" rel="stylesheet">'+css+'</head><body>'
 +header+'<main id="main" aria-live="polite"><p class="note">กำลังโหลด…</p></main><div id="ov" role="dialog" aria-modal="true"><div class="sheet" id="sheet"></div></div><div id="toast" role="status"></div>'
 +'<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js" defer></script>'
 +'<script>'+stub+'window.LOCK='+JSON.stringify(lock)+';</script><script type="text/plain" id="appsrc">'+js2.replace(/<\/script/gi,'<\\/script')+'</script><script>'+UNLOCK_JS+'</script></body></html>';
// compare real names without the title prefix: a record holding only a title ("เด็กชาย") is not a name and matches app code
const TITLE=/^\s*(เด็กชาย|เด็กหญิง|นางสาว|นาย|นาง|ด\.ช\.|ด\.ญ\.)\s*/;
const leak=Object.values(ALL).flatMap(d=>d.students).flatMap(x=>{const f=String(x.name||'').trim(),n=f.replace(TITLE,'').trim();return !n?[]:n.length>4?[n]:f.length>4?[f]:[]}).find(n=>page.includes(n));
if(leak!==undefined||!page.includes('window.LOCK=')||page.length<100000)throw new Error('safety check failed: output not locked');
fs.writeFileSync(out,page);
const sum=(a,k)=>a.reduce((s,x)=>s+(+x[k]||0),0);
console.log(JSON.stringify({ok:true,month:M,months:months.length,at,users:users.length,students:snap.students.length,exams:snap.exams.length,events:snap.events.length,expenses:snap.expenses.length,stmts:Object.values(ALL).reduce((a,d)=>a+d.stmts.length,0),bytes:page.length}));
