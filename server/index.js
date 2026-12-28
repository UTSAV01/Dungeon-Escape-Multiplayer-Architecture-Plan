import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { RoomManager } from './roomManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');

const PORT = Number(process.env.PORT) || 3001;
const TICK_HZ = 30;
const TICK_MS = 1000 / TICK_HZ;
const STARTED_AT = Date.now();

// Optional comma-separated list of allowed origins (e.g. "https://my-game.onrender.com").
// When unset, defaults to reflecting any origin (safe for same-origin deploys & local dev).
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  : null;

// Optional TURN server config for reliable WebRTC VOIP on strict mobile/carrier NATs.
function getIceServers() {
  const servers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ];
  const turnUrls = process.env.TURN_URLS
    ? process.env.TURN_URLS.split(',').map((s) => s.trim()).filter(Boolean)
    : [];
  if (turnUrls.length > 0) {
    const turn = { urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls };
    if (process.env.TURN_USERNAME) turn.username = process.env.TURN_USERNAME;
    if (process.env.TURN_CREDENTIAL) turn.credential = process.env.TURN_CREDENTIAL;
    servers.push(turn);
  }
  return servers;
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Explicitly allow microphone on same-origin for WebRTC VOIP while disabling unused sensors
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()'
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function serveStaticFile(req, res) {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  let urlPath = '/';
  try {
    urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    res.writeHead(400, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (urlPath === '/health') {
    const payload = JSON.stringify({
      ok: true,
      rooms: roomManager.rooms.size,
      uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000)
    });
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(method === 'HEAD' ? undefined : payload);
    return;
  }

  if (urlPath === '/api/ice-servers') {
    if (method === 'HEAD') {
      res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
      res.end();
      return;
    }
    sendJson(res, 200, { iceServers: getIceServers() });
    return;
  }

  // If built frontend exists (after `npm run build`), serve it on the same origin!
  // This lets friends on PC & Android open ONE single HTTPS link to play online.
  if (fs.existsSync(DIST_DIR)) {
    const requestedRel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const safeRel = path.normalize(requestedRel);
    const filePath = path.resolve(DIST_DIR, safeRel);

    if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) {
      res.writeHead(403, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const existsAsFile = fs.existsSync(filePath) && fs.statSync(filePath).isFile();
    const hasExtension = path.extname(urlPath) !== '';

    // Return real 404s for missing static assets instead of serving index.html
    if (!existsAsFile && hasExtension && !urlPath.endsWith('.html')) {
      res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const target = existsAsFile ? filePath : path.join(DIST_DIR, 'index.html');
    const ext = path.extname(target).toLowerCase();
    const isHashedAsset = urlPath.startsWith('/assets/');
    const cacheControl = isHashedAsset
      ? 'public, max-age=31536000, immutable'
      : ext === '.html' || path.basename(target) === 'manifest.json'
        ? 'no-cache'
        : 'public, max-age=3600';

    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': cacheControl
    });
    if (method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(target).pipe(res);
    return;
  }

  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Dungeon Escape multiplayer server is running. Run "npm run build" to serve the web client here.');
}

const server = http.createServer(serveStaticFile);

const io = new Server(server, {
  maxHttpBufferSize: 1e5, // 100 KB cap — plenty for WebRTC SDP/ICE, blocks payload abuse
  pingInterval: 20000,
  pingTimeout: 20000,
  cors: {
    origin: ALLOWED_ORIGINS || true,
    methods: ['GET', 'POST']
  }
});

const roomManager = new RoomManager();

function broadcastRoom(room) {
  io.to(room.code).emit('room:state', roomManager.serializeRoom(room));
}

io.on('connection', (socket) => {
  console.log(`[connect] ${socket.id}`);

  socket.on('lobby:create', ({ partySize, profile } = {}, ack) => {
    const room = roomManager.createRoom(socket.id, partySize, profile);
    const player = room.players.get(socket.id);
    socket.join(room.code);

    const snapshot = roomManager.serializeRoom(room);
    console.log(`[lobby:create] ${room.code} (size ${room.partySize}) by ${player.id}`);
    broadcastRoom(room);
    if (typeof ack === 'function') ack({ ok: true, yourPlayerId: player.id, state: snapshot });
  });

  socket.on('lobby:join', ({ code, profile } = {}, ack) => {
    const result = roomManager.joinRoom(socket.id, code, profile);
    if (result.error) {
      if (typeof ack === 'function') ack({ ok: false, error: result.error });
      return;
    }

    const { room, player } = result;
    socket.join(room.code);
    const snapshot = roomManager.serializeRoom(room);
    console.log(`[lobby:join] ${room.code} <- ${player.id} (${room.players.size}/${room.partySize})`);
    broadcastRoom(room);
    if (typeof ack === 'function') ack({ ok: true, yourPlayerId: player.id, state: snapshot });
  });

  socket.on('lobby:customize', (profile = {}) => {
    const room = roomManager.customizePlayer(socket.id, profile);
    if (room) broadcastRoom(room);
  });

  socket.on('lobby:start', (_, ack) => {
    const result = roomManager.startGame(socket.id);
    if (result.error) {
      if (typeof ack === 'function') ack({ ok: false, error: result.error });
      return;
    }

    console.log(`[lobby:start] ${result.room.code}`);
    broadcastRoom(result.room);
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('lobby:leave', () => {
    const info = roomManager.leaveRoom(socket.id);
    if (!info) return;
    socket.leave(info.code);
    if (!info.deleted && info.room) {
      io.to(info.code).emit('voice:peerLeft', { socketId: socket.id });
      broadcastRoom(info.room);
    }
    console.log(`[lobby:leave] ${socket.id} left ${info.code}`);
  });

  // =========================================================
  // Room-scoped WebRTC VOIP Signaling (peer-to-peer audio mesh for 2–4 players)
  // Audio NEVER goes through the server — only tiny SDP/ICE messages do.
  // =========================================================
  socket.on('voice:join', () => {
    const room = roomManager.setVoiceState(socket.id, { voiceActive: true, speaking: false });
    if (!room) return;
    const existingPeers = [...room.players.values()]
      .filter((p) => p.socketId !== socket.id && p.voiceActive)
      .map((p) => p.socketId);
    socket.emit('voice:peers', { peers: existingPeers });
    socket.to(room.code).emit('voice:peerJoined', { socketId: socket.id });
    broadcastRoom(room);
  });

  socket.on('voice:leave', () => {
    const room = roomManager.setVoiceState(socket.id, { voiceActive: false, speaking: false });
    if (!room) return;
    socket.to(room.code).emit('voice:peerLeft', { socketId: socket.id });
    broadcastRoom(room);
  });

  socket.on('voice:speaking', ({ speaking } = {}) => {
    const existingRoom = roomManager.getRoomBySocket(socket.id);
    const existingPlayer = existingRoom?.players.get(socket.id);
    const nextSpeaking = Boolean(speaking);
    if (!existingPlayer || !existingPlayer.voiceActive || existingPlayer.speaking === nextSpeaking) return;
    const room = roomManager.setVoiceState(socket.id, { speaking: nextSpeaking });
    if (room) broadcastRoom(room);
  });

  socket.on('webrtc:offer', ({ to, sdp } = {}) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || !room.players.has(to) || !sdp) return;
    io.to(to).emit('webrtc:offer', { from: socket.id, sdp });
  });

  socket.on('webrtc:answer', ({ to, sdp } = {}) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || !room.players.has(to) || !sdp) return;
    io.to(to).emit('webrtc:answer', { from: socket.id, sdp });
  });

  socket.on('webrtc:ice', ({ to, candidate } = {}) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || !room.players.has(to) || !candidate) return;
    io.to(to).emit('webrtc:ice', { from: socket.id, candidate });
  });

  socket.on('player:input', (input) => {
    roomManager.setPlayerInput(socket.id, input);
  });

  socket.on('player:jump', () => {
    roomManager.jump(socket.id);
  });

  socket.on('player:interact', () => {
    const room = roomManager.interact(socket.id);
    if (room) broadcastRoom(room);
  });

  socket.on('puzzle:solveRiddle', ({ optionId } = {}, ack) => {
    const res = roomManager.solveRiddle(socket.id, optionId);
    if (res.room) broadcastRoom(res.room);
    if (typeof ack === 'function') ack({ ok: Boolean(res.ok) });
  });

  socket.on('puzzle:solveMemory', ({ pattern } = {}, ack) => {
    const res = roomManager.solveMemory(socket.id, pattern);
    if (res.room) broadcastRoom(res.room);
    if (typeof ack === 'function') ack({ ok: Boolean(res.ok) });
  });

  socket.on('npc:action', ({ action } = {}) => {
    const room = roomManager.npcAction(socket.id, action);
    if (room) broadcastRoom(room);
  });

  socket.on('player:ping', () => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || !room.started) return;
    const player = room.players.get(socket.id);
    if (!player) return;
    io.to(room.code).emit('room:ping', {
      playerId: player.id,
      x: Number(player.x.toFixed(2)),
      z: Number(player.z.toFixed(2)),
      color: player.tunic
    });
  });

  socket.on('player:signal', ({ text } = {}) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || !room.started) return;
    const player = room.players.get(socket.id);
    if (!player) return;
    const cleanText = String(text || '').slice(0, 28).trim();
    if (!cleanText) return;
    io.to(room.code).emit('room:signal', {
      playerId: player.id,
      name: player.label,
      text: cleanText,
      x: Number(player.x.toFixed(2)),
      z: Number(player.z.toFixed(2)),
      color: player.tunic
    });
  });

  socket.on('game:newRun', () => {
    const room = roomManager.newRun(socket.id);
    if (room) broadcastRoom(room);
  });

  socket.on('level:select', ({ levelIndex } = {}) => {
    const room = roomManager.selectLevel(socket.id, levelIndex);
    if (room) broadcastRoom(room);
  });

  socket.on('level:reset', () => {
    const room = roomManager.resetLevel(socket.id);
    if (room) broadcastRoom(room);
  });

  socket.on('level:next', () => {
    const room = roomManager.nextLevel(socket.id);
    if (room) broadcastRoom(room);
  });

  socket.on('disconnect', () => {
    const info = roomManager.leaveRoom(socket.id);
    if (info && !info.deleted && info.room) {
      io.to(info.code).emit('voice:peerLeft', { socketId: socket.id });
      broadcastRoom(info.room);
    }
    console.log(`[disconnect] ${socket.id}`);
  });
});

let lastTick = Date.now();
const tickTimer = setInterval(() => {
  const now = Date.now();
  const dt = Math.min((now - lastTick) / 1000, 0.05);
  lastTick = now;

  const activeRooms = roomManager.stepAllRooms(dt);
  activeRooms.forEach((room) => broadcastRoom(room));
}, TICK_MS);

server.listen(PORT, '0.0.0.0', () => {
  const servingClient = fs.existsSync(DIST_DIR) ? ' + built client (dist/)' : ' (API/Socket only)';
  const turnStatus = process.env.TURN_URLS ? ' + TURN enabled' : ' (STUN only)';
  console.log(`Dungeon Escape server listening on http://localhost:${PORT}${servingClient}${turnStatus}`);
});

function shutdown(signal) {
  console.log(`[shutdown] Received ${signal}, closing server...`);
  clearInterval(tickTimer);
  io.close(() => {
    server.close(() => process.exit(0));
  });
  // Safety exit if an idle socket hangs
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
