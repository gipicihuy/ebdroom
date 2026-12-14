import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.NOBAR_PORT || 4100);
const HOST = process.env.NOBAR_HOST || '127.0.0.1';
const DATA_DIR = process.env.NOBAR_DATA_DIR || path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'nobar.sqlite');
const ENV_SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const ENV_SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || '';
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS nobar_rooms (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    host_id TEXT NOT NULL,
    video_id TEXT,
    video_title TEXT,
    requested_by_id TEXT,
    requested_by_name TEXT,
    requested_by_avatar TEXT,
    playback_state TEXT NOT NULL DEFAULT 'paused' CHECK (playback_state IN ('playing', 'paused', 'ended')),
    playback_position REAL NOT NULL DEFAULT 0,
    playback_rate REAL NOT NULL DEFAULT 1,
    state_updated_at INTEGER NOT NULL,
    is_locked INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS nobar_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL REFERENCES nobar_rooms(id) ON DELETE CASCADE,
    video_id TEXT NOT NULL,
    video_title TEXT NOT NULL,
    requested_by_id TEXT NOT NULL,
    requested_by_name TEXT NOT NULL,
    requested_by_avatar TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'played', 'rejected')),
    position INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_nobar_queue_room_status ON nobar_queue(room_id, status, position, id);

  CREATE TABLE IF NOT EXISTS nobar_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL REFERENCES nobar_rooms(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    user_avatar TEXT,
    content TEXT NOT NULL,
    reply_to_id INTEGER,
    reply_to_name TEXT,
    reply_to_content TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_nobar_messages_room ON nobar_messages(room_id, id DESC);
`);

try {
  db.exec('ALTER TABLE nobar_rooms ADD COLUMN duration REAL NOT NULL DEFAULT 0');
} catch {}

const stmts = {
  getRoom: db.prepare('SELECT * FROM nobar_rooms WHERE id = ?'),
  getMyRooms: db.prepare('SELECT * FROM nobar_rooms WHERE host_id = ? AND is_active = 1 ORDER BY updated_at DESC LIMIT 8'),
  insertRoom: db.prepare(`
    INSERT INTO nobar_rooms (
      id, title, host_id, video_id, video_title,
      requested_by_id, requested_by_name, requested_by_avatar,
      playback_state, playback_position, playback_rate, state_updated_at,
      is_locked, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),
  getQueue: db.prepare('SELECT * FROM nobar_queue WHERE room_id = ? ORDER BY position ASC, id ASC'),
  getQueueItem: db.prepare('SELECT * FROM nobar_queue WHERE id = ? AND room_id = ?'),
  insertQueue: db.prepare(`
    INSERT INTO nobar_queue (
      room_id, video_id, video_title, requested_by_id, requested_by_name, requested_by_avatar,
      status, position, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),
  updateQueueStatus: db.prepare('UPDATE nobar_queue SET status = ? WHERE id = ? AND room_id = ?'),
  deleteQueueItem: db.prepare('DELETE FROM nobar_queue WHERE id = ? AND room_id = ?'),
  getMessages: db.prepare('SELECT * FROM nobar_messages WHERE room_id = ? ORDER BY id DESC LIMIT 120'),
  getMessage: db.prepare('SELECT * FROM nobar_messages WHERE id = ? AND room_id = ?'),
  insertMessage: db.prepare(`
    INSERT INTO nobar_messages (
      room_id, user_id, user_name, user_avatar, content,
      reply_to_id, reply_to_name, reply_to_content, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),
  deleteMessage: db.prepare('DELETE FROM nobar_messages WHERE id = ? AND room_id = ?')
};

function formatRoom(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    host_id: row.host_id,
    state: {
      video_id: row.video_id || null,
      title: row.video_title || null,
      requested_by: row.requested_by_id || null,
      status: row.playback_state || 'paused',
      position: Number(row.playback_position || 0),
      duration: Number(row.duration || 0),
      rate: Number(row.playback_rate || 1),
      updated_at: Number(row.state_updated_at || row.updated_at)
    },
    is_locked: Boolean(row.is_locked),
    is_active: Boolean(row.is_active),
    created_at: new Date(row.created_at).toISOString(),
    updated_at: new Date(row.updated_at).toISOString()
  };
}

