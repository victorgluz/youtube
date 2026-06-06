const express = require('express');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const session = require('express-session');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const db = require('./db');

const app = express();
const PORT = 8080;

const UPLOADS_VIDEOS = path.resolve(__dirname, 'uploads', 'videos');
const UPLOADS_THUMBS = path.resolve(__dirname, 'uploads', 'thumbs');

fs.mkdirSync(UPLOADS_VIDEOS, { recursive: true });
fs.mkdirSync(UPLOADS_THUMBS, { recursive: true });

const MIME_TYPES = {
  '.mp4':  'video/mp4',
  '.webm': 'video/webm',
  '.mkv':  'video/x-matroska',
  '.mov':  'video/quicktime',
  '.m4v':  'video/x-m4v',
  '.avi':  'video/x-msvideo',
};

const videoStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'video') cb(null, UPLOADS_VIDEOS);
    else cb(null, UPLOADS_THUMBS);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, uuidv4() + ext);
  },
});

const upload = multer({
  storage: videoStorage,
  limits: { fileSize: 4 * 1024 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'video') {
      const allowed = new Set(Object.keys(MIME_TYPES));
      if (allowed.has(path.extname(file.originalname).toLowerCase())) cb(null, true);
      else cb(new Error('Formato de vídeo não suportado'));
    } else if (file.fieldname === 'thumb') {
      if (file.mimetype.startsWith('image/')) cb(null, true);
      else cb(new Error('Thumbnail deve ser uma imagem'));
    } else {
      cb(null, false);
    }
  },
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: 'movies-secret-2024',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 },
}));
app.use(express.static(path.join(__dirname, 'public')));

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Não autenticado' });
  next();
}

app.post('/api/auth/register', async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password)
    return res.status(400).json({ error: 'Preencha todos os campos' });
  if (password.length < 6)
    return res.status(400).json({ error: 'Senha deve ter ao menos 6 caracteres' });

  try {
    const hash = await bcrypt.hash(password, 10);
    const stmt = db.prepare('INSERT INTO users (username, email, password) VALUES (?, ?, ?)');
    const result = stmt.run(username.trim(), email.trim().toLowerCase(), hash);
    req.session.userId = result.lastInsertRowid;
    req.session.username = username.trim();
    res.json({ id: result.lastInsertRowid, username: username.trim() });
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      const field = err.message.includes('username') ? 'Nome de usuário' : 'E-mail';
      return res.status(409).json({ error: `${field} já cadastrado` });
    }
    res.status(500).json({ error: 'Erro interno' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: 'Preencha todos os campos' });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (!user) return res.status(401).json({ error: 'E-mail ou senha incorretos' });

  const ok = await bcrypt.compare(password, user.password);
  if (!ok) return res.status(401).json({ error: 'E-mail ou senha incorretos' });

  req.session.userId = user.id;
  req.session.username = user.username;
  res.json({ id: user.id, username: user.username });
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/auth/me', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Não autenticado' });
  res.json({ id: req.session.userId, username: req.session.username });
});

app.get('/api/videos', (req, res) => {
  const userId = req.query.userId;
  let rows;
  if (userId) {
    rows = db.prepare(`
      SELECT v.*, u.username FROM videos v
      JOIN users u ON u.id = v.user_id
      WHERE v.user_id = ?
      ORDER BY v.created_at DESC
    `).all(userId);
  } else {
    rows = db.prepare(`
      SELECT v.*, u.username FROM videos v
      JOIN users u ON u.id = v.user_id
      ORDER BY v.created_at DESC
    `).all();
  }
  res.json(rows);
});

app.get('/api/videos/:id', (req, res) => {
  const row = db.prepare(`
    SELECT v.*, u.username FROM videos v
    JOIN users u ON u.id = v.user_id
    WHERE v.id = ?
  `).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Vídeo não encontrado' });
  res.json(row);
});

app.post('/api/videos/:id/view', (req, res) => {
  const result = db.prepare('UPDATE videos SET views = views + 1 WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Vídeo não encontrado' });
  const row = db.prepare('SELECT views FROM videos WHERE id = ?').get(req.params.id);
  res.json({ views: row.views });
});

