// Double Série : serveur sans dépendance. Les salles sont sauvegardées dans DATA_DIR/rooms.json
const http = require('http'), fs = require('fs'), path = require('path');
const { newRoom, actions, apply, view, settle, rnd } = require('./game.js');
const DIR = process.env.DATA_DIR || '/data', FILE = path.join(DIR, 'rooms.json');
const rooms = Object.create(null); // sans prototype : /api/constructor ne doit pas être pris pour une salle
if (fs.existsSync(FILE)) {
  try { Object.assign(rooms, JSON.parse(fs.readFileSync(FILE))); }
  catch (e) { console.error('rooms.json illisible, copie gardée dans rooms.json.bak', e); try { fs.copyFileSync(FILE, FILE + '.bak'); } catch {} }
}
// Écrit à côté puis renomme : un arrêt pendant l'écriture n'abîme pas la sauvegarde
const save = () => { try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify(rooms)); fs.renameSync(FILE + '.tmp', FILE); } catch (e) { console.error(e); } };
for (const k in rooms) settle(rooms[k]); // débloque les parties où le joueur courant ne pouvait plus rien faire

// L'interface peut être servie d'ailleurs (GitHub Pages). Aucun cookie : le jeton du joueur est dans la requête.
const send = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(o)); };
const file = (res, name, type) => { res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(fs.readFileSync(path.join(__dirname, name))); };
const readBody = (req, res, done) => {
  let b = '';
  req.on('data', d => { b += d; if (b.length > 1e4) req.destroy(); }).on('end', () => {
    try { done(JSON.parse(b || '{}') || {}); } catch (e) { send(res, 400, { error: e.message }); }
  });
};

function handle(req, res) {
  const u = new URL(req.url, 'http://x'), parts = u.pathname.split('/').filter(Boolean);
  if (req.method === 'GET' && parts[0] !== 'api') {
    if (parts[0] === 'r' && /^[0-9a-f]+$/.test(parts[1] || '')) { res.writeHead(302, { Location: '/#r/' + parts[1] }); return res.end(); } // anciens liens
    if (parts[0] === 'fonts' && /^[a-z0-9-]+\.woff2$/.test(parts[1] || '') && fs.existsSync(path.join(__dirname, 'fonts', parts[1]))) {
      res.writeHead(200, { 'Content-Type': 'font/woff2', 'Cache-Control': 'max-age=31536000' });
      return res.end(fs.readFileSync(path.join(__dirname, 'fonts', parts[1])));
    }
    return parts[0] === 'game.js' ? file(res, 'game.js', 'text/javascript') : file(res, 'index.html', 'text/html');
  }
  if (req.method === 'POST' && parts[1] === 'new') {
    return readBody(req, res, j => {
      let n = 4, col = ['#24418f', '#9acd32'];
      if ([2, 4, 6, 8, 10].includes(+j.n)) n = +j.n;
      if (Array.isArray(j.col) && j.col.length === 2 && j.col.every(c => /^#[0-9a-f]{6}$/i.test(c)) && j.col[0] !== j.col[1]) col = j.col;
      const id = rnd(8), r = newRoom(id, n, col, j.pub === true), token = actions.join(r, { name: j.name, team: 0 });
      rooms[id] = r; save(); send(res, 200, { id, token });
    });
  }
  if (req.method === 'GET' && parts[1] === 'rooms') {
    // Seulement les parties publiques qui attendent des joueurs : une partie privée n'est connue que par son lien
    const list = Object.values(rooms).filter(x => x.pub && !x.started && x.players.length && Date.now() - x.upd < 864e5)
      .sort((a, b) => b.upd - a.upd).slice(0, 20)
      .map(x => ({ id: x.id, max: x.max, n: x.players.length, nom: x.players[0].name, t: x.upd }));
    return send(res, 200, list);
  }
  const r = rooms[parts[1]];
  if (!r) return send(res, 404, { error: 'Salle introuvable' });
  if (req.method === 'GET') return send(res, 200, view(r, u.searchParams.get('t')));
  readBody(req, res, b => {
    const out = apply(r, parts[2], b); save();
    send(res, 200, parts[2] === 'join' ? { token: out } : view(r, b.t));
  });
}
http.createServer((req, res) => {
  try { handle(req, res); } catch (e) { console.error(e); if (!res.headersSent) send(res, 400, { error: 'Requête invalide' }); }
}).listen(process.env.PORT || 3000, () => console.log('Double Série prêt'));

// Supprime les salles terminées depuis plus de CLEAN_HOURS heures (24 par défaut)
const clean = () => {
  const lim = Date.now() - (+process.env.CLEAN_HOURS || 24) * 36e5; let n = 0;
  for (const k in rooms) if (rooms[k].winner !== null && (rooms[k].upd || 0) < lim) { delete rooms[k]; n++; }
  if (n) save();
};
clean(); setInterval(clean, 36e5);
