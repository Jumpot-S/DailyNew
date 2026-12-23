// Setup 3 backtest (M1) — รัน: XAU_M1=path/XAUUSD.csv node setup3-m1.mjs
import fs from 'fs';
const L=fs.readFileSync(process.env.XAU_M1 || './XAUUSD.csv','utf8').trim().split('\n').slice(1);
const B=L.map(l=>{const [d,t,o,h,lo,c]=l.split(',');return{time:Date.UTC(+d.slice(0,4),+d.slice(4,6)-1,+d.slice(6,8),+t.slice(0,2),+t.slice(3,5))/1000,open:+o,high:+h,low:+lo,close:+c}});
const N=B.length;
const sma=n=>{const o=new Float64Array(N).fill(NaN);let s=0;for(let i=0;i<N;i++){s+=B[i].close;if(i>=n)s-=B[i-n].close;if(i>=n-1)o[i]=s/n}return o};
const M={13:sma(13),20:sma(20),55:sma(55),720:sma(720),1440:sma(1440)};
const A=new Float64Array(N);{let p=B[0].high-B[0].low;for(let i=1;i<N;i++){const tr=Math.max(B[i].high-B[i].low,Math.abs(B[i].high-B[i-1].close),Math.abs(B[i].low-B[i-1].close));p=(p*13+tr)/14;A[i]=p}}
const W=5,swL=new Float64Array(N).fill(NaN),swH=new Float64Array(N).fill(NaN);{let l=NaN,h=NaN;for(let i=0;i<N;i++){const k=i-W;if(k>=W){let isL=true,isH=true;for(let j=k-W;j<=k+W;j++){if(j===k)continue;if(B[j].low<=B[k].low)isL=false;if(B[j].high>=B[k].high)isH=false}if(isL)l=B[k].low;if(isH)h=B[k].high}swL[i]=l;swH[i]=h}}
export function run({buf=2,away=240,needSwing=true,cost=0.30,from=0,to=N,rnd=null}){
 const tr=[];let t=null,lastTouch={1:-1e9,'-1':-1e9};
 for(let i=1500;i<N-1;i++){
  const hi=Math.max(M[720][i],M[1440][i]),lo=Math.min(M[720][i],M[1440][i]);const b=B[i+1];// คำสั่งตั้งจากแท่งที่ปิดแล้ว i ใช้กับแท่ง i+1
  let order=null;
  for(const d of [1,-1]){const edge=d>0?hi:lo;const side=d>0?B[i].close>edge:B[i].close<edge;const touched=d>0?b.low<=edge:b.high>=edge;
   if(side&&touched){const first=i+1-lastTouch[d]>away;if(first&&!t&&(!needSwing||(d>0?edge<swL[i]:edge>swH[i])))order={d,price:d>0?Math.min(edge,b.open):Math.max(edge,b.open),far:d>0?lo:hi}}
   if(touched&&side||(b.low<=hi&&b.high>=lo))lastTouch[d]=i+1;}
  if(t){const d=t.d;const stop=t.reached===0?t.sl:t.reached===1?t.entry+d*0.1*Math.abs(t.tps[0]-t.entry):t.tps[t.reached-2];
   let exit=null;const adv=d>0?b.low:b.high,fav=d>0?b.high:b.low;
   if(d>0?adv<=stop:adv>=stop)exit=(d>0?b.open<stop:b.open>stop)?b.open:stop;
   else{let n=t.reached;while(n<t.tps.length&&(d>0?fav>=t.tps[n]:fav<=t.tps[n]))n++;
    if(n>t.reached){t.reached=n;if(n===t.tps.length)exit=t.tps[n-1];else{const ns=n===1?t.entry+d*0.1*Math.abs(t.tps[0]-t.entry):t.tps[n-2];if(d>0?b.close<=ns:b.close>=ns)exit=ns}}}
   if(exit!==null){tr.push({i:t.i,d,r:((exit-t.entry)*d-cost)/t.risk,reached:t.reached,rr1:Math.abs(t.tps[0]-t.entry)/t.risk});t=null}
   continue}
  if(order&&i+1>=from&&i+1<to){const {d,price,far}=order;const a=A[i];const sl=(d>0?Math.min(far,price):Math.max(far,price))-d*buf*a;const risk=Math.abs(price-sl);
   const beyond=v=>(v-price)*d>0.2*a;
   const near=[M[13][i],M[20][i]].filter(beyond).sort((x,y)=>(x-y)*d);const tps=[];if(near[0]!==undefined)tps.push(near[0]);
   if(beyond(M[55][i])&&(!tps.length||(M[55][i]-tps.at(-1))*d>0))tps.push(M[55][i]);
   const sw=d>0?swH[i]:swL[i];if(beyond(sw)&&(!tps.length||(sw-tps.at(-1))*d>0))tps.push(sw);
   if(!tps.length)continue;
   const hit=d>0?b.low<=sl:b.high>=sl;
   if(hit)tr.push({i:i+1,d,r:(-risk-cost)/risk,reached:0,rr1:Math.abs(tps[0]-price)/risk});
   else t={d,entry:price,sl,risk,tps,reached:0,i:i+1};
  }
 }return tr}
export const stats=tr=>{const n=tr.length;if(!n)return{n};const w=tr.filter(x=>x.r>0);const sum=tr.reduce((s,x)=>s+x.r,0);let e=0,p=0,dd=0;for(const x of tr){e+=x.r;p=Math.max(p,e);dd=Math.max(dd,p-e)}
 return{n,win:+(100*w.length/n).toFixed(1),avgR:+(sum/n).toFixed(3),totR:+sum.toFixed(0),PF:+(w.reduce((s,x)=>s+x.r,0)/-(tr.filter(x=>x.r<=0).reduce((s,x)=>s+x.r,0)||-1e-9)).toFixed(2),dd:+dd.toFixed(0),rr1:+(tr.map(x=>x.rr1).sort((a,b)=>a-b)[n>>1]).toFixed(2)}};
export const HALF=B.findIndex(b=>b.time>=Date.UTC(2026,0,1)/1000),N_=N,B_=B;
if(process.argv[1].endsWith('setup3-m1.mjs')){
 console.log('bars',N,'half',HALF,'median ATR',[...A].sort((a,b)=>a-b)[N>>1].toFixed(2),'gaps>3d',B.filter((b,i)=>i&&b.time-B[i-1].time>3*86400).length);
 for(const needSwing of [true,false])for(const away of [60,240])for(const buf of [1,2,3,5]){const s=stats(run({buf,away,needSwing,to:HALF}));console.log('H1half swing',needSwing,'away',away,'buf',buf,JSON.stringify(s))}
}
