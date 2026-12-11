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
const all = (q, ...p) => db.prepare(q).all(...p);
const get = (q, ...p) => db.prepare(q).get(...p);
const run = (q, ...p) => db.prepare(q).run(...p);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const when = d => new Date(d + '+07:00').toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'full', timeStyle: 'short' }) + ' WIB';

const page = (title, body) => `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | PPPPadel</title>
<link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;600&family=Barlow+Condensed:wght@700&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;font:16px/1.5 Barlow,sans-serif;background:#f3f6fc;color:#0c1b45}
nav{display:flex;flex-wrap:wrap;gap:18px;padding:14px 20px;background:#0c1b45}nav a{color:#fff;text-decoration:none}
main{max-width:820px;margin:auto;padding:20px}h1,h2{font-family:'Barlow Condensed',sans-serif;line-height:1.1}h1{font-size:2.6rem}a{color:#1747c9}
.court{background:#1747c9;color:#fff;border:4px solid #fff;outline:10px solid #1747c9;margin:10px;padding:24px}
.court h1{margin:0 0 12px;border-bottom:4px solid #fff;padding-bottom:12px}
.btn,button{display:inline-block;background:#d8f34a;color:#0c1b45;border:0;border-radius:99px;padding:9px 18px;font:600 1rem Barlow,sans-serif;text-decoration:none;cursor:pointer}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;background:#fff}td,th{padding:9px;border-bottom:1px solid #dbe2f1;text-align:left}
input,textarea{display:block;width:100%;padding:9px;margin:4px 0 10px;font:inherit;border:1px solid #aab6d6;border-radius:6px}
.gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.gal img{width:100%;aspect-ratio:1;object-fit:cover}
form.inline{display:inline}form.inline button{background:#fbe0e0;padding:3px 12px}
</style></head><body><nav><a href="/"><b>PPPPadel</b></a>${get('SELECT 1 FROM events WHERE done=0') ? '<a href="/daftar">Daftar main</a>' : ''}<a href="/history">History</a></nav><main>${body}</main></body></html>`;

