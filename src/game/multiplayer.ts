import type {
  AvatarSpec,
  CakeSyncAction,
  GameMode,
  RemotePlayerInfo,
  RoomChatMsg,
  SharedCakeSnapshot,
} from './types';

export interface MultiplayerCallbacks {
  onStatusChange: (
    status: 'idle' | 'connecting' | 'connected' | 'error',
    error?: string | null
  ) => void;
  onRoomJoined: (payload: {
    roomCode: string;
    playerId: string;
    players: RemotePlayerInfo[];
    chat: RoomChatMsg[];
    sharedCake: SharedCakeSnapshot;
  }) => void;
  onRoomLeft: () => void;
  onPlayersChanged: (players: RemotePlayerInfo[], chatMessage?: RoomChatMsg) => void;
  onPlayerMoved: (player: RemotePlayerInfo) => void;
  onChatMessage: (message: RoomChatMsg) => void;
  onCakeSync: (payload: {
    actorId: string;
    actorName: string;
    action: CakeSyncAction;
    payload: Record<string, unknown>;
    sharedCake: SharedCakeSnapshot;
  }) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks;
  private pendingOnOpen: (() => void) | null = null;
  private manualClose = false;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private ensureSocket(onReady: () => void) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      onReady();
      return;
    }

    this.pendingOnOpen = onReady;
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return;
    }

    this.manualClose = false;
    this.callbacks.onStatusChange('connecting', null);

    const ws = new WebSocket(this.getWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      const fn = this.pendingOnOpen;
      this.pendingOnOpen = null;
      if (fn) fn();
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;
      if (type === 'room:joined') {
        this.callbacks.onStatusChange('connected', null);
        this.callbacks.onRoomJoined({
          roomCode: String(msg.roomCode ?? ''),
          playerId: String(msg.playerId ?? ''),
          players: (msg.players as RemotePlayerInfo[]) ?? [],
          chat: (msg.chat as RoomChatMsg[]) ?? [],
          sharedCake: msg.sharedCake as SharedCakeSnapshot,
        });
      } else if (type === 'room:error') {
        this.callbacks.onStatusChange('error', String(msg.message ?? 'Could not join room.'));
      } else if (type === 'room:left') {
        this.callbacks.onRoomLeft();
      } else if (type === 'room:player_joined' || type === 'room:player_left') {
        this.callbacks.onPlayersChanged(
          (msg.players as RemotePlayerInfo[]) ?? [],
          msg.chatMessage as RoomChatMsg | undefined
        );
      } else if (type === 'player:moved') {
        if (msg.player) {
          this.callbacks.onPlayerMoved(msg.player as RemotePlayerInfo);
        }
      } else if (type === 'chat:message') {
        if (msg.message) {
          this.callbacks.onChatMessage(msg.message as RoomChatMsg);
        }
      } else if (type === 'cake:sync') {
        this.callbacks.onCakeSync({
          actorId: String(msg.actorId ?? ''),
          actorName: String(msg.actorName ?? 'Partner'),
          action: msg.action as CakeSyncAction,
          payload: (msg.payload as Record<string, unknown>) ?? {},
          sharedCake: msg.sharedCake as SharedCakeSnapshot,
        });
      }
    };

    ws.onerror = () => {
      this.callbacks.onStatusChange('error', 'Unable to connect to multiplayer server.');
    };

    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      if (!this.manualClose) {
        this.callbacks.onRoomLeft();
        this.callbacks.onStatusChange('idle', null);
      }
    };
  }

  private send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public createRoom(avatar: AvatarSpec, sharedCake: SharedCakeSnapshot) {
    this.ensureSocket(() => {
      this.send({ type: 'room:create', avatar, sharedCake });
    });
  }

  public joinRoom(code: string, avatar: AvatarSpec) {
    const clean = code.trim().toUpperCase();
    this.ensureSocket(() => {
      this.send({ type: 'room:join', code: clean, avatar });
    });
  }

  public leaveRoom() {
    this.pendingOnOpen = null;
    this.manualClose = true;
    this.send({ type: 'room:leave' });
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.callbacks.onRoomLeft();
    this.callbacks.onStatusChange('idle', null);
  }

  public sendPlayerUpdate(
    mode: GameMode,
    x: number,
    z: number,
    yaw: number,
    moving: boolean,
    avatar?: AvatarSpec
  ) {
    this.send({
      type: 'player:update',
      mode,
      x,
      z,
      yaw,
      moving,
      ...(avatar ? { avatar } : {}),
    });
  }

  public sendChat(text: string) {
    const clean = text.trim().slice(0, 180);
    if (!clean) return;
    this.send({ type: 'chat:send', text: clean });
  }

  public sendCakeAction(action: CakeSyncAction, payload: Record<string, unknown>) {
    this.send({ type: 'cake:action', action, payload });
  }

  public dispose() {
    this.leaveRoom();
  }
}
