// ตัวอ่าน RSS/Atom แบบเบาๆ (ไม่ต้องติดตั้ง dependency)

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

export function decode(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z#0-9]+);/gi, (m, e) => ENTITIES[e.toLowerCase()] ?? m);
}

export const stripHtml = (s = '') =>
  decode(decode(s))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1].trim() : '';
};

export function parseFeed(xml, sourceName) {
  const items = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks) {
    let title = stripHtml(tag(b, 'title'));
    let link = decode(tag(b, 'link'));
    if (!link) link = (b.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || '';
    const date = tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date');
    let summary = stripHtml(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content'));
    let source = stripHtml(tag(b, 'source')) || sourceName;

    // Google News: หัวข้อมีรูปแบบ "Headline - Publisher"
    if (/news\.google\.com/.test(link)) {
      const m = title.match(/^(.*)\s+-\s+([^-]+)$/);
      if (m) {
        title = m[1].trim();
        source = source === sourceName ? m[2].trim() : source;
      }
      summary = ''; // description เป็นแค่ลิงก์ซ้ำหัวข้อ
    }
    if (summary && summary.toLowerCase().startsWith(title.toLowerCase().slice(0, 40))) summary = '';
    if (summary.length > 320) summary = `${summary.slice(0, 317).replace(/\s+\S*$/, '')}…`;

    const t = new Date(date);
    if (!title || Number.isNaN(t.getTime())) continue;
    items.push({ title, link: link.trim(), summary, source, publishedAt: t.toISOString() });
  }
  return items;
}