function board() {
  const P = new Map();
  for (const m of all('SELECT * FROM matches'))
    for (const [names, f, a] of [[[m.a1, m.a2], m.sa, m.sb], [[m.b1, m.b2], m.sb, m.sa]])
      for (const n of names) {
        const k = n.toLowerCase();
        const p = P.get(k) || { n, main: 0, w: 0, d: 0, l: 0, diff: 0, pts: 0 };
        p.main++; p.diff += f - a;
        if (f > a) { p.w++; p.pts += 3; } else if (f === a) { p.d++; p.pts++; } else p.l++;
        P.set(k, p);
      }
  return [...P.values()].sort((x, y) => y.pts - x.pts || y.diff - x.diff || x.n.localeCompare(y.n));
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

const ranking = () => '<h1>Leaderboard</h1><p>Menang 3 poin, seri 1 poin. Jika poin sama, dilihat selisih skor.</p>' +
  (board().length ? table(['#', 'Pemain', 'Main', 'M', 'S', 'K', 'Selisih', 'Poin'], board().map((p, i) => [i + 1, esc(p.n), p.main, p.w, p.d, p.l, p.diff, `<b>${p.pts}</b>`])) : '<p>Belum ada skor.</p>');
const upcoming = () => all('SELECT * FROM events WHERE done=0 ORDER BY date');
const court = e => `<section class="court"><h1>${esc(e.title)}</h1><p><b>${when(e.date)}</b><br>${esc(e.place)}</p><p style="white-space:pre-line">${esc(e.note)}</p>${/^https?:\/\//.test(e.link) ? `<a class="btn" href="${esc(e.link)}">Daftar di Reclub</a>` : ''}</section>`;
const empty = '<section class="court"><h1>Jadwal belum diumumkan</h1><p>Cek lagi sebentar lagi.</p></section>';

app.get('/', (req, res) => {
  const [next] = upcoming();
  res.send(page('Beranda', ranking() + '<h2>Jadwal permainan selanjutnya</h2>' + (next ? court(next) : empty)));
});
app.get('/daftar', (req, res) => res.send(page('Daftar main', '<h1>Daftar main</h1>' + (upcoming().map(court).join('<br>') || empty))));
app.get('/leaderboard', (req, res) => res.redirect('/'));
app.get('/history', (req, res) => res.send(page('History', '<h1>History permainan</h1>' +
  (all('SELECT * FROM events WHERE done=1 ORDER BY date DESC').map(e => `<p><a href="/history/${e.id}"><b>${esc(e.title)}</b></a><br>${when(e.date)}, ${esc(e.place)}</p>`).join('') || '<p>Belum ada permainan yang selesai.</p>'))));
app.get('/history/:id', (req, res) => {
  const e = get('SELECT * FROM events WHERE id=?', req.params.id);
  if (!e) return res.sendStatus(404);
  res.send(page(e.title, `<h1>${esc(e.title)}</h1><p>${when(e.date)}, ${esc(e.place)}</p><h2>Skor</h2>${matches(e.id)}<h2>Galeri</h2>${gallery(e.id)}`));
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
const eventForm = (url, e = {}) => `<form method="post" action="${url}">
<label>Nama event<input name="title" required value="${esc(e.title)}"></label>
<label>Tanggal & jam (WIB)<input type="datetime-local" name="date" required value="${esc(e.date)}"></label>
<label>Lokasi<input name="place" required value="${esc(e.place)}"></label>
<label>Link Reclub<input type="url" name="link" value="${esc(e.link)}"></label>
<label>Catatan<textarea name="note">${esc(e.note)}</textarea></label><button>Simpan event</button></form>`;
const fields = b => ['title', 'date', 'place', 'link', 'note'].map(k => String(b[k] || '').trim());

admin.get('/', (req, res) => res.send(page('Admin', '<h1>Admin</h1><h2>Event baru</h2>' + eventForm('/admin/event') + '<h2>Semua event</h2>' +
  all('SELECT * FROM events ORDER BY date DESC').map(e => `<p><a href="/admin/event/${e.id}">${esc(e.title)}</a> (${when(e.date)}) ${e.done ? 'selesai' : 'akan datang'}</p>`).join(''))));
admin.post('/event', (req, res) => { run('INSERT INTO events(title,date,place,link,note) VALUES(?,?,?,?,?)', ...fields(req.body)); res.redirect('/admin'); });
admin.get('/event/:id', (req, res) => {
  const e = get('SELECT * FROM events WHERE id=?', req.params.id);
  if (!e) return res.sendStatus(404);
  const u = `/admin/event/${e.id}`;
  res.send(page(e.title, `<p><a href="/admin">Kembali ke admin</a></p><h1>${esc(e.title)}</h1>
<form method="post" action="${u}/done"><button>${e.done ? 'Kembalikan ke jadwal' : 'Tandai selesai'}</button></form>
<h2>Input skor</h2><form method="post" action="${u}/match">
<datalist id="pl">${board().map(p => `<option value="${esc(p.n)}">`).join('')}</datalist>
${[['a1', 'Tim A, pemain 1'], ['a2', 'Tim A, pemain 2'], ['b1', 'Tim B, pemain 1'], ['b2', 'Tim B, pemain 2']].map(([n, l]) => `<label>${l}<input name="${n}" list="pl" required></label>`).join('')}
<label>Skor tim A<input type="number" min="0" name="sa" required></label><label>Skor tim B<input type="number" min="0" name="sb" required></label><button>Simpan skor</button></form>
${matches(e.id, true)}
<h2>Upload dokumentasi</h2><form method="post" action="${u}/photo" enctype="multipart/form-data"><input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required><button>Upload foto</button></form>
${gallery(e.id, true)}<h2>Ubah event</h2>${eventForm(u, e)}<p>${del(u + '/delete', 'Hapus event ini')}</p>`));
});
const back = (req, res) => res.redirect(`/admin/event/${req.params.id}`);
admin.post('/event/:id', (req, res) => { run('UPDATE events SET title=?,date=?,place=?,link=?,note=? WHERE id=?', ...fields(req.body), req.params.id); back(req, res); });
admin.post('/event/:id/done', (req, res) => { run('UPDATE events SET done=1-done WHERE id=?', req.params.id); back(req, res); });
admin.post('/event/:id/match', (req, res) => {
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
app.use('/admin', admin);
app.listen(3000, () => console.log('Jalan di port 3000'));
