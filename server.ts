import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  AvatarSpec,
  CakeBatter,
  CakeCardType,
  CakeIcing,
  CakePattern,
  CakeShape,
  CakeSpec,
  CakeSyncAction,
  CakeTopper,
  CakeTopping,
  Difficulty,
  GameMode,
  RemotePlayerInfo,
  RoomChatMsg,
  SharedCakeSnapshot,
} from './src/game/types.ts';

interface ClientConn {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  alive: boolean;
}

interface RoomPlayer extends RemotePlayerInfo {
  connId: string;
}

interface ServerRoom {
  code: string;
  createdAt: number;
  players: Map<string, RoomPlayer>;
  chat: RoomChatMsg[];
  sharedCake: SharedCakeSnapshot;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

const PORT = Number(process.env.PORT) || 3000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_MODES = new Set<GameMode>(['avatar', 'town', 'cakes', 'bookshop', 'exchange']);

const rooms = new Map<string, ServerRoom>();
const connections = new Map<string, ClientConn>();

function nowTimeStr(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 24; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return randomUUID().slice(0, 6).toUpperCase();
}

function sanitizeName(raw: unknown, fallback = 'Player'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 16);
  return cleaned || fallback;
}

function sanitizeAvatar(raw: unknown, fallbackName = 'Player'): AvatarSpec {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    name: sanitizeName(obj.name, fallbackName),
    skinColor: typeof obj.skinColor === 'number' && Number.isFinite(obj.skinColor) ? obj.skinColor : 0x7c3aed,
    hat: typeof obj.hat === 'number' && Number.isFinite(obj.hat) ? Math.abs(Math.floor(obj.hat)) % 5 : 0,
    eyes: typeof obj.eyes === 'number' && Number.isFinite(obj.eyes) ? Math.abs(Math.floor(obj.eyes)) % 5 : 0,
    nose: typeof obj.nose === 'number' && Number.isFinite(obj.nose) ? Math.abs(Math.floor(obj.nose)) % 5 : 0,
    mouth: typeof obj.mouth === 'number' && Number.isFinite(obj.mouth) ? Math.abs(Math.floor(obj.mouth)) % 5 : 0,
    outfit: typeof obj.outfit === 'number' && Number.isFinite(obj.outfit) ? Math.abs(Math.floor(obj.outfit)) % 5 : 0,
  };
}

function defaultSharedCake(initial?: Partial<SharedCakeSnapshot> | null): SharedCakeSnapshot {
  const target: CakeSpec = initial?.target ?? {
    shape: 'round',
    batter: 'vanilla',
    tiers: 1,
    icing: 'pink',
    pattern: 'solid',
    topping: 'sprinkles',
    topper: 'cherry',
    cakeCard: 'none',
    cakeText: '',
  };
  return {
    difficulty: initial?.difficulty ?? 'beginner',
    freeBake: Boolean(initial?.freeBake),
    target: { ...target },
    current: initial?.current
      ? { ...initial.current }
      : { tiers: target.tiers, pattern: 'solid', cakeCard: 'none', cakeText: '' },
    activeStation: typeof initial?.activeStation === 'number' ? initial.activeStation : 0,
    conveyorRunning: initial?.conveyorRunning ?? true,
    cakesCompleted: typeof initial?.cakesCompleted === 'number' ? initial.cakesCompleted : 0,
    mistakes: typeof initial?.mistakes === 'number' ? initial.mistakes : 0,
    seq: 0,
  };
}

function serializePlayers(room: ServerRoom): RemotePlayerInfo[] {
  return Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    mode: p.mode,
    x: p.x,
    z: p.z,
    yaw: p.yaw,
    moving: p.moving,
  }));
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: ServerRoom, payload: Record<string, unknown>, excludeConnId?: string) {
  const raw = JSON.stringify(payload);
  for (const player of room.players.values()) {
    if (excludeConnId && player.connId === excludeConnId) continue;
    const conn = connections.get(player.connId);
    if (conn && conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(raw);
    }
  }
}

