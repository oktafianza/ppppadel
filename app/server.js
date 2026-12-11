const express = require('express'), multer = require('multer');
const fs = require('fs'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const { ADMIN_USER = 'admin', ADMIN_PASSWORD = '' } = process.env;
if (ADMIN_PASSWORD.length < 10) { console.error('Isi ADMIN_PASSWORD (minimal 10 karakter) di file .env'); process.exit(1); }

fs.mkdirSync('/data/uploads', { recursive: true });
const db = new DatabaseSync('/data/padel.db');
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, title TEXT, date TEXT, place TEXT, link TEXT, note TEXT, done INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS matches(id INTEGER PRIMARY KEY, event_id INTEGER REFERENCES events ON DELETE CASCADE, a1 TEXT, a2 TEXT, b1 TEXT, b2 TEXT, sa INTEGER, sb INTEGER);
CREATE TABLE IF NOT EXISTS photos(id INTEGER PRIMARY KEY, event_id INTEGER REFERENCES events ON DELETE CASCADE, file TEXT);`);
db.exec('CREATE TABLE IF NOT EXISTS players(key TEXT PRIMARY KEY, url TEXT)');
for (const col of ['mode TEXT', 'roster TEXT']) try { db.exec('ALTER TABLE events ADD COLUMN ' + col); } catch {} // sudah ada
try { db.exec('ALTER TABLE players ADD COLUMN gender TEXT'); } catch {} // sudah ada
try { db.exec('ALTER TABLE players ADD COLUMN photo TEXT'); } catch {} // sudah ada
for (const q of ['events ADD COLUMN draw TEXT', 'matches ADD COLUMN slot INTEGER']) try { db.exec('ALTER TABLE ' + q); } catch {} // sudah ada
const all = (q, ...p) => db.prepare(q).all(...p);
const get = (q, ...p) => db.prepare(q).get(...p);
const run = (q, ...p) => db.prepare(q).run(...p);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const when = d => new Date(d + '+07:00').toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'full', timeStyle: 'short' }) + ' WIB';

const page = (title, body) => `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | PPPPadel</title>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&display=swap" rel="stylesheet">
<script>let t;try{t=localStorage.theme}catch{}document.documentElement.dataset.theme=t||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')</script>
<style>
:root{--ink:#0a1630;--court:#1550c4;--ball:#dcf536;--line:#d5dbe8;--bg:#fff;--link:#1550c4;color-scheme:light}
:root[data-theme=dark]{--ink:#edf1fb;--court:#103a8f;--line:#2b3658;--bg:#0a1020;--link:#8fb4ff;color-scheme:dark}
nav button{background:none;border:2px solid #fff;color:#fff;padding:4px 10px;font-size:.85rem}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:10px}
.tiles a{position:relative;aspect-ratio:1;overflow:hidden;background:#1550c4;color:#fff;text-decoration:none;display:flex;align-items:flex-end;padding:10px}
.tiles img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.tiles span{position:absolute;inset:0;background:linear-gradient(transparent 25%,#06102cf2)}
.tiles div{position:relative;line-height:1.3}.tiles b{display:block;font-size:1.25rem;font-stretch:75%}
*{box-sizing:border-box}body{margin:0;font:16px/1.55 Archivo,sans-serif;background:var(--bg);color:var(--ink)}
nav{display:flex;align-items:center;gap:22px;padding:14px max(20px,calc((100% - 820px)/2));background:var(--court);border-bottom:6px solid var(--ball)}
nav a{color:#fff;text-decoration:none;font-weight:600}nav a:first-child{margin-right:auto;font:900 italic 1.6rem Archivo,sans-serif;font-stretch:125%}
main{max-width:860px;margin:auto;padding:12px 20px 60px}
h1,h2{font-stretch:68%;font-weight:850;line-height:1;margin:32px 0 12px}h1{font-size:clamp(2.6rem,10vw,4.5rem)}h2{font-size:2rem}a{color:var(--link)}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th{font-size:.8rem;text-align:left;padding:8px;border-bottom:3px solid var(--ink)}td{padding:12px 8px;border-bottom:1px solid var(--line)}
.rank{background:var(--court);color:#fff;padding:0 16px 16px;margin-top:20px;border:3px solid #fff;outline:12px solid var(--court)}
.rank h1{padding:20px 0 14px;margin:0;border-bottom:3px solid #fff}.rank th{border-color:#fff}.rank td{border-color:#ffffff40}
.rank td:nth-child(1),.rank td:nth-child(2),.rank td:last-child{font-size:1.25rem;font-stretch:75%;font-weight:750}
.rank td:last-child{font-size:1.7rem;color:var(--ball);text-align:right}.rank th:last-child{text-align:right}
.rank tr:has([aria-label="Juara 1"]) td{background:var(--ball);color:#0a1630}
.event{display:flex;border:3px solid var(--ink);margin-bottom:18px}
.date{background:var(--ball);color:#0a1630;padding:18px;min-width:96px;text-align:center;font-weight:700}.date b{display:block;font-size:3.5rem;line-height:1;font-stretch:65%}
.info{padding:16px 20px}.info h3{margin:0;font-size:1.6rem;font-stretch:75%;line-height:1.15}
.btn,button{display:inline-block;background:var(--ink);color:var(--bg);border:0;border-radius:3px;padding:10px 18px;font:700 1rem Archivo,sans-serif;text-decoration:none;cursor:pointer}
input,textarea{display:block;width:100%;padding:10px;margin:4px 0 12px;font:inherit;background:var(--bg);color:var(--ink);border:2px solid var(--line);border-radius:3px}
.gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:4px}.gal img{width:100%;aspect-ratio:1;object-fit:cover}
form.inline{display:inline}form.inline button{background:#b3261e;color:#fff;padding:3px 10px}
@media(max-width:600px){.rank :is(th,td):nth-child(n+4):nth-child(-n+6){display:none}.rank :is(th,td){padding-left:4px;padding-right:4px}.event{flex-direction:column}.date b{display:inline;font-size:2rem;margin-right:6px}}
nav button.theme{display:grid;place-items:center;width:40px;height:40px;padding:0;border:0;border-radius:50%;background:#ffffff26}
.theme svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
.sun,[data-theme=dark] .moon{display:none}[data-theme=dark] .sun{display:block}
.rank{border-radius:18px}.event{border:0;border-radius:18px;overflow:hidden;box-shadow:0 0 0 2px var(--line)}
.btn,button{border-radius:99px}input,textarea{border-radius:12px}.gal img{border-radius:10px}
.tiles{grid-template-columns:repeat(2,1fr);gap:14px}
.tiles a{aspect-ratio:3/4;border-radius:18px;padding:14px}
.tiles a.next{background:var(--ball);color:#0a1630;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:8px}
.next .day{font-size:4rem;font-weight:850;font-stretch:65%;line-height:1}.next em{font-style:normal;font-weight:700;background:#0a1630;color:#fff;border-radius:99px;padding:6px 14px}
@media(min-width:600px){.tiles{grid-template-columns:repeat(3,1fr)}}
.tabs{display:flex;gap:8px;margin:14px 0}.tabs button{background:#ffffff26;color:#fff}
.tabs button[aria-pressed=true]{background:var(--ball);color:#0a1630}
.rank a{color:inherit;text-underline-offset:3px}select{display:block;width:100%;padding:10px;margin:4px 0 12px;font:inherit;border-radius:12px}
.rank.mini{font-size:.9rem}.mini h2{margin:0;padding:12px 0;font-size:1.5rem}
.mini td{padding-top:6px;padding-bottom:6px}.mini td:nth-child(1),.mini td:nth-child(2){font-size:1rem}.mini td:last-child{font-size:1.2rem}
#lb{width:100%;height:100%;max-width:100%;max-height:100%;padding:0;border:0;background:#000e}
#track{display:flex;height:100%;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}
#track img{flex:0 0 100%;min-width:0;height:100%;object-fit:contain;scroll-snap-align:center;scroll-snap-stop:always}
#lb button{position:absolute;width:44px;height:44px;padding:0;background:#ffffff30;color:#fff;font-size:1.5rem}
#lb .lb-x{top:14px;right:14px}#lb .lb-prev,#lb .lb-next{top:calc(50% - 22px)}#lb .lb-prev{left:10px}#lb .lb-next{right:10px}
.medal{display:block;width:26px;height:35px}.mini .medal{width:21px;height:28px}
.duo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.duo h2{margin:14px 0 6px;font-size:1.5rem}
.duo :is(th,td){padding-left:3px;padding-right:3px}.duo :is(th,td):nth-child(n+4):nth-child(-n+6){display:none}
.duo td:nth-child(2){overflow-wrap:anywhere;line-height:1.2}
@media(max-width:600px){.duo{gap:8px}.duo :is(th,td):nth-child(3),.duo :is(th,td):nth-child(7){display:none}
.duo td:nth-child(1),.duo td:nth-child(2){font-size:.95rem}.duo td:last-child{font-size:1.15rem}.duo .medal{width:18px;height:24px}}
.duo{align-items:start;margin-top:20px}.duo .rank{outline:0;margin:0;padding:0 8px 8px;min-width:0}
.g{display:flex;gap:8px;margin:0 0 18px}.g button,button.gb{background:var(--line);color:var(--ink);padding:6px 12px}
.g button[aria-pressed=true],button.gb[aria-pressed=true]{background:var(--ball);color:#0a1630}
@media(max-width:600px){.duo .rank{padding:0 5px 5px}.duo h2{font-size:1.15rem}}
.who{display:inline-flex;align-items:center;gap:6px;vertical-align:middle}
.av{display:inline-grid;place-items:center;flex:none;width:30px;height:30px;border-radius:50%;object-fit:cover;vertical-align:middle;background:#dcf536;color:#0a1630;font-weight:800;font-size:.85rem;box-shadow:0 0 0 2px #fff}
@media(max-width:600px){.duo .av{width:22px;height:22px;font-size:.7rem}.duo .who{gap:4px}}
.rounds .col{margin-bottom:12px}.bracket{display:flex;gap:18px;overflow-x:auto;padding-bottom:8px}.bracket .col{display:flex;flex-direction:column;justify-content:space-around;flex:1 0 210px}
.col h3{margin:6px 0;font-size:1.1rem}.mc{border:2px solid var(--line);border-radius:12px;padding:8px 12px;margin:6px 0}.mc div{display:flex;justify-content:space-between;gap:8px;padding:3px 0}
.mc form{display:flex;gap:6px;margin-top:6px}.mc input{width:64px;margin:0}
</style></head><body><nav><a href="/"><b>PPPPadel</b></a>${get('SELECT 1 FROM events WHERE done=0') ? '<a href="/daftar">Daftar main</a>' : ''}<button class="theme" type="button" aria-label="Ganti mode terang atau gelap" onclick="const r=document.documentElement,t=r.dataset.theme==='dark'?'light':'dark';r.dataset.theme=t;try{localStorage.theme=t}catch{}"><svg class="moon" viewBox="0 0 24 24"><path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/></svg><svg class="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/></svg></button></nav><main>${body}</main>
<dialog id="lb" aria-label="Galeri foto"><div id="track"></div>
<button type="button" class="lb-x" aria-label="Tutup" onclick="lb.close()">✕</button>
<button type="button" class="lb-prev" aria-label="Foto sebelumnya" onclick="slide(-1)">‹</button>
<button type="button" class="lb-next" aria-label="Foto berikutnya" onclick="slide(1)">›</button></dialog>
<script>
const lb = document.getElementById('lb'), track = document.getElementById('track');
const slide = d => track.scrollBy({ left: d * track.clientWidth, behavior: 'smooth' });
document.addEventListener('click', e => {
  const a = e.target.closest('.gal a');
  if (!a) return;
  e.preventDefault();
  const links = [...document.querySelectorAll('.gal a')];
  track.replaceChildren(...links.map(x => { const img = new Image(); img.loading = 'lazy'; img.src = x.href; img.alt = 'Dokumentasi'; return img; }));
  lb.showModal();
  track.scrollLeft = links.indexOf(a) * track.clientWidth;
});
lb.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); slide(e.key === 'ArrowLeft' ? -1 : 1); }
});
</script></body></html>`;

const profile = n => get('SELECT url FROM players WHERE key=?', n.toLowerCase())?.url || '';
const photoOf = n => get('SELECT photo FROM players WHERE key=?', n.toLowerCase())?.photo;
const avatar = n => photoOf(n) ? `<img class="av" src="/uploads/${photoOf(n)}" alt="">` : `<span class="av" aria-hidden="true">${esc([...n][0].toUpperCase())}</span>`;
const linked = names => names.split(' / ').map(n => `<span class="who">${avatar(n)}` + (profile(n) ? `<a href="${esc(profile(n))}" target="_blank" rel="noopener">${esc(n)}</a>` : esc(n)) + '</span>').join(' / ');
const roster = e => JSON.parse(e?.roster || '[]');
const rerank = list => {
  list.forEach((p, i) => { const q = list[i - 1]; p.r = q && q.pts === p.pts && q.diff === p.diff ? q.r : i; });
  return list;
};
const gender = n => get('SELECT gender FROM players WHERE key=?', n.toLowerCase())?.gender || '';
const savePlayer = (n, url, g) => run('INSERT INTO players(key,url,gender) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET url=COALESCE(excluded.url,url), gender=COALESCE(excluded.gender,gender)', n.toLowerCase(), url, g);
const genderPick = g => `<span class="g"><input type="hidden" name="pg" value="${g}">${[['W', '♀ Wanita'], ['P', '♂ Pria']].map(([v, l]) => `<button type="button" aria-pressed="${g === v}" onclick="const s=this.parentNode;s.firstElementChild.value='${v}';for(const b of s.querySelectorAll('button'))b.setAttribute('aria-pressed',b===this)">${l}</button>`).join('')}</span>`;
function board(team, eventId) {
  const P = new Map();
  for (const m of all(team ? "SELECT m.* FROM matches m JOIN events e ON e.id=m.event_id WHERE e.mode IS NOT 'americano'" : 'SELECT * FROM matches').filter(m => !eventId || m.event_id === eventId))
    for (const [names, f, a] of [[[m.a1, m.a2], m.sa, m.sb], [[m.b1, m.b2], m.sb, m.sa]])
      for (const n of team ? [[...names].sort((x, y) => x.toLowerCase().localeCompare(y.toLowerCase())).join(' / ')] : names) {
        const k = n.toLowerCase();
        const p = P.get(k) || { n, main: 0, w: 0, d: 0, l: 0, diff: 0, pts: 0 };
        p.main++; p.diff += f - a;
        if (f > a) { p.w++; p.pts += 3; } else if (f === a) { p.d++; p.pts++; } else p.l++;
        P.set(k, p);
      }
  const sorted = [...P.values()].sort((x, y) => y.pts - x.pts || y.diff - x.diff || x.n.localeCompare(y.n));
  // poin dan selisih sama = peringkat sama (1, 1, 3)
  return rerank(sorted);
}
const table = (head, rows) => `<div class="scroll"><table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
const del = (url, label = 'Hapus') => `<form class="inline" method="post" action="${url}" onsubmit="return confirm('Yakin hapus?')"><button>${label}</button></form>`;
const matches = (id, admin) => table(['Tim A', 'Skor', 'Tim B', ...(admin ? [''] : [])],
  all('SELECT * FROM matches WHERE event_id=?', id).map(m => [`${esc(m.a1)} / ${esc(m.a2)}`, `<b>${m.sa} - ${m.sb}</b>`, `${esc(m.b1)} / ${esc(m.b2)}`, ...(admin ? [del(`/admin/match/${m.id}/delete`)] : [])]));
const gallery = (id, admin) => `<div class="gal">${all('SELECT * FROM photos WHERE event_id=?', id).map(p => `<div><a href="/uploads/${p.file}"><img loading="lazy" src="/uploads/${p.file}" alt="Dokumentasi"></a>${admin ? del(`/admin/photo/${p.id}/delete`) : ''}</div>`).join('')}</div>`;

const app = express();
app.set('trust proxy', 1);
app.use(express.urlencoded({ extended: false }));
app.use('/uploads', express.static('/data/uploads'));

const medal = i => i > 2 ? i + 1 : `<svg class="medal" viewBox="0 0 24 32" role="img" aria-label="Juara ${i + 1}"><path d="M3 0h7l5 14H8z" fill="#d93a3a"/><path d="M21 0h-7L9 14h7z" fill="#2f6fe0"/><circle cx="12" cy="21" r="10" fill="${['#ffc61a', '#cfd6e0', '#cd7f32'][i]}" stroke="${['#a87900', '#7d8798', '#7a4617'][i]}" stroke-width="1.5"/><text x="12" y="25.5" text-anchor="middle" font-size="13" font-weight="800" fill="#1b1b1b">${i + 1}</text></svg>`;
const genderCard = (g, title) => {
  const rows = rerank(board().filter(p => gender(p.n) === g));
  return `<section class="rank"><h2>${title}</h2>${rows.length ? table(['#', 'Pemain', 'Main', 'M', 'S', 'K', 'Selisih', 'Poin'], rows.map(p => [medal(p.r), linked(p.n), p.main, p.w, p.d, p.l, p.diff, p.pts])) : '<p>Belum ada skor.</p>'}</section>`;
};
const ranking = () => `<div class="duo">${genderCard('W', 'Woman Leaderboard')}${genderCard('P', 'Man Leaderboard')}</div>
<p>Menang 3 poin, seri 1. Poin sama diurutkan dari selisih skor.</p>`;
const upcoming = () => all('SELECT * FROM events WHERE done=0 ORDER BY date');
const part = (d, o) => new Date(d + '+07:00').toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', ...o });
const court = e => `<section class="event"><div class="date"><b>${part(e.date, { day: 'numeric' })}</b>${part(e.date, { month: 'long' })}</div><div class="info"><h3>${esc(e.title)}</h3><p><b>${when(e.date)}</b><br>${esc(e.place)}</p><p style="white-space:pre-line">${esc(e.note)}</p>${/^https?:\/\//.test(e.link) ? `<a class="btn" href="${esc(e.link)}">Daftar di Reclub</a>` : ''}</div></section>`;
const empty = '<p>Jadwal belum diumumkan. Cek lagi sebentar lagi.</p>';

const history = () => {
  const items = all('SELECT *, (SELECT file FROM photos WHERE event_id=events.id ORDER BY id LIMIT 1) AS thumb FROM events WHERE done=1 ORDER BY date DESC');
  return items.length ? `<div class="tiles">${items.map(e => `<a href="/history/${e.id}">${e.thumb ? `<img loading="lazy" src="/uploads/${e.thumb}" alt="">` : ''}<span></span><div><b>${esc(e.title)}</b>${part(e.date, { dateStyle: 'medium' })}</div></a>`).join('')}</div>` : '<p>Belum ada permainan yang selesai.</p>';
};

const nextCard = e => `<div class="tiles"><a class="next" href="/daftar"><div><span class="day">${part(e.date, { day: 'numeric' })}</span><br>${part(e.date, { month: 'long' })}</div><div><b>${esc(e.title)}</b><br>${part(e.date, { weekday: 'long' })}, ${part(e.date, { hour: '2-digit', minute: '2-digit' })} WIB<br>${esc(e.place)}</div><em>Daftar main</em></a></div>`;

app.get('/', (req, res) => {
  const [next] = upcoming();
  res.send(page('Beranda', ranking() + '<h2>Jadwal permainan selanjutnya</h2>' + (next ? nextCard(next) : empty) + '<h2>History permainan</h2>' + history()));
});
app.get('/daftar', (req, res) => res.send(page('Daftar main', '<h1>Daftar main</h1>' + (upcoming().map(e => court(e) + drawView(e)).join('') || empty))));
app.get('/leaderboard', (req, res) => res.redirect('/'));
app.get('/history', (req, res) => res.redirect('/'));
const eventRank = e => {
  const team = e.mode !== 'americano', rows = board(team, e.id);
  return rows.length ? `<section class="rank mini"><h2>Leaderboard game ini</h2>${table(['#', team ? 'Tim' : 'Pemain', 'Main', 'M', 'S', 'K', 'Selisih', 'Poin'], rows.map((p, i) => [medal(p.r), linked(p.n), p.main, p.w, p.d, p.l, p.diff, p.pts]))}</section>` : '';
};
app.get('/history/:id', (req, res) => {
  const e = get('SELECT * FROM events WHERE id=?', req.params.id);
  if (!e) return res.sendStatus(404);
  res.send(page(e.title, `<p><a href="/">Kembali ke beranda</a></p><h1>${esc(e.title)}</h1><p>${when(e.date)}, ${esc(e.place)}</p>${eventRank(e)}${drawView(e)}<h2>Skor</h2>${matches(e.id)}<h2>Galeri</h2>${gallery(e.id)}`));
});

// ---------- Admin ----------
const admin = express.Router(), fails = new Map();
setInterval(() => fails.clear(), 15 * 60e3);
const hash = s => crypto.createHash('sha256').update(s).digest();
admin.use((req, res, next) => {
  if ((fails.get(req.ip) || 0) >= 10) return res.status(429).send('Terlalu banyak percobaan. Coba 15 menit lagi.');
  const auth = req.headers.authorization || '';
  const given = Buffer.from(auth.split(' ')[1] || '', 'base64').toString();
  if (!crypto.timingSafeEqual(hash(given), hash(`${ADMIN_USER}:${ADMIN_PASSWORD}`))) {
    if (auth) fails.set(req.ip, (fails.get(req.ip) || 0) + 1);
    return res.set('WWW-Authenticate', 'Basic realm="Admin"').sendStatus(401);
  }
  // tolak form kiriman dari situs lain
  if (req.method === 'POST' && req.headers.origin !== `https://${req.headers.host}`) return res.sendStatus(403);
  next();
});
const playerRow = n => `<div><b></b><input name="pn" placeholder="Nama player" value="${esc(n)}"><input type="url" name="pu" placeholder="Link profil Reclub" value="${esc(n ? profile(n) : '')}">${genderPick(n ? gender(n) : '')}</div>`;
const eventForm = (url, e = {}) => `<form method="post" action="${url}">
<label>Nama event<input name="title" required value="${esc(e.title)}"></label>
<label>Tanggal & jam (WIB)<input type="datetime-local" name="date" required value="${esc(e.date)}"></label>
<label>Lokasi<input name="place" required value="${esc(e.place)}"></label>
<label>Link Reclub game (tempat player daftar)<input type="url" name="link" value="${esc(e.link)}"></label>
<label>Catatan<textarea name="note">${esc(e.note)}</textarea></label>
<label>Mode main<select name="mode" id="mode" onchange="relabel()"><option value="fix">Fix partner</option><option value="americano"${e.mode === 'americano' ? ' selected' : ''}>Americano (single player)</option></select></label>
<div id="rows">${roster(e).map(n => playerRow(n)).join('')}</div>
<template id="tpl">${playerRow('')}</template>
<p><button type="button" onclick="addRows()">+ Tambah</button></p><button>Simpan event</button></form>
<script>
const rows = document.getElementById('rows'), fix = () => document.getElementById('mode').value === 'fix';
const add = () => rows.append(document.getElementById('tpl').content.cloneNode(true));
function relabel() {
  if (fix() && rows.children.length % 2) add();
  [...rows.children].forEach((r, i) => r.querySelector('b').textContent = fix() ? 'Tim ' + (Math.floor(i / 2) + 1) + ', pemain ' + (i % 2 + 1) : 'Pemain ' + (i + 1));
}
function addRows() { add(); if (fix() && rows.children.length % 2) add(); relabel(); }
relabel();
</script>`;
const fields = b => {
  const urls = [b.pu ?? []].flat();
  let names = [b.pn ?? []].flat().map(n => n.replaceAll('/', '-').trim());
  names.forEach((n, i) => {
    const url = /^https?:\/\//.test(urls[i]) ? urls[i].trim() : null, g = [b.pg ?? []].flat()[i];
    if (n) savePlayer(n, url, g === 'W' || g === 'P' ? g : null);
  });
  const mode = b.mode === 'americano' ? 'americano' : 'fix';
  // fix partner: buang tim yang kosong total, pasangan tetap berurutan
  names = mode === 'fix' ? names.filter((n, i) => n || names[i ^ 1]) : names.filter(Boolean);
  return [...['title', 'date', 'place', 'link', 'note'].map(k => String(b[k] || '').trim()), mode, JSON.stringify(names)];
};

admin.get('/players', (req, res) => res.send(page('Pemain', '<p><a href="/admin">Kembali ke admin</a></p><h1>Data pemain</h1>' +
  table(['Pemain', 'Kelamin', 'Foto'], allPlayers().map(p => [avatar(p.n) + ' ' + esc(p.n),
    `<form method="post" action="/admin/players">${['W', 'P'].map(v => `<button class="gb" name="g" value="${v}" aria-pressed="${gender(p.n) === v}">${v === 'W' ? '♀ Wanita' : '♂ Pria'}</button>`).join(' ')}<input type="hidden" name="n" value="${esc(p.n)}"></form>`,
    `<form method="post" action="/admin/players/photo" enctype="multipart/form-data"><input type="hidden" name="n" value="${esc(p.n)}"><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" aria-label="Foto ${esc(p.n)}" onchange="shrink(this)"></form>`])) + shrinkScript)));
// nama dari skor dan dari daftar player event, tanpa duplikat
const allPlayers = () => [...new Map([...all('SELECT roster FROM events').flatMap(roster).filter(Boolean), ...board().map(p => p.n)].map(n => [n.toLowerCase(), { n }])).values()].sort((a, b) => a.n.localeCompare(b.n));
// foto dipotong persegi dan diperkecil di browser sebelum diupload
const shrinkScript = `<script>
async function shrink(input) {
  try {
    const img = await createImageBitmap(input.files[0]), side = Math.min(img.width, img.height), c = document.createElement('canvas');
    c.width = c.height = 256;
    c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
    const blob = await new Promise(done => c.toBlob(done, 'image/jpeg', 0.85)), data = new DataTransfer();
    data.items.add(new File([blob], 'foto.jpg', { type: 'image/jpeg' }));
    input.files = data.files;
  } catch {}
  input.form.submit();
}
</script>`;
admin.post('/players', (req, res) => {
  if (req.body.n && ['W', 'P'].includes(req.body.g)) savePlayer(String(req.body.n), null, req.body.g);
  res.redirect('/admin/players');
});
admin.get('/', (req, res) => res.send(page('Admin', '<h1>Admin</h1><p><a href="/admin/players">Atur kelamin dan foto pemain</a></p><h2>Event baru</h2>' + eventForm('/admin/event') + '<h2>Semua event</h2>' +
  all('SELECT * FROM events ORDER BY date DESC').map(e => `<p><a href="/admin/event/${e.id}">${esc(e.title)}</a> (${when(e.date)}) ${e.done ? 'selesai' : 'akan datang'}</p>`).join(''))));
admin.post('/event', (req, res) => { run('INSERT INTO events(title,date,place,link,note,mode,roster) VALUES(?,?,?,?,?,?,?)', ...fields(req.body)); res.redirect('/admin'); });
admin.get('/event/:id', (req, res) => {
  const e = get('SELECT * FROM events WHERE id=?', req.params.id);
  if (!e) return res.sendStatus(404);
  const u = `/admin/event/${e.id}`;
  res.send(page(e.title, `<p><a href="/admin">Kembali ke admin</a></p><h1>${esc(e.title)}</h1>
<form method="post" action="${u}/done"><button>${e.done ? 'Kembalikan ke jadwal' : 'Tandai selesai'}</button></form>
${drawSection(e)}<h2>Input skor manual</h2><form method="post" action="${u}/match">
${pick(e)}
<label>Skor tim A<input type="number" min="0" name="sa" required></label><label>Skor tim B<input type="number" min="0" name="sb" required></label><button>Simpan skor</button></form>
${matches(e.id, true)}
<h2>Upload dokumentasi</h2><form method="post" action="${u}/photo" enctype="multipart/form-data"><input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required><button>Upload foto</button></form>
${gallery(e.id, true)}<h2>Ubah event</h2>${eventForm(u, e)}<p>${del(u + '/delete', 'Hapus event ini')}</p>`));
});
const teams = e => roster(e).reduce((t, n, i, a) => (i % 2 === 0 && n && a[i + 1] ? [...t, [n, a[i + 1]]] : t), []);
function pick(e) {
  if (e.mode === 'fix') {
    const options = teams(e).map((t, i) => `<option value="${i}">${esc(t.join(' / '))}</option>`).join('');
    return options ? ['ta', 'tb'].map((n, i) => `<label>Tim ${'AB'[i]}<select name="${n}" required><option value="">Pilih tim</option>${options}</select></label>`).join('')
      : '<p>Isi dulu daftar tim di bagian Ubah event.</p>';
  }
  const names = new Set([...roster(e), ...board().map(p => p.n)]);
  return `<datalist id="pl">${[...names].map(n => `<option value="${esc(n)}">`).join('')}</datalist>` +
    [['a1', 'Tim A, pemain 1'], ['a2', 'Tim A, pemain 2'], ['b1', 'Tim B, pemain 1'], ['b2', 'Tim B, pemain 2']].map(([n, l]) => `<label>${l}<input name="${n}" list="pl" required></label>`).join('');
}
const back = (req, res) => res.redirect(`/admin/event/${req.params.id}`);
admin.post('/event/:id', (req, res) => { run('UPDATE events SET title=?,date=?,place=?,link=?,note=?,mode=?,roster=? WHERE id=?', ...fields(req.body), req.params.id); back(req, res); });
admin.post('/event/:id/done', (req, res) => { run('UPDATE events SET done=1-done WHERE id=?', req.params.id); back(req, res); });
admin.post('/event/:id/match', (req, res) => {
  if (req.body.ta !== undefined) {
    const list = teams(get('SELECT * FROM events WHERE id=?', req.params.id));
    [req.body.a1, req.body.a2] = list[req.body.ta] || [];
    [req.body.b1, req.body.b2] = list[req.body.tb] || [];
  }
  const names = ['a1', 'a2', 'b1', 'b2'].map(k => String(req.body[k] || '').trim());
  const scores = [Number(req.body.sa), Number(req.body.sb)];
  if (names.some(n => !n) || new Set(names.map(n => n.toLowerCase())).size < 4 || scores.some(s => !Number.isInteger(s) || s < 0))
    return res.status(400).send('Isi 4 pemain berbeda dan skor yang benar. Tekan Back.');
  run('INSERT INTO matches(event_id,a1,a2,b1,b2,sa,sb) VALUES(?,?,?,?,?,?,?)', req.params.id, ...names, ...scores);
  back(req, res);
});
const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const upload = multer({
  storage: multer.diskStorage({ destination: '/data/uploads', filename: (r, f, cb) => cb(null, crypto.randomUUID() + ext[f.mimetype]) }),
  fileFilter: (r, f, cb) => cb(null, Object.hasOwn(ext, f.mimetype)),
  limits: { fileSize: 15e6, files: 30 }
});
admin.post('/event/:id/photo', upload.array('photos'), (req, res) => {
  for (const f of req.files) run('INSERT INTO photos(event_id,file) VALUES(?,?)', req.params.id, f.filename);
  back(req, res);
});
admin.post('/players/photo', upload.single('photo'), (req, res) => {
  const n = String(req.body.n || '').trim();
  if (n && req.file) {
    const old = photoOf(n);
    savePlayer(n, null, null);
    run('UPDATE players SET photo=? WHERE key=?', req.file.filename, n.toLowerCase());
    if (old) fs.rmSync('/data/uploads/' + old, { force: true });
  }
  res.redirect('/admin/players');
});
const unlink = rows => rows.forEach(p => fs.rmSync('/data/uploads/' + p.file, { force: true }));
admin.post('/event/:id/delete', (req, res) => { unlink(all('SELECT file FROM photos WHERE event_id=?', req.params.id)); run('DELETE FROM events WHERE id=?', req.params.id); res.redirect('/admin'); });
for (const [name, tbl] of [['match', 'matches'], ['photo', 'photos']])
  admin.post(`/${name}/:id/delete`, (req, res) => {
    const row = get(`SELECT * FROM ${tbl} WHERE id=?`, req.params.id);
    if (!row) return res.sendStatus(404);
    if (row.file) unlink([row]);
    run(`DELETE FROM ${tbl} WHERE id=?`, row.id);
    res.redirect(`/admin/event/${row.event_id}`);
  });
// ---------- Generator pertandingan ----------
// metode lingkaran: setiap peserta bertemu setiap peserta lain tepat sekali
function circle(n) {
  const ids = [...Array(n).keys()];
  if (n % 2) ids.push(-1);
  return Array.from({ length: ids.length - 1 }, () => {
    const pairs = ids.slice(0, ids.length / 2).map((x, i) => [x, ids[ids.length - 1 - i]]).filter(p => !p.includes(-1));
    ids.splice(1, 0, ids.pop());
    return pairs;
  });
}
function build(format, mode, n, courts) {
  const team = i => mode === 'fix' ? [2 * i, 2 * i + 1] : [i];
  const list = [], add = (a, b, r = '') => list.push({ a, b, r });
  if (format === 'cup') {
    let order = [0], size = 2 ** Math.ceil(Math.log2(n));
    while (order.length < size) order = order.flatMap(x => [x, order.length * 2 - 1 - x]);
    let sides = order.map(i => i < n ? { p: team(i) } : null); // bye untuk unggulan atas
    while (sides.length > 1) {
      const left = sides.length, label = { 2: 'Final', 4: 'Semifinal', 8: 'Perempat final' }[left] || `Babak ${left} besar`, next = [];
      for (let i = 0; i < left; i += 2) {
        const [a, b] = [sides[i], sides[i + 1]];
        if (a && b) { add(a, b, label); next.push({ w: list.length - 1 }); } else next.push(a || b);
      }
      sides = next;
    }
  } else if (mode === 'fix') {
    circle(n).flat().forEach(([x, y]) => add({ p: team(x) }, { p: team(y) }));
  } else {
    // Americano: pasangan berganti, lawan dipilih yang paling jarang ditemui
    const met = {}, key = (x, y) => Math.min(x, y) + '-' + Math.max(x, y), spare = [];
    const cost = (x, y) => x.reduce((t, i) => t + y.reduce((u, j) => u + (met[key(i, j)] || 0), 0), 0);
    const match = (x, pool) => {
      const best = pool.filter(y => !y.some(i => x.includes(i))).sort((y, z) => cost(x, y) - cost(x, z))[0];
      if (!best) return false;
      pool.splice(pool.indexOf(best), 1);
      x.forEach(i => best.forEach(j => { met[key(i, j)] = (met[key(i, j)] || 0) + 1; }));
      add({ p: x }, { p: best });
      return true;
    };
    for (const pool of circle(n)) {
      while (pool.length > 1) match(pool.shift(), pool);
      spare.push(...pool);
    }
    while (spare.length > 1) match(spare.shift(), spare);
  }
  // bagi ke sesi dan court tanpa pemain bentrok
  let pending = [...list], time = 0;
  while (pending.length) {
    const used = new Set(), round = pending[0].r;
    let court = 0; time++;
    for (const m of pending) {
      const who = [...(m.a.p || []), ...(m.b.p || [])];
      if (court < courts && m.r === round && !who.some(i => used.has(i))) { who.forEach(i => used.add(i)); m.time = time; m.court = ++court; }
    }
    pending = pending.filter(m => !m.time);
  }
  return { format, mode, n, courts, list };
}
const modeOf = e => e.mode === 'americano' ? 'americano' : 'fix';
const drawOf = e => { const d = JSON.parse(e.draw || 'null'); return d && d.mode === modeOf(e) ? d : null; };
const scoreOf = (e, k) => get('SELECT * FROM matches WHERE event_id=? AND slot=?', e.id, k);
function playersOf(e, d, side) {
  if (side.p) return side.p;
  const row = scoreOf(e, side.w);
  return row ? playersOf(e, d, row.sa > row.sb ? d.list[side.w].a : d.list[side.w].b) : null;
}
function drawView(e, admin) {
  const d = drawOf(e);
  if (!d) return '';
  const names = roster(e);
  const label = side => {
    const ids = playersOf(e, d, side);
    if (!ids) return `Pemenang M${side.w + 1}`;
    if (ids.every(i => names[i])) return ids.map(i => esc(names[i])).join(' / ');
    return d.mode === 'fix' ? `Tim ${ids[0] / 2 + 1}` : ids.map(i => esc(names[i] || `Pemain ${i + 1}`)).join(' / ');
  };
  const card = (m, k) => {
    const row = scoreOf(e, k);
    const ready = [m.a, m.b].every(x => playersOf(e, d, x)?.every(i => names[i]));
    return `<div class="mc"><small>M${k + 1}, sesi ${m.time}, court ${m.court}</small><div>${label(m.a)}<b>${row ? row.sa : ''}</b></div><div>${label(m.b)}<b>${row ? row.sb : ''}</b></div>` +
      (admin && !row && ready ? `<form method="post" action="/admin/event/${e.id}/slot/${k}"><input type="number" min="0" name="sa" aria-label="Skor atas" required><input type="number" min="0" name="sb" aria-label="Skor bawah" required><button>Simpan</button></form>` : '') + '</div>';
  };
  const groups = {};
  d.list.forEach((m, k) => (groups[m.r || `Sesi ${m.time}`] ||= []).push(card(m, k)));
  return `<h2>${d.format === 'cup' ? 'Bagan cup' : 'Jadwal round robin'}</h2><div class="${d.format === 'cup' ? 'bracket' : 'rounds'}">${Object.entries(groups).map(([t, cards]) => `<div class="col"><h3>${t}</h3>${cards.join('')}</div>`).join('')}</div>`;
}
function drawSection(e) {
  const d = drawOf(e), fixed = modeOf(e) === 'fix';
  const count = d?.n || (fixed ? roster(e).length / 2 : roster(e).length) || 4;
  return `<h2>Generate pertandingan</h2><form method="post" action="/admin/event/${e.id}/draw">
<label>Jumlah ${fixed ? 'tim' : 'pemain'}<input type="number" name="n" min="${fixed ? 2 : 4}" max="32" value="${Math.floor(count)}" required></label>
<label>Jumlah court<input type="number" name="courts" min="1" max="10" value="${d?.courts || 1}" required></label>
<label>Format<select name="format"><option value="rr">Round robin</option>${fixed ? `<option value="cup"${d?.format === 'cup' ? ' selected' : ''}>Cup (bagan gugur)</option>` : ''}</select></label>
<button>Generate</button></form>${drawView(e, true)}`;
}
admin.post('/event/:id/draw', (req, res) => {
  const e = get('SELECT * FROM events WHERE id=?', req.params.id);
  if (!e) return res.sendStatus(404);
  if (get('SELECT 1 FROM matches WHERE event_id=? AND slot IS NOT NULL', e.id)) return res.status(400).send('Sudah ada skor dari jadwal ini. Hapus dulu skornya sebelum generate ulang. Tekan Back.');
  const mode = modeOf(e), n = Number(req.body.n), courts = Number(req.body.courts), format = req.body.format === 'cup' && mode === 'fix' ? 'cup' : 'rr';
  if (!Number.isInteger(n) || n < (mode === 'fix' ? 2 : 4) || n > 32 || !Number.isInteger(courts) || courts < 1 || courts > 10) return res.status(400).send('Jumlah tidak valid. Tekan Back.');
  run('UPDATE events SET draw=? WHERE id=?', JSON.stringify(build(format, mode, n, courts)), e.id);
  back(req, res);
});
admin.post('/event/:id/slot/:k', (req, res) => {
  const e = get('SELECT * FROM events WHERE id=?', req.params.id), d = e && drawOf(e), k = Number(req.params.k), m = d?.list[k];
  if (!m) return res.sendStatus(404);
  const sa = Number(req.body.sa), sb = Number(req.body.sb), names = roster(e);
  const sides = [m.a, m.b].map(x => playersOf(e, d, x)?.map(i => names[i]));
  if (sides.some(x => !x || x.some(n => !n)) || ![sa, sb].every(v => Number.isInteger(v) && v >= 0) || (d.format === 'cup' && sa === sb) || scoreOf(e, k))
    return res.status(400).send('Skor tidak bisa disimpan. Cup tidak boleh seri. Tekan Back.');
  run('INSERT INTO matches(event_id,a1,a2,b1,b2,sa,sb,slot) VALUES(?,?,?,?,?,?,?,?)', e.id, ...sides.flat(), sa, sb, k);
  back(req, res);
});
app.use('/admin', admin);
app.listen(3000, () => console.log('Jalan di port 3000'));
