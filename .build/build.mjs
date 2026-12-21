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
const set=(rows('months.txt').find(r=>r.id===M)||{}).data||{};
const coll=c=>rows(c+'.txt').filter(r=>r.data.m===M).map(r=>({id:r.id,...r.data}));
const priv=one('priv.txt')||{};const users=(priv.users||[]).filter(u=>u.user&&u.pass);
if(!users.length)throw new Error('no teacher users in priv/main');
const TH=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const bk=new Date(Date.now()+7*3600e3);
const at=bk.getUTCDate()+' '+TH[bk.getUTCMonth()]+' '+String(bk.getUTCFullYear()+543).slice(-2)+' '+String(bk.getUTCHours()).padStart(2,'0')+':'+String(bk.getUTCMinutes()).padStart(2,'0')+' น.';
const calls={};rows('calls.txt').filter(r=>r.data.m===M).forEach(r=>{calls[r.id]=r.data});
const others=rows('others.txt').map(r=>({id:r.id,...r.data}));
const snap={M,at,set,calls,others,meta:one('meta.txt')||{},sig:one('sig.txt'),students:coll('students'),exams:coll('exams'),events:coll('events'),expenses:coll('expenses').map(({tin,addr,...x})=>x),payees:[]};
const lock=await lockSnap(snap,users);
const page='<!DOCTYPE html>\n<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>สถาบันกวดวิชาสอนศิษย์</title>'
 +'<link href="https://fonts.googleapis.com/css2?family=Kanit:wght@400;500;600&family=Sarabun:wght@400;500;600;700&display=swap" rel="stylesheet">'+css+'</head><body>'
 +header+'<main id="main" aria-live="polite"><p class="note">กำลังโหลด…</p></main><div id="ov" role="dialog" aria-modal="true"><div class="sheet" id="sheet"></div></div><div id="toast" role="status"></div>'
 +'<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js" defer></script>'
 +'<script>'+stub+'window.LOCK='+JSON.stringify(lock)+';</script><script type="text/plain" id="appsrc">'+js.replace(/<\/script/gi,'<\\/script')+'</script><script>'+UNLOCK_JS+'</script></body></html>';
const leak=snap.students.map(x=>x.name).filter(n=>n&&n.length>4).find(n=>page.includes(n));
if(leak!==undefined||!page.includes('window.LOCK=')||page.length<100000)throw new Error('safety check failed: output not locked');
fs.writeFileSync(out,page);
const sum=(a,k)=>a.reduce((s,x)=>s+(+x[k]||0),0);
console.log(JSON.stringify({ok:true,month:M,at,users:users.length,students:snap.students.length,exams:snap.exams.length,events:snap.events.length,expenses:snap.expenses.length,bytes:page.length}));
