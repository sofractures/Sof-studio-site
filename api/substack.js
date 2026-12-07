/* the writing branch, kept up to date: the newest posts from soundoffractures.substack.com.
   Vercel runs this on the server (Substack doesn't let a browser read it directly) and keeps
   the answer for an hour, so the site asks Substack at most once an hour, whoever visits. */

const PUB = 'https://soundoffractures.substack.com';
const LIMIT = 12;

/* a cover image, resized by Substack's own image service to the size the site's cards use */
const card = src => src
  ? 'https://substackcdn.com/image/fetch/w_600,h_338,c_fill,f_auto,q_auto:good,fl_progressive:steep,g_auto/' + encodeURIComponent(src)
  : null;

async function fromArchive() {
  const r = await fetch(`${PUB}/api/v1/archive?sort=new&search=&offset=0&limit=${LIMIT}`,
    { headers: { 'accept': 'application/json', 'user-agent': 'soundoffractures.com (writing branch)' } });
  if (!r.ok) throw new Error('archive ' + r.status);
  const list = await r.json();
  if (!Array.isArray(list)) throw new Error('archive shape');
  return list
    .filter(p => p && p.canonical_url && (p.type === 'newsletter' || p.type === 'podcast'))
    .map(p => ({ title: p.title || '', subtitle: p.subtitle || '', url: p.canonical_url,
                 date: p.post_date || null, img: card(p.cover_image) }));
}

/* the plain feed, if the archive ever changes shape */
async function fromFeed() {
  const r = await fetch(`${PUB}/feed`, { headers: { 'user-agent': 'soundoffractures.com (writing branch)' } });
  if (!r.ok) throw new Error('feed ' + r.status);
  const xml = await r.text();
  const pick = (s, tag) => {
    const m = s.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
    return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim() : '';
  };
  return (xml.match(/<item>[\s\S]*?<\/item>/g) || []).slice(0, LIMIT).map(it => {
    const enc = it.match(/<enclosure[^>]*url="([^"]+)"/);
    return { title: pick(it, 'title'), subtitle: pick(it, 'description'), url: pick(it, 'link'),
             date: pick(it, 'pubDate') || null, img: card(enc && enc[1]) };
  });
}

module.exports = async (req, res) => {
  let posts = [];
  try { posts = await fromArchive(); }
  catch (e) { try { posts = await fromFeed(); } catch (e2) { posts = []; } }
  /* only links to the publication itself go out */
  posts = posts.filter(p => typeof p.url === 'string' && p.url.startsWith(PUB + '/p/') && p.title);
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', posts.length
    ? 'public, s-maxage=3600, stale-while-revalidate=86400'
    : 'public, s-maxage=300');
  res.status(posts.length ? 200 : 502).send(JSON.stringify({ posts }));
};