function pushSystemMessage(room: ServerRoom, text: string): RoomChatMsg {
  const msg: RoomChatMsg = {
    id: randomUUID(),
    playerId: 'system',
    senderName: 'Room',
    skinColor: 0x64748b,
    text,
    time: nowTimeStr(),
    system: true,
  };
  room.chat.push(msg);
  if (room.chat.length > 60) room.chat.shift();
  return msg;
}

function leaveCurrentRoom(conn: ClientConn) {
  if (!conn.roomCode) return;
  const room = rooms.get(conn.roomCode);
  conn.roomCode = null;
  if (!room) return;

  const existing = room.players.get(conn.id);
  if (!existing) return;
  room.players.delete(conn.id);

  const sysMsg = pushSystemMessage(room, `${existing.name} left the room.`);
  broadcastRoom(room, {
    type: 'room:player_left',
    playerId: existing.id,
    players: serializePlayers(room),
    chatMessage: sysMsg,
  });

  if (room.players.size === 0) {
    if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
    room.cleanupTimer = setTimeout(() => {
      const current = rooms.get(room.code);
      if (current && current.players.size === 0) {
        rooms.delete(room.code);
      }
    }, 60_000);
  }
}

function applyCakeMutation(
  room: ServerRoom,
  action: CakeSyncAction,
  payload: Record<string, unknown>
) {
  const sc = room.sharedCake;
  sc.seq += 1;

  switch (action) {
    case 'setDifficulty': {
      const d = payload.difficulty;
      if (d === 'beginner' || d === 'intermediate' || d === 'advanced') {
        sc.difficulty = d as Difficulty;
      }
      if (payload.target && typeof payload.target === 'object') {
        sc.target = { ...(payload.target as CakeSpec) };
      }
      sc.current = { tiers: sc.target.tiers, pattern: 'solid', cakeCard: 'none', cakeText: '' };
      sc.activeStation = 0;
      sc.cakesCompleted = 0;
      sc.mistakes = 0;
      break;
    }
    case 'toggleFreeBake':
      sc.freeBake = Boolean(payload.freeBake);
      break;
    case 'selectStation':
      if (typeof payload.index === 'number') {
        sc.activeStation = Math.max(0, Math.min(6, Math.floor(payload.index)));
      }
      break;
    case 'moveNext':
      sc.conveyorRunning = true;
      if (typeof payload.activeStation === 'number') {
        sc.activeStation = Math.max(0, Math.min(6, Math.floor(payload.activeStation)));
      } else {
        sc.activeStation = (sc.activeStation + 1) % 7;
      }
      break;
    case 'toggleConveyor':
      sc.conveyorRunning = Boolean(payload.conveyorRunning);
      break;
    case 'applyShape':
      sc.activeStation = 0;
      sc.current.shape = payload.shape as CakeShape;
      break;
    case 'applyBatter':
      sc.activeStation = 1;
      if (!sc.current.shape) sc.current.shape = sc.target.shape;
      sc.current.batter = payload.batter as CakeBatter;
      break;
    case 'applyTiers':
      sc.activeStation = 1;
      if (payload.tiers === 1 || payload.tiers === 2 || payload.tiers === 3) {
        sc.current.tiers = payload.tiers;
      }
      break;
    case 'applyIcing':
      sc.activeStation = 2;
      if (!sc.current.shape) sc.current.shape = sc.target.shape;
      if (!sc.current.batter) sc.current.batter = sc.target.batter;
      sc.current.icing = payload.icing as CakeIcing;
      break;
    case 'applyPattern':
      sc.activeStation = 3;
      if (!sc.current.shape) sc.current.shape = sc.target.shape;
      if (!sc.current.batter) sc.current.batter = sc.target.batter;
      if (!sc.current.icing) sc.current.icing = sc.target.icing;
      sc.current.pattern = payload.pattern as CakePattern;
      break;
    case 'applyTopping':
      sc.activeStation = 4;
      if (!sc.current.shape) sc.current.shape = sc.target.shape;
      if (!sc.current.batter) sc.current.batter = sc.target.batter;
      if (!sc.current.icing) sc.current.icing = sc.target.icing;
      sc.current.topping = payload.topping as CakeTopping;
      break;
    case 'applyTopper':
      sc.activeStation = 5;
      if (!sc.current.shape) sc.current.shape = sc.target.shape;
      if (!sc.current.batter) sc.current.batter = sc.target.batter;
      if (!sc.current.icing) sc.current.icing = sc.target.icing;
      sc.current.topper = payload.topper as CakeTopper;
      break;
    case 'applyCard':
      sc.activeStation = 5;
      if (!sc.current.shape) sc.current.shape = sc.target.shape;
      if (!sc.current.batter) sc.current.batter = sc.target.batter;
      if (!sc.current.icing) sc.current.icing = sc.target.icing;
      sc.current.cakeCard = payload.card as CakeCardType;
      break;
    case 'setText':
      sc.current.cakeText = typeof payload.text === 'string' ? payload.text.slice(0, 16) : '';
      break;
    case 'resetPlate':
      sc.activeStation = 0;
      sc.current = { tiers: sc.target.tiers, pattern: 'solid', cakeCard: 'none', cakeText: '' };
      break;
    case 'deliverSuccess':
      sc.cakesCompleted += 1;
      sc.activeStation = 6;
      break;
    case 'deliverFail':
      sc.mistakes += 1;
      sc.activeStation = 6;
      break;
    case 'newOrder':
      if (payload.target && typeof payload.target === 'object') {
        sc.target = { ...(payload.target as CakeSpec) };
      }
      sc.current = { tiers: sc.target.tiers, pattern: 'solid', cakeCard: 'none', cakeText: '' };
      sc.activeStation = 0;
      break;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, connections: connections.size });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const connId = randomUUID();
    const conn: ClientConn = {
      id: connId,
      ws,
      roomCode: null,
      alive: true,
    };
    connections.set(connId, conn);

    ws.on('pong', () => {
      conn.alive = true;
    });

    ws.on('message', (rawBuf) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(String(rawBuf)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = data.type;
      if (typeof type !== 'string') return;

      if (type === 'room:create') {
        leaveCurrentRoom(conn);
        const avatar = sanitizeAvatar(data.avatar);
        const code = generateRoomCode();
        const player: RoomPlayer = {
          connId,
          id: connId,
          name: avatar.name,
          avatar,
          mode: 'town',
          x: 0,
          z: 4.8,
          yaw: Math.PI,
          moving: false,
        };
        const room: ServerRoom = {
          code,
          createdAt: Date.now(),
          players: new Map([[connId, player]]),
          chat: [],
          sharedCake: defaultSharedCake(
            (data.sharedCake as Partial<SharedCakeSnapshot> | undefined) ?? null
          ),
          cleanupTimer: null,
        };
        pushSystemMessage(room, `${player.name} created room ${code}.`);
        rooms.set(code, room);
        conn.roomCode = code;

        sendJson(ws, {
          type: 'room:joined',
          roomCode: code,
          playerId: connId,
          players: serializePlayers(room),
          chat: room.chat,
          sharedCake: room.sharedCake,
        });
        return;
      }

      if (type === 'room:join') {
        const rawCode = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
        if (!rawCode) {
          sendJson(ws, { type: 'room:error', message: 'Please enter a room code.' });
          return;
        }
        const room = rooms.get(rawCode);
        if (!room) {
          sendJson(ws, {
            type: 'room:error',
            message: `Room "${rawCode}" was not found. Double-check the code or create a new room.`,
          });
          return;
        }
        if (room.cleanupTimer) {
          clearTimeout(room.cleanupTimer);
          room.cleanupTimer = null;
        }
        leaveCurrentRoom(conn);

        const avatar = sanitizeAvatar(data.avatar);
        const player: RoomPlayer = {
          connId,
          id: connId,
          name: avatar.name,
          avatar,
          mode: 'town',
          x: 0,
          z: 4.8,
          yaw: Math.PI,
          moving: false,
        };
        room.players.set(connId, player);
        conn.roomCode = room.code;

        const sysMsg = pushSystemMessage(room, `${player.name} joined the room!`);
        sendJson(ws, {
          type: 'room:joined',
          roomCode: room.code,
          playerId: connId,
          players: serializePlayers(room),
          chat: room.chat,
          sharedCake: room.sharedCake,
        });
        broadcastRoom(
          room,
          {
            type: 'room:player_joined',
            player: {
              id: player.id,
              name: player.name,
              avatar: player.avatar,
              mode: player.mode,
              x: player.x,
              z: player.z,
              yaw: player.yaw,
              moving: player.moving,
            },
            players: serializePlayers(room),
            chatMessage: sysMsg,
          },
          connId
        );
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(conn);
        sendJson(ws, { type: 'room:left' });
        return;
      }

      if (!conn.roomCode) return;
      const room = rooms.get(conn.roomCode);
      if (!room) return;
      const player = room.players.get(connId);
      if (!player) return;

      if (type === 'player:update') {
        const nextMode = data.mode as GameMode;
        if (VALID_MODES.has(nextMode)) player.mode = nextMode;
        if (typeof data.x === 'number' && Number.isFinite(data.x)) player.x = data.x;
        if (typeof data.z === 'number' && Number.isFinite(data.z)) player.z = data.z;
        if (typeof data.yaw === 'number' && Number.isFinite(data.yaw)) player.yaw = data.yaw;
        player.moving = Boolean(data.moving);
        if (data.avatar && typeof data.avatar === 'object') {
          player.avatar = sanitizeAvatar(data.avatar, player.name);
          player.name = player.avatar.name;
        }
        broadcastRoom(
          room,
          {
            type: 'player:moved',
            player: {
              id: player.id,
              name: player.name,
              avatar: player.avatar,
              mode: player.mode,
              x: player.x,
              z: player.z,
              yaw: player.yaw,
              moving: player.moving,
            },
          },
          connId
        );
        return;
      }

      if (type === 'chat:send') {
        const rawText = typeof data.text === 'string' ? data.text.trim().slice(0, 180) : '';
        if (!rawText) return;
        const msg: RoomChatMsg = {
          id: randomUUID(),
          playerId: player.id,
          senderName: player.name,
          skinColor: player.avatar.skinColor,
          text: rawText,
          time: nowTimeStr(),
        };
        room.chat.push(msg);
        if (room.chat.length > 60) room.chat.shift();
        broadcastRoom(room, { type: 'chat:message', message: msg });
        return;
      }

      if (type === 'cake:action') {
        const action = data.action as CakeSyncAction;
        if (typeof action !== 'string') return;
        const payload =
          data.payload && typeof data.payload === 'object'
            ? (data.payload as Record<string, unknown>)
            : {};
        applyCakeMutation(room, action, payload);
        broadcastRoom(
          room,
          {
            type: 'cake:sync',
            actorId: player.id,
            actorName: player.name,
            action,
            payload,
            sharedCake: room.sharedCake,
          },
          connId
        );
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(conn);
      connections.delete(connId);
    });
  });

  const heartbeat = setInterval(() => {
    for (const conn of connections.values()) {
      if (!conn.alive) {
        conn.ws.terminate();
        leaveCurrentRoom(conn);
        connections.delete(conn.id);
        continue;
      }
      conn.alive = false;
      if (conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.ping();
      }
    }
  }, 25_000);

  server.on('close', () => clearInterval(heartbeat));

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Purble Place server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
