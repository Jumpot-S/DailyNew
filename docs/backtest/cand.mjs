import {load,agg,ema,atr,rsi,adx,sim,stats,split} from './lib.mjs';
const m15=load();const H1=agg(m15,3600),H4=agg(m15,14400),D=agg(m15,86400);
const map=(low,high,lsec,hsec)=>{let j=-1;return low.map(b=>{const end=b.time+lsec;while(j+1<high.length&&high[j+1].time+hsec<=end)j++;return j})};// แท่งใหญ่ที่ "ปิดแล้ว" เท่านั้น
function ctx(bars,sec){const c=bars.map(b=>b.close);return{bars,c,a:atr(bars),r:rsi(c),r2:rsi(c,2),e20:ema(c,20),e50:ema(c,50),e200:ema(c,200),adx:adx(bars)}}
const h1=ctx(H1),h4=ctx(H4),d=ctx(D);
const i4=map(H1,H4,3600,14400),id=map(H1,D,3600,86400),id4=map(H4,D,14400,86400);
const tr4=i=>{const j=i4[i];if(j<200)return 0;return h4.e50[j]>h4.e200[j]&&h4.c[j]>h4.e50[j]?1:h4.e50[j]<h4.e200[j]&&h4.c[j]<h4.e50[j]?-1:0};
const trD=i=>{const j=id[i];if(j<200)return 0;return d.c[j]>d.e50[j]&&d.e50[j]>d.e200[j]?1:d.c[j]<d.e50[j]&&d.e50[j]<d.e200[j]?-1:0};
const hh=(b,i,n)=>{let m=-1e9;for(let k=i-n;k<i;k++)m=Math.max(m,b[k].high);return m},ll=(b,i,n)=>{let m=1e9;for(let k=i-n;k<i;k++)m=Math.min(m,b[k].low);return m};
const S={
 donchH1_48:i=>{const t=tr4(i);if(t>0&&h1.c[i]>hh(H1,i,48))return 1;if(t<0&&h1.c[i]<ll(H1,i,48))return -1;return 0},
 donchH1_24adx:i=>{const t=tr4(i);if(h1.adx[i]<20)return 0;if(t>0&&h1.c[i]>hh(H1,i,24))return 1;if(t<0&&h1.c[i]<ll(H1,i,24))return -1;return 0},
 pullbackEMA:i=>{const t=tr4(i);if(!t)return 0;const touch=[0,1,2].some(k=>t>0?H1[i-k].low<=h1.e50[i-k]:H1[i-k].high>=h1.e50[i-k]);if(!touch)return 0;if(t>0&&h1.c[i]>h1.e20[i]&&h1.c[i-1]<=h1.e20[i-1]&&h1.r[i]>50)return 1;if(t<0&&h1.c[i]<h1.e20[i]&&h1.c[i-1]>=h1.e20[i-1]&&h1.r[i]<50)return -1;return 0},
 rsi2dip:i=>{const t=trD(i);if(t>0&&h1.r2[i-1]<10&&h1.r2[i]>=10&&h1.c[i]>h1.e200[i])return 1;if(t<0&&h1.r2[i-1]>90&&h1.r2[i]<=90&&h1.c[i]<h1.e200[i])return -1;return 0},
 donchD_H1:i=>{const t=trD(i);if(t>0&&h1.c[i]>hh(H1,i,120))return 1;if(t<0&&h1.c[i]<ll(H1,i,120))return -1;return 0},
};
const S4={
 donchH4_20:i=>{const j=id4[i];if(j<200)return 0;const t=d.c[j]>d.e50[j]?1:-1;if(t>0&&h4.c[i]>hh(H4,i,20))return 1;if(t<0&&h4.c[i]<ll(H4,i,20))return -1;return 0},
 donchH4_55:i=>{const j=id4[i];if(j<200)return 0;const t=d.c[j]>d.e50[j]?1:-1;if(t>0&&h4.c[i]>hh(H4,i,55))return 1;if(t<0&&h4.c[i]<ll(H4,i,55))return -1;return 0},
};
export {S,S4,h1,h4,H1,H4,tr4,trD};
if(process.argv[1].endsWith('cand.mjs')){
 const res=[];
 for(const [name,f,bars,c] of [...Object.entries(S).map(([n,f])=>[n,f,H1,h1]),...Object.entries(S4).map(([n,f])=>[n,f,H4,h4])]){
  const dirs=bars.map((_,i)=>i>=300?f(i):0);
  for(const sl of [1.5,2,3])for(const k of [1,1.5,2]){
   const tr=sim(bars,i=>dirs[i]?{dir:dirs[i],risk:sl*c.a[i],k}:null);const {IS}=split(tr);res.push({name,sl,k,tr,IS:stats(IS)})}
 }
 res.sort((a,b)=>b.IS.avgR-a.IS.avgR);
 console.log('TOP by in-sample 2015-2021 (n>=100)');
 for(const r of res.filter(r=>r.IS.n>=100).slice(0,10))console.log(r.name,'sl',r.sl,'k',r.k,JSON.stringify(r.IS));
 const best={};for(const r of res)(best[r.name]??=r);
 console.log('median IS avgR per family');for(const n of Object.keys(best)){const v=res.filter(r=>r.name===n).map(r=>r.IS.avgR).sort((a,b)=>a-b);console.log(n,v[4],'min',v[0],'max',v[8])}
}
