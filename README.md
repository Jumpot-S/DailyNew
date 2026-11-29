# GoldSignal — กราฟวิเคราะห์ทองคำ (Web App ติดตั้งได้ PC / มือถือ)

เว็บแอป PWA วิเคราะห์ **ทองคำ XAU/USD** แบบเรียลไทม์ ติดตั้งเป็นแอปได้ทั้ง Windows / macOS / Android / iOS

## ฟีเจอร์
| หมวด | รายละเอียด |
|---|---|
| กราฟ | แท่งเทียนเรียลไทม์ XAU/USD (Binance Gold Perpetual อ้างอิง spot) · TF 1m, 3m, 5m … 1W · ปรับราคาให้ตรงโบรกได้ |
| SMC | BOS / CHoCH · Order Block · Fair Value Gap · Liquidity (EQH/EQL) · Premium / Discount |
| MA 6 เส้น | เลือกชนิดได้ทุกเส้น: SMA / EMA / Smooth (SMMA) / WMA · ปรับคาบ สี ความหนา |
| Oscillator | MACD · RSI · Stochastic — ปรับค่า + เส้น Levels (ค่า/สี/รูปแบบ/เปิดปิด) |
| ข่าวโลก | ข่าวเศรษฐกิจโลก (ทองคำ น้ำมัน สงคราม ดอกเบี้ย ดอลลาร์ การค้า จีน) **แปลไทย** แยกอ่านรายวัน เก็บย้อนหลัง 30 วัน พร้อมประเมินว่าหนุน/กดดันทอง |
| ข่าว | ปฏิทิน ForexFactory + วิเคราะห์ว่าแต่ละข่าว **หนุน BUY หรือ SELL ทอง** พร้อมฉากทัศน์ “ถ้า Actual สูง/ต่ำกว่า Forecast” และเตือนก่อนข่าวแรง |
| สัญญาณ | รวมคะแนนทุกปัจจัย → BUY แรง / BUY / รอ / SELL / SELL แรง พร้อม Entry · SL · TP (ATR + Order Block) เปิด/ปิดเส้นบนกราฟได้ |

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
│   ├── data/                binance.js (ราคา) · news.js (ForexFactory) · worldNews.js (ข่าวโลก)
│   ├── indicators/          movingAverages.js · oscillators.js (MACD/RSI/Stoch/ATR)
│   ├── smc/                 swings · structure (BOS/CHoCH/OB) · fvg · liquidity
│   ├── analysis/            newsImpact.js (ข่าว→BUY/SELL) · signal.js (รวมคะแนน)
│   ├── chart/               chartManager · smcOverlay (วาดโซน) · theme
│   ├── ui/                  toolbar · signalPanel · newsPanel · worldPanel · settingsPanel · pwa · mobileNav
│   └── vendor/              lightweight-charts 4.2.0 (Apache-2.0)
├── data/
│   ├── news/                snapshot ปฏิทิน ForexFactory
│   └── world-news/          ข่าวโลกแปลไทย ไฟล์ละ 1 วัน (YYYY-MM-DD.json) + index.json
├── scripts/
│   ├── calendar/            fetch-ff.mjs — ดึงปฏิทิน ForexFactory
│   └── world-news/          sources · rss · classify · translate · index — รวบรวม+แปลข่าวโลก
├── docs/                    เอกสารหลักการวิเคราะห์
└── .github/workflows/       deploy.yml
```

## แหล่งข้อมูล
- ราคา: Binance public API (PAXGUSDT / XAUTUSDT — โทเคนทองคำ 1 oz ราคาใกล้เคียง spot XAU/USD ต่างกันเล็กน้อย)
- ข่าว: ForexFactory calendar feed (`nfs.faireconomy.media`)
- ข่าวโลก: Google News, CNBC, BBC, FXStreet (RSS) แปลด้วย Google Translate อัตโนมัติ

### ทำไมราคาไม่เท่ากับ TradingView
XAUUSD บน TradingView มาจากโบรก/ผู้ให้ราคาแต่ละเจ้า (OANDA, FOREX.com ฯลฯ) ซึ่งต่างกันเองได้ $0.5–3
แอปนี้ใช้สัญญา Gold Perpetual ของ Binance ที่อ้างอิง spot XAU/USD จึงใกล้เคียงมาก แต่อาจต่างเล็กน้อยจากค่า funding/สเปรด
(PAXG/XAUT เป็นโทเคนในตลาดคริปโต มักแพงกว่า spot หลายดอลลาร์) — ใส่ส่วนต่างได้ที่ ตั้งค่า → ปรับราคาให้ตรงโบรก

> ⚠️ สัญญาณทั้งหมดคำนวณอัตโนมัติเพื่อประกอบการตัดสินใจ ไม่ใช่คำแนะนำการลงทุน
