// Tiny local server: serves the page and runs yt-dlp for search/stream. No npm packages needed.
const http = require('http'), fs = require('fs'), path = require('path');
const { spawn } = require('child_process');
const PORT = process.env.PORT || 3000;
const YTDLP = fs.existsSync(path.join(__dirname, 'yt-dlp.exe')) ? path.join(__dirname, 'yt-dlp.exe') : 'yt-dlp';

function run(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(YTDLP, [...args, '--encoding', 'utf-8', '--no-warnings'], { windowsHide: true });
    let out = '', err = '';
    p.stdout.on('data', d => (out += d));
    p.stderr.on('data', d => (err += d));
    p.on('error', () => reject(new Error('yt-dlp not found. Put yt-dlp.exe next to server.js or add it to PATH.')));
    p.on('close', c => (c === 0 ? resolve(out) : reject(new Error(err.trim().split('\n').pop() || 'yt-dlp failed'))));
  });
}
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  try {
    if (u.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(__dirname, 'index.html')));
    }
    if (u.pathname === '/api/search') {
      const q = (u.searchParams.get('q') || '').slice(0, 200);
      const out = await run(['ytsearch10:' + q, '--flat-playlist', '--dump-json']);
      const items = out.trim().split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } })
        .filter(Boolean).map(j => ({
          type: 'yt', id: j.id, title: j.title, artist: j.channel || j.uploader || 'YouTube', dur: j.duration || 0,
          thumb: j.thumbnails && j.thumbnails.length ? j.thumbnails[j.thumbnails.length - 1].url : ''
        }));
      return send(res, 200, items);
    }
    if (u.pathname === '/api/stream') {
      const id = u.searchParams.get('id') || '';
      if (!/^[\w-]{6,20}$/.test(id)) return send(res, 400, { error: 'Bad id' });
      const out = await run(['-f', 'bestaudio', '-g', '--no-playlist', 'https://www.youtube.com/watch?v=' + id]);
      return send(res, 200, { url: out.trim().split('\n')[0] });
    }
    send(res, 404, { error: 'Not found' });
  } catch (e) { send(res, 500, { error: e.message }); }
}).listen(PORT, '127.0.0.1', () => console.log('Pulse running at http://localhost:' + PORT));
