import {sim,stats,split,Y} from './lib.mjs';
import {S,h1,H1,trD} from './cand.mjs';
const dirs=H1.map((_,i)=>i>=300?S.donchD_H1(i):0);
const run=(d,o={},sl=2,k=1)=>sim(H1,i=>d[i]?{dir:d[i],risk:sl*h1.a[i],k}:null,o);
const all=run(dirs),{IS,OOS}=split(all);
console.log('IS ',JSON.stringify(stats(IS)));console.log('OOS',JSON.stringify(stats(OOS)));
for(const [n,f] of [['long',x=>x.dir>0],['short',x=>x.dir<0]])console.log(n,'IS',JSON.stringify(stats(IS.filter(f))),'\n     OOS',JSON.stringify(stats(OOS.filter(f))));
for(let y=2015;y<=2025;y++){const s=stats(all.filter(x=>x.t>=Y(y)&&x.t<Y(y+1)));console.log(y,s.n,s.win,s.totR)}
for(const c of [0.6,1.0]){const s=split(run(dirs,{cost:c}));console.log('cost',c,'IS',stats(s.IS).avgR,'OOS',stats(s.OOS).avgR)}
// เทียบสุ่มเข้า: ฟิลเตอร์เทรนด์เดียวกัน ออกแบบเดียวกัน จำนวนสัญญาณใกล้กัน
const rate=dirs.filter(Boolean).length/H1.map((_,i)=>i>=300?trD(i):0).filter(Boolean).length;
let seed=1;const rnd=()=>(seed=(seed*48271)%2147483647)/2147483647;const R={IS:[],OOS:[]};
for(let s=0;s<40;s++){seed=s*997+1;const d=H1.map((_,i)=>{if(i<300)return 0;const t=trD(i);return t&&rnd()<rate?t:0});const sp=split(run(d));R.IS.push(stats(sp.IS).avgR);R.OOS.push(stats(sp.OOS).avgR)}
for(const k of ['IS','OOS']){const a=R[k].sort((x,y)=>x-y);console.log('random',k,'median',a[20],'p95',a[37])}
const sp=split(run(dirs,{fixedR:1}));console.log('fixed TP 1R IS',JSON.stringify(stats(sp.IS)),'OOS',JSON.stringify(stats(sp.OOS)));
console.log('OOS grid'); for(const sl of [1.5,2,3])console.log(sl,[1,1.5,2].map(k=>{const s=stats(split(run(dirs,{},sl,k)).OOS);return `k${k}:${s.avgR}/${s.win}%`}).join(' '));
