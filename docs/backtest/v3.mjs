const R='../../src/';
const {tradePlan}=await import(R+'analysis/signal.js');
const {analyzeSMC}=await import(R+'smc/index.js');
const {atr:atrFn}=await import(R+'indicators/oscillators.js');
const {DEFAULT_SETTINGS}=await import(R+'core/config.js');
const {sim,stats,split,Y}=await import('./lib.mjs');const {S,h1,H1,trD}=await import('./cand.mjs');
const st=structuredClone(DEFAULT_SETTINGS);
Object.assign(st.plan,{slMode:'auto',srcOB:true,srcSD:true,srcFVG:false,srcSwing:true,slAtr:1.5,slBuf:0.2,slMin:0.5,slMax:3,tpMode:'rr',tpStep:1});
const cache=new Map();
const planAt=(i,d)=>{const key=i*3+d;if(cache.has(key))return cache.get(key);const w=H1.slice(Math.max(0,i-599),i+1);const a=atrFn(w,14);const smc=analyzeSMC(w,a,st.smc);
 const p=tradePlan(d>0?'BUY':'SELL',w.at(-1).close,a.at(-1),smc,w,st);const r=Math.abs(p.entry-p.sl);const v={dir:d,risk:r,k:p.step/r,by:p.slBy.split(' (')[0]};cache.set(key,v);return v};
const sma=(a,n)=>a.map((_,i)=>{if(i<n-1)return null;let s=0;for(let k=i-n+1;k<=i;k++)s+=a[k];return s/n});
const smma=(a,n)=>{const o=[a[0]];for(let i=1;i<a.length;i++)o.push((o[i-1]*(n-1)+a[i])/n);return o};
const s60=sma(h1.c,60),m200=smma(h1.c,200);
const base=H1.map((_,i)=>i>=600?S.donchD_H1(i):0);
const withMA=base.map((d,i)=>d&&(d>0?s60[i]>m200[i]:s60[i]<m200[i])?d:0);
for(const [n,d] of [['structureSL',base],['structureSL+MAfilter',withMA]]){
 const tr=sim(H1,i=>d[i]?planAt(i,d[i]):null);const {IS,OOS}=split(tr);
 console.log(n,'\n IS ',JSON.stringify(stats(IS)),'\n OOS',JSON.stringify(stats(OOS)));
 for(const [k,f] of [['long',x=>x.dir>0],['short',x=>x.dir<0]])console.log(' ',k,'IS',stats(IS.filter(f)).avgR,'OOS',stats(OOS.filter(f)).avgR,stats(OOS.filter(f)).n);
 for(const c of [1.0]){const s=split(sim(H1,i=>d[i]?planAt(i,d[i]):null,{cost:c}));console.log(' cost',c,stats(s.IS).avgR,stats(s.OOS).avgR)}
}
// สุ่มเข้าตามเทรนด์เดียวกัน ใช้ SL/TP เดียวกัน
const rate=base.filter(Boolean).length/H1.map((_,i)=>i>=600?trD(i):0).filter(Boolean).length;
let seed=1;const rnd=()=>(seed=(seed*48271)%2147483647)/2147483647;const A={IS:[],OOS:[]};
for(let s=0;s<20;s++){seed=s*997+1;const d=H1.map((_,i)=>{const t=i>=600?trD(i):0;return t&&rnd()<rate?t:0});const sp=split(sim(H1,i=>d[i]?planAt(i,d[i]):null));A.IS.push(stats(sp.IS).avgR);A.OOS.push(stats(sp.OOS).avgR)}
for(const k of ['IS','OOS']){const a=A[k].sort((x,y)=>x-y);console.log('random',k,'median',a[10],'p95',a[18])}
const by={};for(const v of cache.values())by[v.by]=(by[v.by]||0)+1;console.log(by);
