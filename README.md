# GoldSignal — กราฟวิเคราะห์ทองคำ (Web App ติดตั้งได้ PC / มือถือ)

เว็บแอป PWA วิเคราะห์ **ทองคำ XAU/USD** แบบเรียลไทม์ ติดตั้งเป็นแอปได้ทั้ง Windows / macOS / Android / iOS

## ฟีเจอร์
| หมวด | รายละเอียด |
|---|---|
| กราฟ | แท่งเทียนเรียลไทม์ (Binance PAXG/XAUT ≈ XAU/USD) · TF 1m–1W · ซูม/เลื่อนซิงค์ทุกช่อง |
| SMC | BOS / CHoCH · Order Block · Fair Value Gap · Liquidity (EQH/EQL) · Premium / Discount |
| MA 6 เส้น | เลือกชนิดได้ทุกเส้น: SMA / EMA / Smooth (SMMA) / WMA · ปรับคาบ สี ความหนา |
| Oscillator | MACD · RSI · Stochastic (ปรับค่าได้) |
| ข่าว | ปฏิทิน ForexFactory + วิเคราะห์ว่าแต่ละข่าว **หนุน BUY หรือ SELL ทอง** พร้อมฉากทัศน์ “ถ้า Actual สูง/ต่ำกว่า Forecast” และเตือนก่อนข่าวแรง |
| สัญญาณ | รวมคะแนนทุกปัจจัย → BUY แรง / BUY / รอ / SELL / SELL แรง พร้อม Entry · SL · TP (ATR + Order Block) |

## เปิดใช้งาน
- ออนไลน์: `https://jumpot-s.github.io/DailyNew/` (หลังเปิด GitHub Pages ตามด้านล่าง)
- **PC (Chrome/Edge):** กดปุ่ม “ติดตั้งแอป” มุมขวาบน หรือไอคอนติดตั้งในแถบที่อยู่
- **Android:** กด “ติดตั้งแอป” หรือเมนู ⋮ → *ติดตั้งแอป*
- **iPhone/iPad:** เปิดด้วย Safari → แชร์ → *เพิ่มไปยังหน้าจอโฮม*

### เปิด GitHub Pages (ครั้งแรกครั้งเดียว)
Settings → Pages → Source: **GitHub Actions** — workflow `deploy.yml` จะ deploy ให้อัตโนมัติทุกครั้งที่ push และดึงข่าวใหม่ทุก 30 นาที

### รันบนเครื่อง
```bash
python3 -m http.server 8080   # แล้วเปิด http://localhost:8080
```
ไม่มีขั้นตอน build — เป็น ES Modules ล้วน

## โครงสร้างโฟลเดอร์
```
├── index.html               หน้าแอป
├── manifest.webmanifest     ข้อมูลการติดตั้ง PWA
├── sw.js                    Service Worker (แคช/ออฟไลน์)
├── assets/
│   ├── css/                 base · layout (responsive) · components
│   └── icons/               ไอคอนแอป
├── src/
│   ├── app.js               ตัวเชื่อมหลัก (ข้อมูล → คำนวณ → แสดงผล)
│   ├── core/                config · storage · format · events
│   ├── data/                binance.js (ราคา REST+WebSocket) · news.js (ForexFactory)
│   ├── indicators/          movingAverages.js · oscillators.js (MACD/RSI/Stoch/ATR)
│   ├── smc/                 swings · structure (BOS/CHoCH/OB) · fvg · liquidity
│   ├── analysis/            newsImpact.js (ข่าว→BUY/SELL) · signal.js (รวมคะแนน)
│   ├── chart/               chartManager · smcOverlay (วาดโซน) · theme
│   ├── ui/                  toolbar · signalPanel · newsPanel · settingsPanel · pwa · mobileNav
│   └── vendor/              lightweight-charts 4.2.0 (Apache-2.0)
├── data/news/               snapshot ข่าวที่ GitHub Actions ดึงมา
├── scripts/fetch-news.mjs   สคริปต์ดึงข่าว
├── docs/                    เอกสารหลักการวิเคราะห์
└── .github/workflows/       deploy.yml
```

## แหล่งข้อมูล
- ราคา: Binance public API (PAXGUSDT / XAUTUSDT — โทเคนทองคำ 1 oz ราคาใกล้เคียง spot XAU/USD ต่างกันเล็กน้อย)
- ข่าว: ForexFactory calendar feed (`nfs.faireconomy.media`)

> ⚠️ สัญญาณทั้งหมดคำนวณอัตโนมัติเพื่อประกอบการตัดสินใจ ไม่ใช่คำแนะนำการลงทุน