function formatQueue(row) {
  return {
    id: row.id,
    room_id: row.room_id,
    video_id: row.video_id,
    title: row.video_title,
    requested_by: row.requested_by_id,
    requested_by_name: row.requested_by_name,
    requested_by_avatar: row.requested_by_avatar || null,
    status: row.status,
    position: row.position,
    created_at: new Date(row.created_at).toISOString()
  };
}

function formatMessage(row) {
  return {
    id: row.id,
    room_id: row.room_id,
    user_id: row.user_id,
    user_name: row.user_name,
    user_avatar: row.user_avatar || null,
    content: row.content,
    reply_to: row.reply_to_id || null,
    reply_to_name: row.reply_to_name || null,
    reply_to_content: row.reply_to_content || null,
    created_at: new Date(row.created_at).toISOString()
  };
}

const tokenCache = new Map();

function decodeJwtPayload(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const json = Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

async function verifyToken(token, apikey) {
  if (!token || typeof token !== 'string') return null;
  const cached = tokenCache.get(token);
  if (cached && cached.expMs > Date.now()) {
    return cached.user;
  }
  const payload = decodeJwtPayload(token);
  if (!payload || !payload.sub) return null;
  if (payload.exp && payload.exp * 1000 < Date.now()) return null;

  let authBase = ENV_SUPABASE_URL ? `${ENV_SUPABASE_URL}/auth/v1` : '';
  if (!authBase && typeof payload.iss === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.co\/auth\/v1$/i.test(payload.iss)) {
    authBase = payload.iss;
  }
  if (!authBase) return null;

  const key = ENV_SUPABASE_KEY || apikey || '';
  try {
    const headers = { Authorization: `Bearer ${token}` };
    if (key) headers.apikey = key;
    const res = await fetch(`${authBase}/user`, {
      headers,
      signal: AbortSignal.timeout(6000)
    });
    if (!res.ok) return null;
    const user = await res.json();
    if (!user || !user.id) return null;
    const expMs = Math.min(Date.now() + 5 * 60 * 1000, payload.exp ? payload.exp * 1000 : Date.now() + 5 * 60 * 1000);
    if (tokenCache.size > 500) tokenCache.clear();
    tokenCache.set(token, { user, expMs });
    return user;
  } catch {
    return null;
  }
}

function makeRoomId() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Supabase-Key',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function normalizeStatePatch(room, rawBody) {
  const now = Date.now();
  const body = { ...(rawBody || {}) };
  if (body.state && typeof body.state === 'object') {
    const st = body.state;
    if ('video_id' in st) body.video_id = st.video_id;
    if ('title' in st) body.video_title = st.title;
    if ('requested_by' in st) body.requested_by_id = st.requested_by;
    if ('status' in st) body.playback_state = st.status;
    if ('position' in st) body.playback_position = st.position;
    if ('duration' in st) body.duration = st.duration;
    if ('rate' in st) body.playback_rate = st.rate;
  }
  const allowedFields = [
    'title', 'video_id', 'video_title', 'requested_by_id', 'requested_by_name',
    'requested_by_avatar', 'playback_state', 'playback_position', 'duration', 'playback_rate',
    'is_locked', 'is_active'
  ];
  const sets = [];
  const vals = [];
  let stateChanged = false;
  for (const key of allowedFields) {
    if (!(key in body)) continue;
    let val = body[key];
    if (key === 'title') {
      val = String(val || '').trim().slice(0, 80);
      if (!val) continue;
    } else if (key === 'playback_state') {
      if (!['playing', 'paused', 'ended'].includes(val)) continue;
      stateChanged = true;
    } else if (key === 'playback_position' || key === 'duration') {
      val = Math.max(0, Number(val) || 0);
      if (key === 'playback_position') stateChanged = true;
    } else if (key === 'playback_rate') {
      val = Math.max(0.25, Math.min(2, Number(val) || 1));
      stateChanged = true;
    } else if (key === 'video_id') {
      val = val ? String(val).slice(0, 32) : null;
      stateChanged = true;
    } else if (key === 'video_title') {
      val = val ? String(val).slice(0, 200) : null;
    } else if (key === 'is_locked' || key === 'is_active') {
      val = val ? 1 : 0;
    } else if (key === 'requested_by_id' || key === 'requested_by_name' || key === 'requested_by_avatar') {
      val = val ? String(val).slice(0, 300) : null;
    }
    sets.push(`${key} = ?`);
    vals.push(val);
  }
  if (!sets.length) return room;
  if (stateChanged) {
    sets.push('state_updated_at = ?');
    vals.push(now);
  }
  sets.push('updated_at = ?');
  vals.push(now);
  vals.push(room.id);
  db.prepare(`UPDATE nobar_rooms SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
  return stmts.getRoom.get(room.id);
}

// --- Pure Node WebSocket (RFC 6455) ---
const roomClients = new Map();

function wsEncodeFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

function wsSend(client, data) {
  if (!client || client.closed || client.socket.destroyed) return;
  try {
    const buf = Buffer.from(JSON.stringify(data), 'utf8');
    client.socket.write(wsEncodeFrame(0x1, buf));
  } catch {}
}

function broadcastRoom(roomId, payload, excludeClient = null) {
  const set = roomClients.get(roomId);
  if (!set) return;
  const frame = wsEncodeFrame(0x1, Buffer.from(JSON.stringify(payload), 'utf8'));
  for (const client of set) {
    if (client === excludeClient || client.closed || client.socket.destroyed) continue;
    try {
      client.socket.write(frame);
    } catch {}
  }
}

function getPresenceList(roomId) {
  const set = roomClients.get(roomId);
  if (!set) return [];
  const byUser = new Map();
  for (const c of set) {
    if (c.closed) continue;
    const prev = byUser.get(c.userId);
    if (!prev || c.joinedAt < prev.joined_at) {
      byUser.set(c.userId, {
        user_id: c.userId,
        name: c.name,
        avatar: c.avatar,
        is_host: c.isHost,
        joined_at: c.joinedAt,
        last_chat_at: c.lastChatAt || 0
      });
    }
  }
  return Array.from(byUser.values());
}

function broadcastPresence(roomId) {
  broadcastRoom(roomId, {
    type: 'presence',
    participants: getPresenceList(roomId),
    serverNow: Date.now()
  });
}

function handleWsDisconnect(client) {
  if (client.closed) return;
  client.closed = true;
  const set = roomClients.get(client.roomId);
  if (set) {
    set.delete(client);
    if (set.size === 0) roomClients.delete(client.roomId);
  }
  broadcastPresence(client.roomId);

  if (client.isHost) {
    const remaining = roomClients.get(client.roomId);
    const hasAnotherHost = remaining && Array.from(remaining).some(c => c.isHost && !c.closed);
    if (!hasAnotherHost) {
      const room = stmts.getRoom.get(client.roomId);
      if (room && room.is_active && room.playback_state === 'playing') {
        const now = Date.now();
        const elapsed = Math.max(0, (now - Number(room.state_updated_at || now)) / 1000) * Number(room.playback_rate || 1);
        const pausedPos = Math.max(0, Number(room.playback_position || 0) + elapsed);
        const updated = normalizeStatePatch(room, {
          playback_state: 'paused',
          playback_position: pausedPos
        });
        broadcastRoom(client.roomId, {
          type: 'state',
          room: formatRoom(updated),
          serverNow: Date.now(),
          hostDisconnected: true
        });
      }
    }
  }
}

function attachWsParser(client) {
  let buffer = Buffer.alloc(0);
  client.socket.on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const b0 = buffer[0];
      const b1 = buffer[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (buffer.length < 4) return;
        payloadLen = buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buffer.length < 10) return;
        payloadLen = Number(buffer.readBigUInt64BE(2));
        offset = 10;
      }

      if (payloadLen > 65536) {
        client.socket.destroy();
        return;
      }

      const maskLen = masked ? 4 : 0;
      if (buffer.length < offset + maskLen + payloadLen) return;

      let payload = buffer.subarray(offset + maskLen, offset + maskLen + payloadLen);
      if (masked) {
        const mask = buffer.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ mask[i % 4];
        }
        payload = unmasked;
      }
      buffer = buffer.subarray(offset + maskLen + payloadLen);

      if (opcode === 0x8) {
        try { client.socket.end(wsEncodeFrame(0x8, Buffer.alloc(0))); } catch {}
        handleWsDisconnect(client);
        return;
      }
      if (opcode === 0x9) {
        try { client.socket.write(wsEncodeFrame(0xA, payload)); } catch {}
        continue;
      }
      if (opcode === 0xA) {
        client.lastPong = Date.now();
        continue;
      }
      if (opcode === 0x1) {
        let msg;
        try { msg = JSON.parse(payload.toString('utf8')); } catch { continue; }
        handleWsMessage(client, msg);
      }
    }
  });
  client.socket.on('close', () => handleWsDisconnect(client));
  client.socket.on('error', () => handleWsDisconnect(client));
}

function handleWsMessage(client, msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'ping') {
    wsSend(client, { type: 'pong', serverNow: Date.now(), clientTs: msg.clientTs || 0 });
    return;
  }
  if (msg.type === 'profile') {
    if (typeof msg.name === 'string' && msg.name.trim()) client.name = msg.name.trim().slice(0, 60);
    if (typeof msg.avatar === 'string' || msg.avatar === null) client.avatar = msg.avatar ? String(msg.avatar).slice(0, 400) : null;
    broadcastPresence(client.roomId);
    return;
  }
  if (msg.type === 'state') {
    const room = stmts.getRoom.get(client.roomId);
    if (!room || room.host_id !== client.userId) return;
    const updated = normalizeStatePatch(room, msg.patch || msg);
    const set = roomClients.get(client.roomId);
    console.log(`[ws] state room=${client.roomId} status=${updated.playback_state} pos=${updated.playback_position} clients=${set ? set.size : 0}`);
    broadcastRoom(client.roomId, {
      type: 'state',
      room: formatRoom(updated),
      serverNow: Date.now()
    });
    return;
  }
}

setInterval(() => {
  const pingFrame = wsEncodeFrame(0x9, Buffer.from('hb'));
  for (const set of roomClients.values()) {
    for (const c of set) {
      if (c.closed || c.socket.destroyed) continue;
      try { c.socket.write(pingFrame); } catch {}
    }
  }
}, 25000);

// --- HTTP API ---
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Supabase-Key'
    });
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  let pathname = parsedUrl.pathname;
  if (pathname.startsWith('/api/nobar')) pathname = pathname.slice('/api/nobar'.length) || '/';
  if (pathname.startsWith('/nobar-api')) pathname = pathname.slice('/nobar-api'.length) || '/';

  if (req.method === 'GET' && pathname === '/health') {
    return sendJson(res, 200, { ok: true, serverNow: Date.now(), roomsActive: roomClients.size });
  }

  if (req.method === 'GET' && pathname === '/time') {
    return sendJson(res, 200, { serverNow: Date.now() });
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const apikey = req.headers['x-supabase-key'] || '';
  const user = await verifyToken(token, apikey);
  if (!user) {
    return sendJson(res, 401, { error: 'Unauthorized' });
  }

  try {
    if (req.method === 'GET' && pathname === '/rooms/mine') {
      const rows = stmts.getMyRooms.all(user.id);
      return sendJson(res, 200, { rooms: rows.map(formatRoom), serverNow: Date.now() });
    }

    if (req.method === 'POST' && pathname === '/rooms') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim().slice(0, 80);
      if (!title) return sendJson(res, 400, { error: 'Judul ruang wajib diisi.' });
      let id = makeRoomId();
      while (stmts.getRoom.get(id)) id = makeRoomId();
      const now = Date.now();
      const st = body.state && typeof body.state === 'object' ? body.state : body;
      const videoId = st.video_id ? String(st.video_id).slice(0, 32) : null;
      const videoTitle = (st.video_title || st.title) ? String(st.video_title || st.title).slice(0, 200) : null;
      const reqName = body.requested_by_name ? String(body.requested_by_name).slice(0, 60) : null;
      const reqAvatar = body.requested_by_avatar ? String(body.requested_by_avatar).slice(0, 400) : null;

      stmts.insertRoom.run(
        id, title, user.id, videoId, videoTitle,
        videoId ? user.id : null,
        videoId ? reqName : null,
        videoId ? reqAvatar : null,
        st.status === 'playing' ? 'playing' : 'paused',
        Number(st.position || 0),
        Number(st.rate || 1),
        now, 0, 1, now, now
      );
      const room = stmts.getRoom.get(id);
      return sendJson(res, 201, { room: formatRoom(room), serverNow: Date.now() });
    }

    const roomMatch = pathname.match(/^\/rooms\/([a-z0-9_-]{3,24})$/i);
    if (roomMatch) {
      const roomId = roomMatch[1];
      const room = stmts.getRoom.get(roomId);
      if (!room) return sendJson(res, 404, { error: 'Ruang tidak ditemukan.' });

      if (req.method === 'GET') {
        return sendJson(res, 200, { room: formatRoom(room), serverNow: Date.now() });
      }
      if (req.method === 'PATCH') {
        if (room.host_id !== user.id) return sendJson(res, 403, { error: 'Hanya host yang dapat mengubah ruang.' });
        const body = await readJsonBody(req);
        const updated = normalizeStatePatch(room, body);
        const formatted = formatRoom(updated);
        broadcastRoom(roomId, {
          type: 'state',
          room: formatted,
          serverNow: Date.now()
        });
        return sendJson(res, 200, { room: formatted, serverNow: Date.now() });
      }
    }

    const queueMatch = pathname.match(/^\/rooms\/([a-z0-9_-]{3,24})\/queue$/i);
    if (queueMatch) {
      const roomId = queueMatch[1];
      const room = stmts.getRoom.get(roomId);
      if (!room) return sendJson(res, 404, { error: 'Ruang tidak ditemukan.' });

      if (req.method === 'GET') {
        const rows = stmts.getQueue.all(roomId);
        return sendJson(res, 200, { queue: rows.map(formatQueue) });
      }
      if (req.method === 'POST') {
        if (!room.is_active) return sendJson(res, 400, { error: 'Ruang sudah diakhiri.' });
        if (room.is_locked && room.host_id !== user.id) {
          return sendJson(res, 403, { error: 'Ruang sedang dikunci oleh host.' });
        }
        const body = await readJsonBody(req);
        const videoId = String(body.video_id || '').trim().slice(0, 32);
        const videoTitle = String(body.video_title || body.title || 'Video YouTube').trim().slice(0, 200);
        if (!videoId) return sendJson(res, 400, { error: 'Link YouTube tidak valid.' });
        const status = body.status === 'approved' && room.host_id === user.id ? 'approved' : 'pending';
        const reqName = String(body.requested_by_name || 'Pengguna').trim().slice(0, 60);
        const reqAvatar = body.requested_by_avatar ? String(body.requested_by_avatar).slice(0, 400) : null;
        const now = Date.now();
        const info = stmts.insertQueue.run(
          roomId, videoId, videoTitle, user.id, reqName, reqAvatar, status, now, now
        );
        const rows = stmts.getQueue.all(roomId).map(formatQueue);
        broadcastRoom(roomId, { type: 'queue_update', queue: rows });
        return sendJson(res, 201, { item: rows.find(r => r.id === Number(info.lastInsertRowid)) || null, queue: rows });
      }
    }

    const queueItemMatch = pathname.match(/^\/rooms\/([a-z0-9_-]{3,24})\/queue\/(\d+)$/i);
    if (queueItemMatch) {
      const roomId = queueItemMatch[1];
      const qid = Number(queueItemMatch[2]);
      const room = stmts.getRoom.get(roomId);
      if (!room) return sendJson(res, 404, { error: 'Ruang tidak ditemukan.' });
      if (room.host_id !== user.id) return sendJson(res, 403, { error: 'Hanya host yang dapat mengatur antrian.' });
      const item = stmts.getQueueItem.get(qid, roomId);
      if (!item) return sendJson(res, 404, { error: 'Item antrian tidak ditemukan.' });

      if (req.method === 'PATCH') {
        const body = await readJsonBody(req);
        if (!['pending', 'approved', 'played', 'rejected'].includes(body.status)) {
          return sendJson(res, 400, { error: 'Status tidak valid.' });
        }
        stmts.updateQueueStatus.run(body.status, qid, roomId);
        const rows = stmts.getQueue.all(roomId).map(formatQueue);
        broadcastRoom(roomId, { type: 'queue_update', queue: rows });
        return sendJson(res, 200, { queue: rows });
      }
      if (req.method === 'DELETE') {
        stmts.deleteQueueItem.run(qid, roomId);
        const rows = stmts.getQueue.all(roomId).map(formatQueue);
        broadcastRoom(roomId, { type: 'queue_update', queue: rows });
        return sendJson(res, 200, { queue: rows });
      }
    }

    const msgMatch = pathname.match(/^\/rooms\/([a-z0-9_-]{3,24})\/messages$/i);
    if (msgMatch) {
      const roomId = msgMatch[1];
      const room = stmts.getRoom.get(roomId);
      if (!room) return sendJson(res, 404, { error: 'Ruang tidak ditemukan.' });

      if (req.method === 'GET') {
        const rows = stmts.getMessages.all(roomId).reverse().map(formatMessage);
        return sendJson(res, 200, { messages: rows });
      }
      if (req.method === 'POST') {
        const body = await readJsonBody(req);
        const content = String(body.content || '').trim().slice(0, 500);
        if (!content) return sendJson(res, 400, { error: 'Pesan kosong.' });
        const userName = String(body.user_name || 'Pengguna').trim().slice(0, 60);
        const userAvatar = body.user_avatar ? String(body.user_avatar).slice(0, 400) : null;
        const replyId = body.reply_to_id ? Number(body.reply_to_id) : (body.reply_to ? Number(body.reply_to) : null);
        const replyName = body.reply_to_name ? String(body.reply_to_name).slice(0, 60) : null;
        const replyContent = body.reply_to_content ? String(body.reply_to_content).slice(0, 140) : null;
        const now = Date.now();
        const info = stmts.insertMessage.run(
          roomId, user.id, userName, userAvatar, content, replyId, replyName, replyContent, now
        );
        const created = formatMessage(stmts.getMessage.get(Number(info.lastInsertRowid), roomId));
        const set = roomClients.get(roomId);
        if (set) {
          for (const c of set) {
            if (c.userId === user.id) c.lastChatAt = now;
          }
        }
        broadcastRoom(roomId, { type: 'message_new', message: created });
        return sendJson(res, 201, { message: created });
      }
    }

    const msgItemMatch = pathname.match(/^\/rooms\/([a-z0-9_-]{3,24})\/messages\/(\d+)$/i);
    if (msgItemMatch && req.method === 'DELETE') {
      const roomId = msgItemMatch[1];
      const mid = Number(msgItemMatch[2]);
      const room = stmts.getRoom.get(roomId);
      if (!room) return sendJson(res, 404, { error: 'Ruang tidak ditemukan.' });
      const msgRow = stmts.getMessage.get(mid, roomId);
      if (!msgRow) return sendJson(res, 404, { error: 'Pesan tidak ditemukan.' });
      if (msgRow.user_id !== user.id && room.host_id !== user.id) {
        return sendJson(res, 403, { error: 'Tidak punya izin menghapus pesan.' });
      }
      stmts.deleteMessage.run(mid, roomId);
      broadcastRoom(roomId, { type: 'message_delete', id: mid });
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'Internal error' });
  }
});

server.on('upgrade', async (req, socket) => {
  try {
    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    let pathname = parsedUrl.pathname;
    if (pathname.startsWith('/api/nobar')) pathname = pathname.slice('/api/nobar'.length) || '/';
    if (pathname.startsWith('/nobar-api')) pathname = pathname.slice('/nobar-api'.length) || '/';

    if (pathname !== '/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    const roomId = parsedUrl.searchParams.get('room') || '';
    const token = parsedUrl.searchParams.get('token') || '';
    const apikey = parsedUrl.searchParams.get('apikey') || '';
    const name = (parsedUrl.searchParams.get('name') || 'Pengguna').slice(0, 60);
    const avatar = parsedUrl.searchParams.get('avatar') ? parsedUrl.searchParams.get('avatar').slice(0, 400) : null;

    const room = stmts.getRoom.get(roomId);
    const user = await verifyToken(token, apikey);
    if (!room || !user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    const wsKey = req.headers['sec-websocket-key'];
    if (!wsKey) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    const accept = crypto.createHash('sha1').update(wsKey + WS_GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    const client = {
      socket,
      roomId,
      userId: user.id,
      name,
      avatar,
      isHost: room.host_id === user.id,
      joinedAt: Date.now(),
      lastChatAt: 0,
      closed: false
    };

    if (!roomClients.has(roomId)) roomClients.set(roomId, new Set());
    roomClients.get(roomId).add(client);
    console.log(`[ws] join room=${roomId} user=${user.id.slice(0, 8)} host=${client.isHost} clients=${roomClients.get(roomId).size}`);
    attachWsParser(client);

    wsSend(client, {
      type: 'init',
      room: formatRoom(room),
      participants: getPresenceList(roomId),
      serverNow: Date.now()
    });
    broadcastPresence(roomId);
  } catch {
    try { socket.destroy(); } catch {}
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[ebdroom-nobar] listening on http://${HOST}:${PORT} (db: ${DB_PATH})`);
});
