// Local server for the cloned "Evolve · Living World" site.
// Serves static files and stands in for the original /api/leaderboard backend
// (which used "Sign in with ChatGPT"). Here every visitor counts as signed in,
// identified by a cookie, and scores are stored in leaderboard.json.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8080;
const DB = path.join(ROOT, 'leaderboard.json');
const PAGE_SIZE = 20;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
};

// Same curve as the client: XP needed to reach level L.
const need = (l) => 60 * (l - 1) + 15 * (l - 1) * (l - 2);
const levelOf = (xp) => { let l = 1; while (l < 100 && xp >= need(l + 1)) l++; return l; };

let rows = [];
try { rows = JSON.parse(fs.readFileSync(DB, 'utf8')); } catch {}
const save = () => fs.writeFileSync(DB, JSON.stringify(rows, null, 1));

function userId(req, res) {
  const m = /(?:^|;\s*)lw_uid=([a-f0-9]{32})/.exec(req.headers.cookie || '');
  if (m) return m[1];
  const id = crypto.randomBytes(16).toString('hex');
  res.setHeader('Set-Cookie', `lw_uid=${id}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly`);
  return id;
}

function meOf(uid) {
  const sorted = [...rows].sort((a, b) => b.xp - a.xp);
  const i = sorted.findIndex((r) => r.uid === uid);
  if (i < 0) return null;
  const r = sorted[i];
  return { rank: i + 1, nickname: r.nickname, xp: r.xp, level: levelOf(r.xp), phase: r.phase, playerKey: r.playerKey };
}

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function leaderboard(req, res, url) {
  const uid = userId(req, res);
  if (req.method === 'GET') {
    const sorted = [...rows].sort((a, b) => b.xp - a.xp);
    const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    const page = Math.min(pages, Math.max(1, parseInt(url.searchParams.get('page')) || 1));
    const out = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((r, i) => ({
      rank: (page - 1) * PAGE_SIZE + i + 1, nickname: r.nickname, xp: r.xp,
      level: levelOf(r.xp), phase: r.phase, isMe: r.uid === uid,
    }));
    return json(res, 200, {
      rows: out, total: sorted.length, page, pages, updatedAt: Date.now(),
      signedIn: true, signInUrl: '/', signOutUrl: '/', me: meOf(uid),
    });
  }
  if (req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 1e4) req.destroy(); });
    req.on('end', () => {
      let d;
      try { d = JSON.parse(body); } catch { return json(res, 400, { error: '잘못된 요청이에요.' }); }
      const nickname = String(d.nickname || '').trim().slice(0, 20);
      if (!nickname) return json(res, 400, { error: '닉네임을 입력해 주세요.' });
      const xp = Math.max(0, Math.floor(Number(d.xp) || 0));
      const phase = Math.max(0, Math.min(10, Math.floor(Number(d.phase) || 0)));
      let r = rows.find((x) => x.uid === uid);
      if (!r) {
        if (!d.join) return json(res, 400, { error: '먼저 랭킹에 참가해 주세요.' });
        r = { uid, playerKey: d.playerKey || crypto.randomBytes(8).toString('hex'), nickname, xp: 0, phase: 0 };
        rows.push(r);
      }
      r.nickname = nickname;
      r.xp = Math.max(r.xp, xp); // keep best record
      r.phase = Math.max(r.phase, phase);
      save();
      json(res, 200, { me: meOf(uid), savedAt: Date.now() });
    });
    return;
  }
  json(res, 405, { error: 'Method not allowed' });
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/leaderboard') return leaderboard(req, res, url);
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT + path.sep) || /server\.js$|leaderboard\.json$/.test(file)) {
    res.writeHead(404); return res.end('Not found');
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    if (file.endsWith('index.html')) {
      // Use this server's real /api/leaderboard instead of the static shim.
      data = String(data).replace('<script src="static-api.js">', '<script>window.LW_USE_SERVER=true</script><script src="static-api.js">');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(PORT, () => console.log(`Evolve Living World: http://localhost:${PORT}`));
