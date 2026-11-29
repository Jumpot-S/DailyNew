// แหล่งข่าว RSS (ฟรี ไม่ต้องใช้ key) — เน้นข่าวที่กระทบทองคำ/ตลาดโลก
const gnews = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:1d`)}&hl=en-US&gl=US&ceid=US:en`;

export const SOURCES = [
  // Google News: ค้นตามหัวข้อ (รวมหลายสำนักข่าว)
  { name: 'Google News', url: gnews('gold price OR bullion'), hint: 'gold' },
  { name: 'Google News', url: gnews('oil prices OR crude OR OPEC'), hint: 'oil' },
  { name: 'Google News', url: gnews('war OR missile OR military strike OR sanctions OR ceasefire'), hint: 'geo' },
  { name: 'Google News', url: gnews('Federal Reserve OR Powell OR interest rates'), hint: 'fed' },
  { name: 'Google News', url: gnews('inflation OR CPI OR recession OR jobs report'), hint: 'economy' },
  { name: 'Google News', url: gnews('US dollar OR Treasury yields'), hint: 'usd' },
  { name: 'Google News', url: gnews('tariffs OR trade war OR China economy'), hint: 'trade' },
  // สำนักข่าวโดยตรง
  { name: 'CNBC', url: 'https://www.cnbc.com/id/20910258/device/rss/rss.html' }, // Economy
  { name: 'CNBC', url: 'https://www.cnbc.com/id/100727362/device/rss/rss.html' }, // World
  { name: 'CNBC', url: 'https://www.cnbc.com/id/10000664/device/rss/rss.html' }, // Finance
  { name: 'BBC', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
  { name: 'BBC', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { name: 'FXStreet', url: 'https://www.fxstreet.com/rss/news' },
];