app.post('/api/videos', requireAuth, upload.fields([
  { name: 'video', maxCount: 1 },
  { name: 'thumb', maxCount: 1 },
]), (req, res) => {
  const videoFile = req.files && req.files['video'] && req.files['video'][0];
  if (!videoFile) return res.status(400).json({ error: 'Arquivo de vídeo obrigatório' });

  const { title, description, duration } = req.body;
  if (!title || !title.trim()) {
    try { fs.unlinkSync(videoFile.path); } catch (_) {}
    return res.status(400).json({ error: 'Título obrigatório' });
  }

  const thumbFile = req.files && req.files['thumb'] && req.files['thumb'][0];
  const dur = parseFloat(duration);

  const stmt = db.prepare(`
    INSERT INTO videos (user_id, title, description, filename, thumb, size, duration)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    req.session.userId,
    title.trim(),
    (description || '').trim(),
    videoFile.filename,
    thumbFile ? thumbFile.filename : null,
    videoFile.size,
    Number.isFinite(dur) && dur > 0 ? dur : 0,
  );

  const video = db.prepare('SELECT v.*, u.username FROM videos v JOIN users u ON u.id = v.user_id WHERE v.id = ?')
    .get(result.lastInsertRowid);

  res.status(201).json(video);
});

app.delete('/api/videos/:id', requireAuth, (req, res) => {
  const video = db.prepare('SELECT * FROM videos WHERE id = ?').get(req.params.id);
  if (!video) return res.status(404).json({ error: 'Vídeo não encontrado' });
  if (video.user_id !== req.session.userId)
    return res.status(403).json({ error: 'Sem permissão' });

  try { fs.unlinkSync(path.join(UPLOADS_VIDEOS, video.filename)); } catch (_) {}
  if (video.thumb) {
    try { fs.unlinkSync(path.join(UPLOADS_THUMBS, video.thumb)); } catch (_) {}
  }

  db.prepare('DELETE FROM videos WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.get('/stream/:filename', (req, res) => {
  const filename = req.params.filename;
  const filePath = path.resolve(UPLOADS_VIDEOS, filename);

  if (!filePath.startsWith(UPLOADS_VIDEOS + path.sep)) {
    return res.status(403).send('Forbidden');
  }
  if (!fs.existsSync(filePath)) return res.status(404).send('Not found');

  const ext = path.extname(filename).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  const baseHeaders = {
    'Accept-Ranges': 'bytes',
    'Content-Type': contentType,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Last-Modified': stat.mtime.toUTCString(),
  };

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
      return res.end();
    }
    const startStr = match[1];
    const endStr   = match[2];

    let start, end;
    if (startStr === '' && endStr !== '') {
      const suffix = parseInt(endStr, 10);
      start = Math.max(0, fileSize - suffix);
      end   = fileSize - 1;
    } else if (startStr !== '') {
      start = parseInt(startStr, 10);
      end   = endStr !== '' ? Math.min(parseInt(endStr, 10), fileSize - 1) : fileSize - 1;
    } else {
      res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
      return res.end();
    }

    if (start >= fileSize || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
      return res.end();
    }

    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': end - start + 1,
    });
    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', () => { try { res.destroy(); } catch (_) {} });
    req.on('close', () => stream.destroy());
    stream.pipe(res);
  } else {
    res.writeHead(200, { ...baseHeaders, 'Content-Length': fileSize });
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => { try { res.destroy(); } catch (_) {} });
    req.on('close', () => stream.destroy());
    stream.pipe(res);
  }
});

app.get('/thumbs/:filename', (req, res) => {
  const filename = req.params.filename;
  const filePath = path.resolve(UPLOADS_THUMBS, filename);
  if (!filePath.startsWith(UPLOADS_THUMBS + path.sep)) return res.status(403).send('Forbidden');
  if (!fs.existsSync(filePath)) return res.status(404).send('Not found');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(filePath);
});

app.listen(PORT, () => {
  console.log(`Movies V2 running at http://localhost:${PORT}`);
});
