import fs from 'fs';
export function load(){const L=fs.readFileSync(process.env.XAU_CSV||'XAU_15m_data.csv','utf8').trim().split('\n').slice(1);
 return L.map(l=>{const [d,o,h,lo,c]=l.split(';');const t=Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10),+d.slice(11,13),+d.slice(14,16))/1000;return{time:t,open:+o,high:+h,low:+lo,close:+c}}).filter(b=>b.time>=Date.UTC(2013,0,1)/1000);}
export function agg(bars,sec){const out=[];let cur=null;for(const b of bars){const k=Math.floor(b.time/sec)*sec;if(!cur||cur.time!==k){cur={time:k,open:b.open,high:b.high,low:b.low,close:b.close};out.push(cur)}else{cur.high=Math.max(cur.high,b.high);cur.low=Math.min(cur.low,b.low);cur.close=b.close}}return out}
export const ema=(a,n)=>{const k=2/(n+1);const o=[a[0]];for(let i=1;i<a.length;i++)o.push(o[i-1]+k*(a[i]-o[i-1]));return o};
export function atr(b,n=14){const o=new Array(b.length).fill(null);let p=null,s=0;for(let i=1;i<b.length;i++){const tr=Math.max(b[i].high-b[i].low,Math.abs(b[i].high-b[i-1].close),Math.abs(b[i].low-b[i-1].close));if(i<=n){s+=tr;if(i===n)o[i]=p=s/n}else o[i]=p=(p*(n-1)+tr)/n}return o}
export function rsi(c,n=14){const o=new Array(c.length).fill(null);let g=0,l=0;for(let i=1;i<c.length;i++){const d=c[i]-c[i-1],u=Math.max(d,0),w=Math.max(-d,0);if(i<=n){g+=u/n;l+=w/n}else{g=(g*(n-1)+u)/n;l=(l*(n-1)+w)/n}if(i>=n)o[i]=100-100/(1+g/(l||1e-9))}return o}
export function adx(b,n=14){const o=new Array(b.length).fill(null);let tr=0,p=0,m=0,a=null,s=0,c=0;for(let i=1;i<b.length;i++){const up=b[i].high-b[i-1].high,dn=b[i-1].low-b[i].low;const t=Math.max(b[i].high-b[i].low,Math.abs(b[i].high-b[i-1].close),Math.abs(b[i].low-b[i-1].close));const P=up>dn&&up>0?up:0,M=dn>up&&dn>0?dn:0;if(i<=n){tr+=t;p+=P;m+=M}else{tr=tr-tr/n+t;p=p-p/n+P;m=m-m/n+M}if(i>=n){const di=100*p/tr,dm=100*m/tr,dx=100*Math.abs(di-dm)/(di+dm||1);if(a===null){s+=dx;if(++c===n)a=s/n}else a=(a*(n-1)+dx)/n;o[i]=a}}return o}
// จำลองการออกแบบเดียวกับ TradeTracker (TP ขั้นบันได, BE 10%, เช็ก stop ก่อน) — ไม้เดียว ปิดแล้วรอสัญญาณใหม่
export function sim(bars,sigAt,{cost=0.30,fixedR=0}={}){const trades=[];let t=null,armed=true,lastDir=0;
 for(let i=300;i<bars.length;i++){const b=bars[i];
  if(t){const stop=()=>t.reached===0?t.sl:t.reached===1?t.entry+t.dir*0.1*t.step:t.entry+t.dir*(t.reached-1)*t.step;
   const st=stop();const adv=t.dir>0?b.low:b.high,fav=t.dir>0?b.high:b.low;let exit=null;
   if(t.dir>0?adv<=st:adv>=st){exit=st; if(t.dir>0?b.open<st:b.open>st)exit=b.open}
   else if(fixedR){const tp=t.entry+t.dir*fixedR*t.risk;if(t.dir>0?fav>=tp:fav<=tp)exit=tp}
   else{const n=Math.floor((fav-t.entry)*t.dir/t.step+1e-9);if(n>t.reached){t.reached=n;const ns=stop();if(t.dir>0?b.close<=ns:b.close>=ns)exit=ns}}
   if(exit!==null){trades.push({t:t.time,dir:t.dir,r:((exit-t.entry)*t.dir-cost)/t.risk,bars:i-t.i});lastDir=t.dir;t=null;armed=false}
  }
  const s=sigAt(i);const v=s?s.dir:0;
  if(!t&&!armed&&(v===0||v===-lastDir))armed=true;
  if(!t&&armed&&v){t={dir:v,entry:b.close,sl:b.close-v*s.risk,risk:s.risk,step:s.risk*s.k,reached:0,time:b.time,i};armed=false}
 }return trades}
export function stats(tr){const n=tr.length;if(!n)return{n:0};const w=tr.filter(x=>x.r>0);const sum=tr.reduce((a,x)=>a+x.r,0);const gp=w.reduce((a,x)=>a+x.r,0);const gl=-tr.filter(x=>x.r<=0).reduce((a,x)=>a+x.r,0);let e=0,pk=0,dd=0,ls=0,mls=0;for(const x of tr){e+=x.r;pk=Math.max(pk,e);dd=Math.max(dd,pk-e);ls=x.r<=0?ls+1:0;mls=Math.max(mls,ls)}
 return{n,win:+(100*w.length/n).toFixed(1),avgR:+(sum/n).toFixed(3),totR:+sum.toFixed(0),PF:+(gp/(gl||1e-9)).toFixed(2),maxDD:+dd.toFixed(1),maxLoseStreak:mls}}
export const Y=y=>Date.UTC(y,0,1)/1000;
export const split=tr=>({IS:tr.filter(x=>x.t>=Y(2015)&&x.t<Y(2022)),OOS:tr.filter(x=>x.t>=Y(2022))});
