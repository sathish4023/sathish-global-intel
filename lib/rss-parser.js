/**
 * Zero-dependency RSS 2.0 & Atom XML parser for Vercel serverless functions.
 * Handles CDATA sections, numeric/named HTML entities, media thumbnails, and malformed feeds safely.
 */

function decodeEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function extractAttr(block, tagName, attrName) {
  const re = new RegExp(`<${tagName}[^>]*\\s${attrName}=["']([^"']+)["'][^>]*>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

export function parseFeedXml(xmlText, { maxItems = 12 } = {}) {
  if (!xmlText || typeof xmlText !== 'string') return [];

  const isAtom = /<feed[\s>]/i.test(xmlText) && !/<rss[\s>]/i.test(xmlText);
  const blockRegex = isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi;
  const blocks = xmlText.match(blockRegex) || [];

  const entries = [];
  for (const block of blocks.slice(0, maxItems)) {
    const title = decodeEntities(extractTag(block, 'title'));
    if (!title) continue;

    let link = '';
    if (isAtom) {
      link = extractAttr(block, 'link', 'href') || decodeEntities(extractTag(block, 'link'));
    } else {
      link = decodeEntities(extractTag(block, 'link')) || decodeEntities(extractTag(block, 'guid'));
    }

    const rawDesc =
      extractTag(block, 'description') ||
      extractTag(block, 'summary') ||
      extractTag(block, 'content:encoded') ||
      extractTag(block, 'content');
    const summary = decodeEntities(rawDesc).slice(0, 320);

    const rawDate =
      extractTag(block, 'pubDate') ||
      extractTag(block, 'published') ||
      extractTag(block, 'updated') ||
      extractTag(block, 'dc:date');
    const parsedDate = rawDate ? new Date(decodeEntities(rawDate)) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();

    const imageUrl =
      extractAttr(block, 'media:content', 'url') ||
      extractAttr(block, 'media:thumbnail', 'url') ||
      extractAttr(block, 'enclosure', 'url') ||
      null;

    const guid = decodeEntities(extractTag(block, 'guid') || extractTag(block, 'id')) || link || title;

    entries.push({
      guid,
      title,
      summary,
      url: link || '',
      publishedAt,
      imageUrl
    });
  }

  return entries;
}
