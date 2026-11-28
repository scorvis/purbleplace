import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AVATAR_PRESETS,
  buildFirstPersonBasket,
  buildFirstPersonBookBag,
  buildFirstPersonHands,
  buildHeldIngredientProp,
  syncBasketMeshes,
  syncBookBagMeshes,
  type CakeOptionCategory,
  type FirstPersonHandsRig,
} from './models';
import { MultiplayerClient } from './multiplayer';
import { RemotePlayerManager } from './remotePlayers';
import { BOOK_CATALOG, BookShopScene } from './scenes/BookShopScene';
import { CakesScene } from './scenes/CakesScene';
import { ExchangeScene, type ExchangeActionResult } from './scenes/ExchangeScene';
import { FARM_MARKET_PRICES, TownScene } from './scenes/TownScene';
import { sound } from './sound';
import type {
  AvatarSpec,
  BasketInventory,
  BookCatalogItem,
  BuildingMode,
  CakeBatter,
  CakeCardType,
  CakeIcing,
  CakePattern,
  CakeShape,
  CakeSyncAction,
  CakeTopper,
  CakeTopping,
  Difficulty,
  FarmItemId,
  GameHudSnapshot,
  GameMode,
  MultiplayerHudState,
  MultiplayerPlayMode,
  RemotePlayerInfo,
  RoomChatMsg,
  ShopSlotKey,
} from './types';

// Pre-allocated math helpers (zero GC in render loop)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _avatarWorldPos = new THREE.Vector3();
const _lookDir = new THREE.Vector3();
const _daySky = new THREE.Color(0xdbeafe);
const _nightSky = new THREE.Color(0x0a1328);
const _dayHemiSky = new THREE.Color(0xfff6e5);
const _nightHemiSky = new THREE.Color(0x1e3a6e);
const _dayHemiGround = new THREE.Color(0x6f4324);
const _nightHemiGround = new THREE.Color(0x111827);
const _dayKeyColor = new THREE.Color(0xfff1d6);
const _nightMoonKeyColor = new THREE.Color(0x9cb8f5);
const _dayRimColor = new THREE.Color(0xfff1d6);
const _nightRimColor = new THREE.Color(0x4a6aa8);

interface ModeVisualPreset {
  sky: number;
  fogNear: number;
  fogFar: number;
}

const MODE_VISUALS: Record<GameMode, ModeVisualPreset> = {
  avatar: { sky: 0xdbeafe, fogNear: 105, fogFar: 255 },
  town: { sky: 0xdbeafe, fogNear: 105, fogFar: 255 },
  cakes: { sky: 0xfbe8ee, fogNear: 28, fogFar: 60 },
  bookshop: { sky: 0xecfdf5, fogNear: 20, fogFar: 48 },
  exchange: { sky: 0xf1f5f9, fogNear: 20, fogFar: 46 },
};

const ROOM_DEFAULTS: Record<BuildingMode, { pos: [number, number, number]; yaw: number; pitch: number }> = {
  cakes: { pos: [-0.4, 3.3, 12.2], yaw: 0.04, pitch: -0.14 },
  bookshop: { pos: [0, 2.35, 5.8], yaw: 0, pitch: -0.06 },
  exchange: { pos: [0, 2.3, 5.2], yaw: 0, pitch: -0.05 },
};

export class PurbleEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private isSoftwareGl: boolean;

  private townScene: TownScene;
  private cakesScene: CakesScene;
  private bookShopScene: BookShopScene;
  private exchangeScene: ExchangeScene;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private nightMode = false;
  private nightFactor = 0;
  private shadowFrustumSize = 13;
  private lastTownHudEmit = 0;
  private lastFarmHudEmit = 0;
  private lastEmittedTownX = 0;
  private lastEmittedTownZ = 0;
  private lastEmittedTownYaw = 0;

  private mode: GameMode = 'avatar';
  private lastBuildingVisited: BuildingMode | undefined = undefined;
  private difficulty: Difficulty = 'beginner';
  private totalScore = 0;
  private lastPointsGain = 0;
  private coins = 25;
  private lastCoinsGain = 0;
  private ownedBookIds: string[] = [];
  private bookBagIds: string[] = [];
  private basket: BasketInventory = {
    corn: 0,
    wheat: 0,
    carrots: 0,
    onions: 0,
    coconuts: 0,
    eggs: 0,
    pumpkins: 0,
    tomatoes: 0,
  };
  private avatar: AvatarSpec = { ...AVATAR_PRESETS[0] };
  private hoveredBuilding: BuildingMode | null = null;
  private hoveredFarmPlotId: FarmItemId | null = null;
  private footstepTimer = 0;

  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private lookMouseNDC = new THREE.Vector2(0, 0);
  private smoothMouseX = 0;
  private smoothMouseY = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private isDraggingView = false;
  private mouseLookEnabled = true;
  private lastDragPos = { x: 0, y: 0 };
  private lastHoverCheck = 0;

  // Orbit / Room Camera State
  private orbitYaw = 0;
  private orbitPitch = 0.26;
  private orbitDistance = 3.2;

  private roomPos = new THREE.Vector3(-0.4, 3.3, 12.2);
  private roomBaseYaw = 0.04;
  private roomBasePitch = -0.14;
  private townPos = new THREE.Vector3(0, 1.68, 6.4);
  private townBaseYaw = 0;
  private townBasePitch = -0.04;
  private roomKeys = new Set<string>();

  private currentLookTarget = new THREE.Vector3(0, 1.35, 8.4);
  private currentSkyColor = new THREE.Color(MODE_VISUALS.avatar.sky);
  private targetSkyColor = new THREE.Color(MODE_VISUALS.avatar.sky);

  // First-person baker hands in Cake Room + Carried Farm Basket in Village
  private handsRig: FirstPersonHandsRig;
  private firstPersonBasket: { root: THREE.Group; itemSlotsGroup: THREE.Group };
  private firstPersonBookBag: { root: THREE.Group; bookSlotsGroup: THREE.Group };
  private handAction: {
    active: boolean;
    category: CakeOptionCategory;
    value: string;
    progress: number;
    heldProp: THREE.Group | null;
    particleSpawnTimer: number;
  } = {
    active: false,
    category: 'icing',
    value: 'pink',
    progress: 0,
    heldProp: null,
    particleSpawnTimer: 0,
  };
  private handParticles: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];
  private particleGeo = new THREE.SphereGeometry(0.022, 8, 8);
  private isWalkingRoom = false;

  private frameId = 0;
  private disposed = false;
  private onHudUpdate: (snapshot: GameHudSnapshot) => void;
  private onContextLostChange?: (lost: boolean) => void;

  // Concurrent Multiplayer Room State
  private multiplayer: MultiplayerClient;
  private remotePlayers: RemotePlayerManager;
  private playMode: MultiplayerPlayMode = 'solo';
  private mpStatus: MultiplayerHudState['status'] = 'idle';
  private roomCode: string | null = null;
  private localPlayerId: string | null = null;
  private mpError: string | null = null;
  private roomPlayers: RemotePlayerInfo[] = [];
  private roomChat: RoomChatMsg[] = [];
  private coopNotice: string | null = null;
  private coopNoticeTimer = 0;
  private lastNetSyncMs = 0;
  private lastNetX = 0;
  private lastNetZ = 0;
  private lastNetYaw = 0;
  private lastNetMode: GameMode = 'avatar';
  private lastNetMoving = false;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: GameHudSnapshot) => void,
    onContextLostChange?: (lost: boolean) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onContextLostChange = onContextLostChange;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.currentSkyColor;
    this.scene.fog = new THREE.Fog(
      MODE_VISUALS.avatar.sky,
      MODE_VISUALS.avatar.fogNear,
      MODE_VISUALS.avatar.fogFar
    );

    const aspect =
      (container.clientWidth || window.innerWidth) /
      (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.08, 240);
    this.camera.position.set(0, 2.3, 11.4);
    this.camera.lookAt(this.currentLookTarget);
    this.scene.add(this.camera);

    this.handsRig = buildFirstPersonHands(this.avatar.skinColor);
    this.handsRig.root.visible = false;
    this.camera.add(this.handsRig.root);

    this.firstPersonBasket = buildFirstPersonBasket();
    this.firstPersonBasket.root.position.set(-0.34, -0.25, -0.52);
    this.firstPersonBasket.root.rotation.set(0.14, 0.25, -0.08);
    this.firstPersonBasket.root.visible = false;
    this.camera.add(this.firstPersonBasket.root);

    this.firstPersonBookBag = buildFirstPersonBookBag();
    this.firstPersonBookBag.root.position.set(-0.35, -0.24, -0.52);
    this.firstPersonBookBag.root.rotation.set(0.12, 0.24, -0.06);
    this.firstPersonBookBag.root.visible = false;
    this.camera.add(this.firstPersonBookBag.root);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.46;
    pmrem.dispose();

    // Warm High-contrast 3-Point Rig (prevents cool blue wash on brown wooden ground)
    this.hemiLight = new THREE.HemisphereLight(0xfff6e5, 0x6f4324, 0.44);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    this.keyLight.position.set(8, 14, 9);
    this.keyLight.castShadow = true;
    const shadowSize = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 65;
    const d = this.shadowFrustumSize;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.radius = 1.3;
    this.keyLight.shadow.bias = -0.0003;
    this.keyLight.shadow.normalBias = 0.015;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0xfff1d6, 0.24);
    this.rimLight.position.set(-10, 8, -12);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const emitUpdate = () => this.emitHud();

    this.townScene = new TownScene(
      maxAniso,
      this.avatar,
      (room) => this.enterRoomAfterDoorFlip(room),
      emitUpdate
    );
    this.cakesScene = new CakesScene(
      maxAniso,
      emitUpdate,
      (pts) => this.addPoints(pts),
      (cat, val) => this.triggerHandPickup(cat, val),
      () => this.setMode('town'),
      (c) => this.addCoins(c),
      (action, payload) => this.handleLocalCoopCakeAction(action, payload)
    );
    this.bookShopScene = new BookShopScene(
      maxAniso,
      emitUpdate,
      () => this.setMode('town'),
      (book) => this.pickBookInternal(book),
      () => this.checkoutBookBagInternal(),
      (book) => this.returnBookInternal(book)
    );
    this.exchangeScene = new ExchangeScene(
      maxAniso,
      emitUpdate,
      () => this.setMode('town'),
      () => this.sellAllFarmBasketInternal(),
      (itemId) => this.sellFarmItemInternal(itemId),
      () => this.sellFirstOwnedBookInternal(),
      () => this.redeemPointsInternal()
    );

    this.remotePlayers = new RemotePlayerManager({
      town: this.townScene.root,
      cakes: this.cakesScene.root,
      bookshop: this.bookShopScene.root,
      exchange: this.exchangeScene.root,
    });

    this.multiplayer = new MultiplayerClient({
      onStatusChange: (status, error) => {
        this.mpStatus = status;
        if (error !== undefined) this.mpError = error;
        this.emitHud();
      },
      onRoomJoined: ({ roomCode, playerId, players, chat, sharedCake }) => {
        this.playMode = 'room';
        this.roomCode = roomCode;
        this.localPlayerId = playerId;
        this.mpError = null;
        this.roomPlayers = players;
        this.roomChat = chat;
        if (sharedCake) {
          this.cakesScene.applySharedSnapshot(sharedCake);
          this.difficulty = sharedCake.difficulty;
        }
        this.remotePlayers.syncPlayers(players, playerId);
        if (this.mode === 'avatar') {
          this.enterVillageNow();
        } else {
          this.broadcastPlayerPose(true);
        }
        this.emitHud();
      },
      onRoomLeft: () => {
        this.playMode = 'solo';
        this.roomCode = null;
        this.localPlayerId = null;
        this.roomPlayers = [];
        this.roomChat = [];
        this.coopNotice = null;
        this.remotePlayers.syncPlayers([], null);
        this.emitHud();
      },
      onPlayersChanged: (players, chatMessage) => {
        this.roomPlayers = players;
        if (chatMessage) {
          this.roomChat = [...this.roomChat.slice(-59), chatMessage];
        }
        this.remotePlayers.syncPlayers(players, this.localPlayerId);
        this.emitHud();
      },
      onPlayerMoved: (player) => {
        const idx = this.roomPlayers.findIndex((p) => p.id === player.id);
        if (idx >= 0) {
          const next = [...this.roomPlayers];
          next[idx] = player;
          this.roomPlayers = next;
        } else {
          this.roomPlayers = [...this.roomPlayers, player];
        }
        this.remotePlayers.updateSinglePlayer(player, this.localPlayerId);
        if (this.mode === 'town' && player.mode === 'town') {
          this.emitHud();
        }
      },
      onChatMessage: (message) => {
        this.roomChat = [...this.roomChat.slice(-59), message];
        if (message.playerId !== this.localPlayerId && !message.system) {
          sound.pop();
          this.remotePlayers.showChatBubble(
            message.playerId,
            message.senderName,
            message.skinColor,
            message.text
          );
        }
        this.emitHud();
      },
      onCakeSync: ({ actorId, actorName, action, payload, sharedCake }) => {
        if (actorId === this.localPlayerId) return;
        this.cakesScene.applyRemoteCakeAction(action, payload, actorName, sharedCake);
        this.difficulty = this.cakesScene.state.freeBake
          ? this.difficulty
          : sharedCake.difficulty;
        this.coopNotice = `${actorName}: ${this.describeCoopAction(action, payload)}`;
        this.coopNoticeTimer = 3.6;
        this.emitHud();
      },
    });

    this.scene.add(this.townScene.root);
    this.scene.add(this.cakesScene.root);
    this.scene.add(this.bookShopScene.root);
    this.scene.add(this.exchangeScene.root);
    this.syncActiveSceneVisibility();

    this.raycaster.layers.set(1);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resetCamera();
    this.emitHud();
    this.startLoop();
  }

  private addPoints(pts: number) {
    if (pts <= 0) return;
    this.totalScore += pts;
    this.lastPointsGain = pts;
  }

  private addCoins(amount: number) {
    if (amount <= 0) return;
    this.coins += amount;
    this.lastCoinsGain = amount;
    this.emitHud();
  }

  private getBasketCount(): number {
    return (Object.values(this.basket) as number[]).reduce((sum, v) => sum + v, 0);
  }

  private syncBasketVisuals() {
    syncBasketMeshes(this.firstPersonBasket.itemSlotsGroup, this.basket);
    this.firstPersonBasket.root.visible = this.mode === 'town' && this.getBasketCount() > 0;
  }

  private syncBookBagVisuals() {
    syncBookBagMeshes(this.firstPersonBookBag.bookSlotsGroup, this.bookBagIds, BOOK_CATALOG);
    this.firstPersonBookBag.root.visible =
      this.mode === 'bookshop' && this.bookBagIds.length > 0;
    this.bookShopScene.syncBagDisplay(this.bookBagIds, this.ownedBookIds);
  }

  private pickBookInternal(
    book: BookCatalogItem
  ): { ok: boolean; picked: boolean; message: string } {
    if (this.ownedBookIds.includes(book.id)) {
      sound.error();
      return {
        ok: false,
        picked: false,
        message: `You already own "${book.title}"! Return it or trade it at City Exchange.`,
      };
    }
    if (this.bookBagIds.includes(book.id)) {
      sound.pop();
      return {
        ok: true,
        picked: false,
        message: `"${book.title}" is already in your Book Bag! Walk to the Cash Register & press [E] to buy.`,
      };
    }
    this.bookBagIds = [...this.bookBagIds, book.id];
    this.syncBookBagVisuals();
    sound.bookPick();
    this.emitHud();
    return {
      ok: true,
      picked: true,
      message: `Picked "${book.title}" (${book.priceCoins}c) into your bag! Go to the Billing Spot [E] to buy.`,
    };
  }

  private checkoutBookBagInternal(): { ok: boolean; message: string } {
    if (this.bookBagIds.length === 0) {
      sound.error();
      return {
        ok: false,
        message: 'Your Book Bag is empty! Walk up to any book and press [P] (or click) to pick it first.',
      };
    }
    const bagItems = BOOK_CATALOG.filter((b) => this.bookBagIds.includes(b.id));
    const totalCost = bagItems.reduce((sum, b) => sum + b.priceCoins, 0);
    if (this.coins < totalCost) {
      sound.error();
      return {
        ok: false,
        message: `Bag total is ${totalCost} Coins (you have ${this.coins}). Bake cakes, sell farm goods, or remove a book from bag!`,
      };
    }
    this.coins -= totalCost;
    this.ownedBookIds = [...this.ownedBookIds, ...this.bookBagIds];
    this.bookBagIds = [];
    this.syncBookBagVisuals();
    sound.cashRegister();
    sound.coinEarn();
    this.emitHud();
    return {
      ok: true,
      message: `Billed & bought ${bagItems.length} book${bagItems.length > 1 ? 's' : ''} for ${totalCost} Coins! Receipt printed.`,
    };
  }

  private returnBookInternal(book: BookCatalogItem): { ok: boolean; message: string } {
    if (!this.ownedBookIds.includes(book.id)) {
      sound.error();
      return { ok: false, message: `You don't own "${book.title}" to return.` };
    }
    this.ownedBookIds = this.ownedBookIds.filter((id) => id !== book.id);
    this.coins += book.sellCoins;
    this.lastCoinsGain = book.sellCoins;
    this.syncBookBagVisuals();
    sound.cashRegister();
    this.emitHud();
    return {
      ok: true,
      message: `Returned "${book.title}" and refunded ${book.sellCoins} Coins!`,
    };
  }

  private sellAllFarmBasketInternal(): ExchangeActionResult {
    const entries = Object.entries(this.basket) as [FarmItemId, number][];
    let totalItems = 0;
    let totalPayout = 0;
    for (const [itemId, qty] of entries) {
      if (qty > 0) {
        totalItems += qty;
        totalPayout += qty * FARM_MARKET_PRICES[itemId].marketPrice;
      }
    }
    if (totalItems === 0) {
      sound.error();
      return {
        ok: false,
        coins: 0,
        message: 'Your farm basket is empty! Visit Purble Valley Farm (west road) to buy cheap crops & eggs.',
      };
    }
    this.basket = {
      corn: 0,
      wheat: 0,
      carrots: 0,
      onions: 0,
      coconuts: 0,
      eggs: 0,
      pumpkins: 0,
      tomatoes: 0,
    };
    this.coins += totalPayout;
    this.lastCoinsGain = totalPayout;
    this.exchangeScene.state.totalEarnedCoins += totalPayout;
    this.syncBasketVisuals();
    this.exchangeScene.syncBasketBoard(this.basket);
    sound.cashRegister();
    this.emitHud();
    return {
      ok: true,
      coins: totalPayout,
      message: `Sold ${totalItems} farm item${totalItems > 1 ? 's' : ''} at city market prices for +${totalPayout} Coins!`,
    };
  }

  private sellFarmItemInternal(itemId: FarmItemId): ExchangeActionResult {
    const qty = this.basket[itemId] ?? 0;
    const meta = FARM_MARKET_PRICES[itemId];
    if (qty <= 0) {
      sound.error();
      return {
        ok: false,
        coins: 0,
        message: `You don't have any ${meta.label} in your basket yet!`,
      };
    }
    const payout = qty * meta.marketPrice;
    this.basket[itemId] = 0;
    this.coins += payout;
    this.lastCoinsGain = payout;
    this.exchangeScene.state.totalEarnedCoins += payout;
    this.syncBasketVisuals();
    this.exchangeScene.syncBasketBoard(this.basket);
    sound.cashRegister();
    this.emitHud();
    return {
      ok: true,
      coins: payout,
      message: `Sold ${qty} ${meta.label} for +${payout} Coins (${meta.marketPrice}c each)!`,
    };
  }

  private sellBookByIdInternal(bookId: string): ExchangeActionResult {
    if (!this.ownedBookIds.includes(bookId)) {
      sound.error();
      return { ok: false, coins: 0, message: 'No matching owned book to sell at the appraisal desk.' };
    }
    const book = BOOK_CATALOG.find((b) => b.id === bookId);
    if (!book) return { ok: false, coins: 0, message: 'Book record not found.' };
    const payout = book.sellCoins + 2; // City Exchange collector premium
    this.ownedBookIds = this.ownedBookIds.filter((id) => id !== bookId);
    this.coins += payout;
    this.lastCoinsGain = payout;
    this.exchangeScene.state.totalEarnedCoins += payout;
    this.syncBookBagVisuals();
    sound.cashRegister();
    this.emitHud();
    return {
      ok: true,
      coins: payout,
      message: `Sold "${book.title}" at the City Exchange for +${payout} Coins!`,
    };
  }

  private sellFirstOwnedBookInternal(): ExchangeActionResult {
    if (this.ownedBookIds.length === 0) {
      sound.error();
      return {
        ok: false,
        coins: 0,
        message: 'You have no owned books yet! Buy books at Page & Leaf Book Shop first.',
      };
    }
    return this.sellBookByIdInternal(this.ownedBookIds[0]);
  }

  private redeemPointsInternal(): ExchangeActionResult {
    if (this.totalScore < 100) {
      sound.error();
      return {
        ok: false,
        coins: 0,
        message: `Need 100 Points to mint 10 Coins (currently ${this.totalScore} Pts). Bake cakes for more Points!`,
      };
    }
    this.totalScore -= 100;
    this.coins += 10;
    this.lastCoinsGain = 10;
    this.exchangeScene.state.totalEarnedCoins += 10;
    sound.cashRegister();
    this.emitHud();
    return {
      ok: true,
      coins: 10,
      message: 'Minted 100 Points into +10 Gold Coins!',
    };
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    sound.unlock();
    if (e.code === 'Escape') {
      e.preventDefault();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      this.toggleMouseLook();
      return;
    }

    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }

    if (e.code === 'KeyN') {
      e.preventDefault();
      this.toggleNightMode();
      return;
    }

    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (this.mode === 'town') {
      this.roomKeys.add(e.code);
      if ((e.code === 'KeyE' || e.code === 'Enter') && this.townScene.nearbyBuilding) {
        this.townScene.triggerEnterBuilding(this.townScene.nearbyBuilding);
      } else if (e.code === 'KeyF') {
        const farmHud = this.townScene.getFarmHudState(this.townPos.x, this.townPos.z);
        if (farmHud.focusedPlot) {
          this.harvestFarmPlot(farmHud.focusedPlot.id);
        }
      }
    } else if (this.mode === 'cakes' || this.mode === 'bookshop' || this.mode === 'exchange') {
      this.roomKeys.add(e.code);
      if (this.mode === 'cakes' && e.code === 'Space') {
        e.preventDefault();
        this.cakesScene.moveConveyorNext();
      } else if (this.mode === 'bookshop' && e.code === 'KeyP') {
        e.preventDefault();
        this.bookShopScene.pickNearbyOrHoveredBook();
      } else if (
        this.mode === 'bookshop' &&
        e.code === 'KeyE' &&
        this.bookShopScene.state.nearBillingSpot
      ) {
        e.preventDefault();
        this.bookShopScene.confirmCheckoutBag();
      } else if (
        this.mode === 'exchange' &&
        e.code === 'KeyE' &&
        this.exchangeScene.state.nearCounter
      ) {
        e.preventDefault();
        this.exchangeScene.triggerSellAllFarm();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.townScene.setKey(e.code, false);
    this.roomKeys.delete(e.code);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLostChange?.(true);
  };

  private onContextRestored = () => {
    this.onContextLostChange?.(false);
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private updateMouseNDC(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    if (this.mouseLookEnabled) {
      this.lookMouseNDC.copy(this.mouse);
    }
  }

  public toggleMouseLook(force?: boolean) {
    const next = force ?? !this.mouseLookEnabled;
    if (next === this.mouseLookEnabled) return;

    if (!next) {
      // Absorb current smooth mouse offset into base angles so view freezes cleanly in place
      if (this.mode === 'avatar') {
        this.orbitYaw -= this.smoothMouseX * 0.9;
        this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + this.smoothMouseY * 0.25, 0.05, 0.85);
      } else if (this.mode === 'town') {
        this.townBaseYaw -= this.smoothMouseX * 1.25;
        this.townBasePitch = THREE.MathUtils.clamp(
          this.townBasePitch + this.smoothMouseY * 0.36,
          -0.72,
          0.62
        );
      } else {
        this.roomBaseYaw -= this.smoothMouseX * 1.35;
        this.roomBasePitch = THREE.MathUtils.clamp(
          this.roomBasePitch + this.smoothMouseY * 0.48,
          -1.25,
          0.72
        );
      }
      this.lookMouseNDC.set(0, 0);
      this.smoothMouseX = 0;
      this.smoothMouseY = 0;
    } else {
      this.lookMouseNDC.copy(this.mouse);
    }

    this.mouseLookEnabled = next;
    sound.click();
    this.emitHud();
  }

  public toggleNightMode(force?: boolean) {
    const next = force ?? !this.nightMode;
    if (next === this.nightMode) return;
    this.nightMode = next;
    sound.click();
    if (this.mode === 'town' || this.mode === 'avatar') {
      this.targetSkyColor.setHex(this.nightMode ? 0x0a1328 : MODE_VISUALS[this.mode].sky);
    }
    this.emitHud();
  }

  private getActiveClickables(): THREE.Object3D[] {
    switch (this.mode) {
      case 'avatar':
        return [];
      case 'town':
        return this.townScene.getClickables();
      case 'cakes':
        return this.cakesScene.getClickables();
      case 'bookshop':
        return this.bookShopScene.getClickables();
      case 'exchange':
        return this.exchangeScene.getClickables();
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    sound.unlock();
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
    this.lastDragPos.x = e.clientX;
    this.lastDragPos.y = e.clientY;
    this.isDraggingView = true;
  };

  private onPointerLeave = () => {
    this.isDraggingView = false;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (this.mode === 'avatar') {
      this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + e.deltaY * 0.003, 2.2, 5.5);
    } else {
      this.camera.fov = THREE.MathUtils.clamp(this.camera.fov + e.deltaY * 0.025, 34, 64);
      this.camera.updateProjectionMatrix();
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    this.updateMouseNDC(e);

    if (this.isDraggingView && this.mouseLookEnabled) {
      const dx = e.clientX - this.lastDragPos.x;
      const dy = e.clientY - this.lastDragPos.y;
      this.lastDragPos.x = e.clientX;
      this.lastDragPos.y = e.clientY;

      if (this.mode === 'avatar') {
        this.orbitYaw -= dx * 0.006;
        this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.004, 0.08, 1.05);
      } else if (this.mode === 'town') {
        this.townBaseYaw -= dx * 0.0055;
        this.townBasePitch = THREE.MathUtils.clamp(this.townBasePitch - dy * 0.004, -0.75, 0.65);
      } else {
        this.roomBaseYaw -= dx * 0.0055;
        this.roomBasePitch = THREE.MathUtils.clamp(this.roomBasePitch - dy * 0.004, -1.25, 0.72);
      }
    }

    const now = performance.now();
    if (now - this.lastHoverCheck < 45) return;
    this.lastHoverCheck = now;

    if (this.mode === 'avatar') {
      this.renderer.domElement.style.cursor = this.isDraggingView ? 'grabbing' : 'default';
      return;
    }

    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.getActiveClickables(), false);

    if (this.mode === 'cakes') {
      const hitObj = hits.length > 0 ? hits[0].object : null;
      this.cakesScene.handleHover(hitObj);
      this.renderer.domElement.style.cursor = hitObj ? 'pointer' : 'default';
      return;
    }

    if (this.mode === 'bookshop') {
      const hitObj = hits.length > 0 ? hits[0].object : null;
      this.bookShopScene.handleHover(hitObj);
      this.renderer.domElement.style.cursor = hitObj ? 'pointer' : 'default';
      return;
    }

    if (this.mode === 'exchange') {
      const hitObj = hits.length > 0 ? hits[0].object : null;
      this.exchangeScene.handleHover(hitObj);
      this.renderer.domElement.style.cursor = hitObj ? 'pointer' : 'default';
      return;
    }

    if (hits.length > 0) {
      const hitObj = hits[0].object;
      const bMode = hitObj.userData.buildingMode as BuildingMode | undefined;
      const farmPlotId = hitObj.userData.farmPlotId as FarmItemId | undefined;
      this.renderer.domElement.style.cursor = bMode || farmPlotId ? 'pointer' : 'default';
      if (this.mode === 'town') {
        let changed = false;
        if ((bMode ?? null) !== this.hoveredBuilding) {
          this.hoveredBuilding = bMode ?? null;
          this.townScene.setHovered(this.hoveredBuilding);
          changed = true;
        }
        if ((farmPlotId ?? null) !== this.hoveredFarmPlotId) {
          this.hoveredFarmPlotId = farmPlotId ?? null;
          this.townScene.setHoveredFarmPlot(this.hoveredFarmPlotId);
          changed = true;
        }
        if (changed) this.emitHud();
      }
    } else {
      this.renderer.domElement.style.cursor = 'default';
      if (this.mode === 'town' && (this.hoveredBuilding !== null || this.hoveredFarmPlotId !== null)) {
        this.hoveredBuilding = null;
        this.hoveredFarmPlotId = null;
        this.townScene.setHovered(null);
        this.townScene.setHoveredFarmPlot(null);
        this.emitHud();
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    this.isDraggingView = false;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 49) return;

    this.updateMouseNDC(e);
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.getActiveClickables(), false);
    if (hits.length === 0) return;

    const hitObj = hits[0].object;
    if (this.mode === 'town') {
      const bMode = hitObj.userData.buildingMode as BuildingMode | undefined;
      const farmPlotId = hitObj.userData.farmPlotId as FarmItemId | undefined;
      if (bMode) {
        if (this.townScene.nearbyBuilding === bMode) {
          this.townScene.triggerEnterBuilding(bMode);
        } else {
          this.townScene.walkToBuilding(bMode, false);
        }
      } else if (farmPlotId) {
        this.harvestFarmPlot(farmPlotId);
      } else if (hitObj.userData.walkSurface) {
        this.townScene.walkToPoint(hits[0].point);
      }
    } else if (this.mode === 'cakes') {
      this.cakesScene.handleMeshClick(hitObj);
    } else if (this.mode === 'bookshop') {
      this.bookShopScene.handleMeshClick(hitObj);
    } else if (this.mode === 'exchange') {
      this.exchangeScene.handleMeshClick(hitObj);
    }
  };

  private syncActiveSceneVisibility() {
    const inVillageOrAvatar = this.mode === 'town' || this.mode === 'avatar';
    this.townScene.root.visible = inVillageOrAvatar;
    // Show avatar only on the opening Choose Avatar dais; in Village Square switch to First-Person POV!
    this.townScene.setAvatarVisible(this.mode === 'avatar');
    this.cakesScene.root.visible = this.mode === 'cakes';
    this.bookShopScene.root.visible = this.mode === 'bookshop';
    this.exchangeScene.root.visible = this.mode === 'exchange';
    if (this.handsRig) {
      this.handsRig.root.visible = this.mode === 'cakes';
    }
    if (this.firstPersonBasket) {
      this.firstPersonBasket.root.visible = this.mode === 'town' && this.getBasketCount() > 0;
    }
    if (this.firstPersonBookBag) {
      this.firstPersonBookBag.root.visible =
        this.mode === 'bookshop' && this.bookBagIds.length > 0;
    }
  }

  private enterRoomAfterDoorFlip(room: BuildingMode) {
    this.lastBuildingVisited = room;
    this.mode = room;
    this.hoveredBuilding = null;
    this.hoveredFarmPlotId = null;
    this.townScene.setHovered(null);
    this.townScene.setHoveredFarmPlot(null);
    this.roomKeys.clear();
    if (room === 'cakes') {
      this.cakesScene.resetExitDoor();
    } else if (room === 'bookshop') {
      this.bookShopScene.resetExitDoor();
      this.syncBookBagVisuals();
    } else if (room === 'exchange') {
      this.exchangeScene.resetExitDoor();
      this.exchangeScene.syncBasketBoard(this.basket);
    }
    this.syncActiveSceneVisibility();
    this.resetCamera();
    sound.setAmbientScene(room);
    this.broadcastPlayerPose(true);
    this.emitHud();
  }

  public setMode(newMode: GameMode) {
    if (this.mode === newMode) return;
    sound.whoosh();

    if (newMode === 'avatar') {
      this.townScene.placeAvatarOnDais();
    } else if (newMode === 'town') {
      this.townScene.placeAvatarInPlaza(this.lastBuildingVisited);
      this.townScene.getAvatarWorldPosition(_avatarWorldPos);
      this.townPos.set(_avatarWorldPos.x, 1.68, _avatarWorldPos.z);
    } else {
      this.lastBuildingVisited = newMode;
      if (newMode === 'cakes') {
        this.cakesScene.resetExitDoor();
      } else if (newMode === 'bookshop') {
        this.bookShopScene.resetExitDoor();
        this.syncBookBagVisuals();
      } else if (newMode === 'exchange') {
        this.exchangeScene.resetExitDoor();
        this.exchangeScene.syncBasketBoard(this.basket);
      }
    }

    this.mode = newMode;
    this.hoveredBuilding = null;
    this.hoveredFarmPlotId = null;
    this.townScene.setHovered(null);
    this.townScene.setHoveredFarmPlot(null);
    this.roomKeys.clear();
    this.syncActiveSceneVisibility();
    this.resetCamera();
    sound.setAmbientScene(newMode);
    this.broadcastPlayerPose(true);
    this.emitHud();
  }

  private enterVillageNow() {
    sound.unlock();
    sound.win();
    this.lastBuildingVisited = undefined;
    this.mode = 'town';
    this.townScene.placeAvatarInPlaza();
    this.townScene.getAvatarWorldPosition(_avatarWorldPos);
    this.townPos.set(_avatarWorldPos.x, 1.68, _avatarWorldPos.z);
    this.syncActiveSceneVisibility();
    this.resetCamera();
    sound.setAmbientScene('town');
    this.broadcastPlayerPose(true);
    this.emitHud();
  }

  public confirmAvatarAndEnterVillage() {
    if (this.playMode === 'room' && this.roomCode) {
      this.enterVillageNow();
      return;
    }
    this.playMode = 'solo';
    this.enterVillageNow();
  }

  public createMultiplayerRoom() {
    sound.unlock();
    sound.click();
    this.mpError = null;
    this.multiplayer.createRoom(this.avatar, this.cakesScene.getSharedSnapshot());
  }

  public joinMultiplayerRoom(code: string) {
    sound.unlock();
    sound.click();
    this.mpError = null;
    this.multiplayer.joinRoom(code, this.avatar);
  }

  public leaveMultiplayerRoom() {
    sound.click();
    this.multiplayer.leaveRoom();
  }

  public clearMultiplayerError() {
    if (this.mpError) {
      this.mpError = null;
      this.emitHud();
    }
  }

  public sendRoomChat(text: string) {
    if (!this.roomCode) return;
    this.multiplayer.sendChat(text);
  }

  private handleLocalCoopCakeAction(action: CakeSyncAction, payload: Record<string, unknown>) {
    if (this.playMode !== 'room' || !this.roomCode) return;
    this.multiplayer.sendCakeAction(action, payload);
  }

  private describeCoopAction(action: CakeSyncAction, payload: Record<string, unknown>): string {
    switch (action) {
      case 'applyShape':
        return `picked ${String(payload.shape ?? '')} pan`;
      case 'applyBatter':
        return `poured ${String(payload.batter ?? '')} batter`;
      case 'applyTiers':
        return `set ${String(payload.tiers ?? 1)} tier(s)`;
      case 'applyIcing':
        return `frosted ${String(payload.icing ?? '')} cream`;
      case 'applyPattern':
        return `piped ${String(payload.pattern ?? '')} pattern`;
      case 'applyTopping':
        return `added ${String(payload.topping ?? '')}`;
      case 'applyTopper':
        return `placed ${String(payload.topper ?? '')} topper`;
      case 'applyCard':
        return `attached ${String(payload.card ?? '')} card`;
      case 'setText':
        return `wrote "${String(payload.text ?? '')}"`;
      case 'deliverSuccess':
        return 'delivered the cake!';
      case 'deliverFail':
        return 'missed an ingredient!';
      case 'resetPlate':
        return 'cleared the plate';
      default:
        return 'updated the bakery';
    }
  }

  public setAvatarName(name: string) {
    const clean = name.slice(0, 16);
    this.avatar = { ...this.avatar, name: clean };
    if (this.roomCode) {
      this.broadcastPlayerPose(true, true);
    }
    this.emitHud();
  }

  public selectAvatarPreset(presetIndex: number) {
    const preset = AVATAR_PRESETS[presetIndex % AVATAR_PRESETS.length];
    this.avatar = { ...preset };
    sound.pop();
    this.townScene.setAvatar(this.avatar);
    this.handsRig.sleeveMats.forEach((m) => m.color.setHex(this.avatar.skinColor));
    if (this.roomCode) this.broadcastPlayerPose(true, true);
    this.emitHud();
  }

  public setAvatarSkinColor(hex: number) {
    this.avatar = { ...this.avatar, skinColor: hex };
    sound.click();
    this.townScene.setAvatar(this.avatar);
    this.handsRig.sleeveMats.forEach((m) => m.color.setHex(hex));
    if (this.roomCode) this.broadcastPlayerPose(true, true);
    this.emitHud();
  }

  public cycleAvatarTrait(slot: ShopSlotKey) {
    const next = (this.avatar[slot] + 1) % 5;
    this.avatar = { ...this.avatar, [slot]: next };
    sound.click();
    this.townScene.setAvatar(this.avatar);
    if (this.roomCode) this.broadcastPlayerPose(true, true);
    this.emitHud();
  }

  public walkToAndEnterBuilding(b: BuildingMode) {
    if (this.mode !== 'town') {
      this.setMode(b);
      return;
    }
    if (this.townScene.nearbyBuilding === b) {
      this.townScene.triggerEnterBuilding(b);
    } else {
      this.townScene.walkToBuilding(b, true);
    }
  }

  public enterNearbyBuilding() {
    if (this.mode === 'town' && this.townScene.nearbyBuilding) {
      this.townScene.triggerEnterBuilding(this.townScene.nearbyBuilding);
    }
  }

  public setDifficulty(diff: Difficulty) {
    if (this.difficulty === diff) return;
    sound.click();
    this.difficulty = diff;
    this.cakesScene.setDifficulty(diff);
    this.emitHud();
  }

  public resetCamera() {
    const vis = MODE_VISUALS[this.mode];
    const isOutdoor = this.mode === 'town' || this.mode === 'avatar';
    this.targetSkyColor.setHex(isOutdoor && this.nightMode ? 0x0a1328 : vis.sky);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = vis.fogNear;
      this.scene.fog.far = vis.fogFar;
    }

    this.camera.fov = 45;
    this.camera.updateProjectionMatrix();

    if (this.mode === 'avatar') {
      this.orbitYaw = 0;
      this.orbitPitch = 0.24;
      this.orbitDistance = 3.3;
    } else if (this.mode === 'town') {
      this.townScene.getAvatarWorldPosition(_avatarWorldPos);
      this.townPos.set(_avatarWorldPos.x, 1.68, _avatarWorldPos.z);
      this.townBaseYaw = 0;
      this.townBasePitch = -0.04;
    } else {
      const def = ROOM_DEFAULTS[this.mode];
      this.roomPos.set(...def.pos);
      this.roomBaseYaw = def.yaw;
      this.roomBasePitch = def.pitch;
    }
  }

  // --- Mini-Game HUD Actions ---
  public cakesSelectStation(idx: number) {
    this.cakesScene.selectStation(idx);
  }
  public cakesApplyShape(s: CakeShape) {
    this.cakesScene.applyShape(s);
  }
  public cakesApplyBatter(b: CakeBatter) {
    this.cakesScene.applyBatter(b);
  }
  public cakesApplyTiers(t: 1 | 2 | 3) {
    this.cakesScene.applyTiers(t);
  }
  public cakesApplyIcing(i: CakeIcing) {
    this.cakesScene.applyIcing(i);
  }
  public cakesApplyPattern(p: CakePattern) {
    this.cakesScene.applyPattern(p);
  }
  public cakesApplyTopping(t: CakeTopping) {
    this.cakesScene.applyTopping(t);
  }
  public cakesApplyTopper(t: CakeTopper) {
    this.cakesScene.applyTopper(t);
  }
  public cakesApplyCard(c: CakeCardType) {
    this.cakesScene.applyCakeCard(c);
  }
  public cakesSetText(text: string) {
    this.cakesScene.setCakeText(text);
  }
  public cakesToggleFreeBake() {
    this.cakesScene.toggleFreeBake();
  }
  public cakesFocusZone(zone: 'cafe' | 'beverage' | 'kitchen') {
    if (this.mode !== 'cakes') return;
    sound.whoosh();
    if (zone === 'cafe') {
      this.roomPos.set(-0.6, 3.2, 15.2);
      this.roomBaseYaw = 0.05;
      this.roomBasePitch = -0.14;
    } else if (zone === 'beverage') {
      this.roomPos.set(4.4, 3.1, 9.6);
      this.roomBaseYaw = -0.82;
      this.roomBasePitch = -0.14;
    } else {
      this.roomPos.set(-0.6, 3.6, 6.2);
      this.roomBaseYaw = 0.04;
      this.roomBasePitch = -0.24;
    }
    this.lookMouseNDC.set(0, 0);
    this.smoothMouseX = 0;
    this.smoothMouseY = 0;
  }
  public cakesMoveNext() {
    this.cakesScene.moveConveyorNext();
  }
  public cakesToggleConveyor() {
    this.cakesScene.toggleConveyor();
  }
  public cakesResetPlate() {
    this.cakesScene.resetPlate();
  }
  public cakesDeliver() {
    this.cakesScene.deliverCake();
  }

  // --- Farm, Book Shop & City Exchange Actions ---
  public harvestFarmPlot(plotId: FarmItemId): boolean {
    const res = this.townScene.harvestPlot(plotId, this.coins);
    if (res.ok) {
      this.coins -= res.cost;
      this.basket[res.itemId] = (this.basket[res.itemId] ?? 0) + 1;
      this.syncBasketVisuals();
      this.exchangeScene.syncBasketBoard(this.basket);
    }
    this.emitHud();
    return res.ok;
  }

  public bookShopPickBook(bookId: string): boolean {
    return this.bookShopScene.pickBookById(bookId);
  }

  public bookShopPickNearby(): boolean {
    return this.bookShopScene.pickNearbyOrHoveredBook();
  }

  public bookShopRemoveFromBag(bookId: string) {
    if (!this.bookBagIds.includes(bookId)) return;
    this.bookBagIds = this.bookBagIds.filter((id) => id !== bookId);
    sound.pop();
    this.syncBookBagVisuals();
    const book = BOOK_CATALOG.find((b) => b.id === bookId);
    this.bookShopScene.state.feedback = book
      ? `Placed "${book.title}" back on the shelf.`
      : 'Removed book from your bag.';
    this.emitHud();
  }

  public bookShopCheckoutBag(): boolean {
    return this.bookShopScene.confirmCheckoutBag();
  }

  public bookShopReturnBook(bookId: string): boolean {
    return this.bookShopScene.returnBookById(bookId);
  }

  public exchangeSellAllBasket() {
    this.exchangeScene.triggerSellAllFarm();
  }

  public exchangeSellFarmItem(itemId: FarmItemId) {
    this.exchangeScene.triggerSellFarmItem(itemId);
  }

  public exchangeSellBook(bookId: string) {
    const res = this.sellBookByIdInternal(bookId);
    this.exchangeScene.state.feedback = res.message;
    if (res.ok && res.coins > 0) {
      this.exchangeScene.startCoinCountAnimation(res.coins);
    } else {
      this.emitHud();
    }
  }

  public exchangeRedeemPoints() {
    this.exchangeScene.triggerRedeemPoints();
  }

  private emitHud() {
    if (!this.cakesScene || !this.bookShopScene || !this.townScene || !this.exchangeScene) return;
    const townYaw = this.townBaseYaw - this.smoothMouseX * 1.25;
    this.lastEmittedTownX = this.townPos.x;
    this.lastEmittedTownZ = this.townPos.z;
    this.lastEmittedTownYaw = townYaw;
    this.lastTownHudEmit = performance.now();

    this.onHudUpdate({
      mode: this.mode,
      difficulty: this.difficulty,
      totalScore: this.totalScore,
      lastPointsGain: this.lastPointsGain,
      coins: this.coins,
      lastCoinsGain: this.lastCoinsGain,
      ownedBookIds: [...this.ownedBookIds],
      bookBagIds: [...this.bookBagIds],
      basket: { ...this.basket },
      mouseLookEnabled: this.mouseLookEnabled,
      nightMode: this.nightMode,
      avatar: { ...this.avatar },
      hoveredBuilding: this.hoveredBuilding,
      nearbyBuilding: this.townScene.nearbyBuilding,
      enteringBuilding: this.townScene.enteringBuilding,
      playerTownPos: {
        x: this.townPos.x,
        z: this.townPos.z,
        yaw: townYaw,
      },
      villagePois: this.townScene.mapPois,
      farm: this.townScene.getFarmHudState(this.townPos.x, this.townPos.z),
      cakes: { ...this.cakesScene.state, current: { ...this.cakesScene.state.current } },
      bookshop: { ...this.bookShopScene.state },
      exchange: { ...this.exchangeScene.state },
      multiplayer: {
        playMode: this.playMode,
        status: this.mpStatus,
        roomCode: this.roomCode,
        localPlayerId: this.localPlayerId,
        error: this.mpError,
        players: this.roomPlayers,
        chatMessages: this.roomChat,
        coopNotice: this.coopNotice,
      },
    });
  }

  private broadcastPlayerPose(force = false, includeAvatar = false) {
    if (this.playMode !== 'room' || !this.roomCode) return;
    const nowMs = performance.now();
    if (!force && nowMs - this.lastNetSyncMs < 65) return;

    const x = this.mode === 'town' ? this.townPos.x : this.roomPos.x;
    const z = this.mode === 'town' ? this.townPos.z : this.roomPos.z;
    const yaw =
      this.mode === 'town'
        ? this.townBaseYaw - this.smoothMouseX * 1.25
        : this.roomBaseYaw - this.smoothMouseX * 1.35;
    const moving =
      this.mode === 'town'
        ? this.townScene.isAutoWalking() ||
          this.roomKeys.has('KeyW') ||
          this.roomKeys.has('KeyS') ||
          this.roomKeys.has('KeyA') ||
          this.roomKeys.has('KeyD') ||
          this.roomKeys.has('ArrowUp') ||
          this.roomKeys.has('ArrowDown') ||
          this.roomKeys.has('ArrowLeft') ||
          this.roomKeys.has('ArrowRight')
        : this.isWalkingRoom;

    const moved =
      Math.hypot(x - this.lastNetX, z - this.lastNetZ) > 0.04 ||
      Math.abs(yaw - this.lastNetYaw) > 0.04 ||
      this.mode !== this.lastNetMode ||
      moving !== this.lastNetMoving;

    if (!force && !moved) return;

    this.lastNetSyncMs = nowMs;
    this.lastNetX = x;
    this.lastNetZ = z;
    this.lastNetYaw = yaw;
    this.lastNetMode = this.mode;
    this.lastNetMoving = moving;
    this.multiplayer.sendPlayerUpdate(
      this.mode,
      x,
      z,
      yaw,
      moving,
      includeAvatar ? this.avatar : undefined
    );
  }

  private updateCameraFromMouseAndKeys(delta: number) {
    if (this.mouseLookEnabled) {
      this.smoothMouseX = THREE.MathUtils.damp(this.smoothMouseX, this.lookMouseNDC.x, 8, delta);
      this.smoothMouseY = THREE.MathUtils.damp(this.smoothMouseY, this.lookMouseNDC.y, 8, delta);
    }

    if (this.mode === 'avatar') {
      _camGoalTarget.set(0, 1.35, 8.4);
      const yaw = this.orbitYaw - this.smoothMouseX * 0.9;
      const pitch = THREE.MathUtils.clamp(this.orbitPitch + this.smoothMouseY * 0.25, 0.05, 0.85);
      const horiz = Math.cos(pitch) * this.orbitDistance;
      _camGoalPos.set(
        _camGoalTarget.x + Math.sin(yaw) * horiz,
        _camGoalTarget.y + Math.sin(pitch) * this.orbitDistance,
        _camGoalTarget.z + Math.cos(yaw) * horiz
      );
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoalPos.x, 9, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoalPos.y, 9, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoalPos.z, 9, delta);
      this.currentLookTarget.lerp(_camGoalTarget, 1 - Math.exp(-9 * delta));
      this.camera.lookAt(this.currentLookTarget);
      return;
    }

    if (this.mode === 'town') {
      if (this.roomKeys.has('KeyQ')) this.townBaseYaw += delta * 1.6;
      if (this.roomKeys.has('KeyE')) this.townBaseYaw -= delta * 1.6;
      if (this.mouseLookEnabled && Math.abs(this.lookMouseNDC.x) > 0.72) {
        const edgeFrac = (Math.abs(this.lookMouseNDC.x) - 0.72) / 0.28;
        this.townBaseYaw -= Math.sign(this.lookMouseNDC.x) * edgeFrac * 1.45 * delta;
      }

      const totalYaw = this.townBaseYaw - this.smoothMouseX * 1.25;
      const totalPitch = THREE.MathUtils.clamp(
        this.townBasePitch + this.smoothMouseY * 0.36,
        -0.72,
        0.62
      );

      if (this.townScene.isAutoWalking()) {
        this.townScene.getAvatarWorldPosition(_avatarWorldPos);
        this.townPos.set(_avatarWorldPos.x, 1.68, _avatarWorldPos.z);
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.townPos.x, 10, delta);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 1.68, 10, delta);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.townPos.z, 10, delta);
      } else {
        let forwardInput = 0;
        let strafeInput = 0;
        if (this.roomKeys.has('KeyW') || this.roomKeys.has('ArrowUp')) forwardInput += 1;
        if (this.roomKeys.has('KeyS') || this.roomKeys.has('ArrowDown')) forwardInput -= 1;
        if (this.roomKeys.has('KeyD') || this.roomKeys.has('ArrowRight')) strafeInput += 1;
        if (this.roomKeys.has('KeyA') || this.roomKeys.has('ArrowLeft')) strafeInput -= 1;

        if (forwardInput !== 0 || strafeInput !== 0) {
          const mag = Math.hypot(forwardInput, strafeInput);
          const nf = forwardInput / mag;
          const ns = strafeInput / mag;
          const fx = -Math.sin(totalYaw);
          const fz = -Math.cos(totalYaw);
          const rx = Math.cos(totalYaw);
          const rz = -Math.sin(totalYaw);
          const speed = 6.2 * delta;
          const candX = this.townPos.x + (fx * nf + rx * ns) * speed;
          const candZ = this.townPos.z + (fz * nf + rz * ns) * speed;
          const [cx, cz] = this.townScene.resolveCollision(candX, candZ, 0.65);
          this.townPos.set(cx, 1.68, cz);
          this.townScene.setFirstPersonPlayerPos(cx, cz);
        }

        const bob =
          forwardInput !== 0 || strafeInput !== 0
            ? Math.sin(this.clock.elapsedTime * 11) * 0.045
            : 0;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.townPos.x, 12, delta);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 1.68 + bob, 12, delta);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.townPos.z, 12, delta);
      }

      const isMovingTown =
        this.townScene.isAutoWalking() ||
        this.roomKeys.has('KeyW') ||
        this.roomKeys.has('KeyS') ||
        this.roomKeys.has('KeyA') ||
        this.roomKeys.has('KeyD') ||
        this.roomKeys.has('ArrowUp') ||
        this.roomKeys.has('ArrowDown') ||
        this.roomKeys.has('ArrowLeft') ||
        this.roomKeys.has('ArrowRight');
      if (isMovingTown) {
        this.footstepTimer -= delta;
        if (this.footstepTimer <= 0) {
          this.footstepTimer = 0.36;
          const surface = Math.hypot(this.townPos.x, this.townPos.z) < 16.5 ? 'cobble' : 'grass';
          sound.footstep(surface);
        }
        this.firstPersonBasket.root.position.y =
          -0.25 + Math.abs(Math.sin(this.clock.elapsedTime * 9)) * 0.018;
      } else {
        this.footstepTimer = Math.min(this.footstepTimer, 0.08);
        this.firstPersonBasket.root.position.y = THREE.MathUtils.damp(
          this.firstPersonBasket.root.position.y,
          -0.25,
          10,
          delta
        );
      }

      const cosP = Math.cos(totalPitch);
      _lookDir.set(
        -Math.sin(totalYaw) * cosP,
        Math.sin(totalPitch),
        -Math.cos(totalYaw) * cosP
      );
      _camGoalTarget.copy(this.camera.position).addScaledVector(_lookDir, 6);
      this.currentLookTarget.copy(_camGoalTarget);
      this.camera.lookAt(this.currentLookTarget);

      // Keep circular 2D mini-map position & facing smoothly synced (~10Hz when moving/turning)
      const nowMs = performance.now();
      if (
        nowMs - this.lastTownHudEmit > 95 &&
        (Math.hypot(this.townPos.x - this.lastEmittedTownX, this.townPos.z - this.lastEmittedTownZ) > 0.2 ||
          Math.abs(totalYaw - this.lastEmittedTownYaw) > 0.08)
      ) {
        this.emitHud();
      }
      return;
    }

    // Room modes ('cakes', 'bookshop', 'exchange')
    if (this.roomKeys.has('KeyQ')) this.roomBaseYaw += delta * 1.6;
    const blockERotate =
      (this.mode === 'bookshop' && this.bookShopScene.state.nearBillingSpot) ||
      (this.mode === 'exchange' && this.exchangeScene.state.nearCounter);
    if (this.roomKeys.has('KeyE') && !blockERotate) this.roomBaseYaw -= delta * 1.6;
    if (this.mouseLookEnabled && Math.abs(this.lookMouseNDC.x) > 0.72) {
      const edgeFrac = (Math.abs(this.lookMouseNDC.x) - 0.72) / 0.28;
      this.roomBaseYaw -= Math.sign(this.lookMouseNDC.x) * edgeFrac * 1.55 * delta;
    }

    const totalYaw = this.roomBaseYaw - this.smoothMouseX * 1.35;
    const totalPitch = THREE.MathUtils.clamp(
      this.roomBasePitch + this.smoothMouseY * 0.48,
      -1.25,
      0.72
    );

    let forwardInput = 0;
    let strafeInput = 0;
    if (this.roomKeys.has('KeyW') || this.roomKeys.has('ArrowUp')) forwardInput += 1;
    if (this.roomKeys.has('KeyS') || this.roomKeys.has('ArrowDown')) forwardInput -= 1;
    if (this.roomKeys.has('KeyD') || this.roomKeys.has('ArrowRight')) strafeInput += 1;
    if (this.roomKeys.has('KeyA') || this.roomKeys.has('ArrowLeft')) strafeInput -= 1;

    this.isWalkingRoom = forwardInput !== 0 || strafeInput !== 0;
    if (this.isWalkingRoom) {
      const mag = Math.hypot(forwardInput, strafeInput);
      const nf = forwardInput / mag;
      const ns = strafeInput / mag;
      const fx = -Math.sin(totalYaw);
      const fz = -Math.cos(totalYaw);
      const rx = Math.cos(totalYaw);
      const rz = -Math.sin(totalYaw);
      const speed = 5.8 * delta;
      this.roomPos.x += (fx * nf + rx * ns) * speed;
      this.roomPos.z += (fz * nf + rz * ns) * speed;
      this.clampRoomPosition();

      this.footstepTimer -= delta;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.36;
        sound.footstep(this.mode === 'exchange' ? 'cobble' : 'wood');
      }
    } else {
      this.footstepTimer = Math.min(this.footstepTimer, 0.08);
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.roomPos.x, 10, delta);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.roomPos.y, 10, delta);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.roomPos.z, 10, delta);

    const cosP = Math.cos(totalPitch);
    _lookDir.set(
      -Math.sin(totalYaw) * cosP,
      Math.sin(totalPitch),
      -Math.cos(totalYaw) * cosP
    );
    _camGoalTarget.copy(this.camera.position).addScaledVector(_lookDir, 6);
    this.currentLookTarget.copy(_camGoalTarget);
    this.camera.lookAt(this.currentLookTarget);
  }

  private clampRoomPosition() {
    if (this.mode === 'cakes') {
      const [cx, cz] = this.cakesScene.resolveCollision(this.roomPos.x, this.roomPos.z, 0.65);
      this.roomPos.x = cx;
      this.roomPos.z = cz;
    } else if (this.mode === 'bookshop') {
      const [cx, cz] = this.bookShopScene.resolveCollision(this.roomPos.x, this.roomPos.z, 0.65);
      this.roomPos.x = cx;
      this.roomPos.z = cz;
    } else if (this.mode === 'exchange') {
      const [cx, cz] = this.exchangeScene.resolveCollision(this.roomPos.x, this.roomPos.z, 0.65);
      this.roomPos.x = cx;
      this.roomPos.z = cz;
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const delta = Math.min(this.clock.getDelta(), 0.1);
      const elapsed = this.clock.elapsedTime;

      this.updateCameraFromMouseAndKeys(delta);

      this.nightFactor = THREE.MathUtils.damp(
        this.nightFactor,
        this.nightMode ? 1 : 0,
        4.5,
        delta
      );

      if (this.mode === 'avatar' || this.mode === 'town') {
        const nf = this.nightFactor;
        this.targetSkyColor.copy(_daySky).lerp(_nightSky, nf);
        this.hemiLight.color.copy(_dayHemiSky).lerp(_nightHemiSky, nf);
        this.hemiLight.groundColor.copy(_dayHemiGround).lerp(_nightHemiGround, nf);
        this.hemiLight.intensity = THREE.MathUtils.lerp(0.44, 0.28, nf);
        this.keyLight.color.copy(_dayKeyColor).lerp(_nightMoonKeyColor, nf);
        this.keyLight.intensity = THREE.MathUtils.lerp(2.35, 0.58, nf);
        this.rimLight.color.copy(_dayRimColor).lerp(_nightRimColor, nf);
        this.rimLight.intensity = THREE.MathUtils.lerp(0.24, 0.34, nf);
        this.scene.environmentIntensity = THREE.MathUtils.lerp(0.46, 0.24, nf);
        this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.05, 1.18, nf);
        this.townScene.updateNightFactor(
          nf,
          elapsed,
          this.camera.position.x,
          this.camera.position.z
        );
      } else {
        this.hemiLight.color.copy(_dayHemiSky);
        this.hemiLight.groundColor.copy(_dayHemiGround);
        this.hemiLight.intensity = 0.44;
        this.keyLight.color.copy(_dayKeyColor);
        this.keyLight.intensity = 2.35;
        this.rimLight.color.copy(_dayRimColor);
        this.rimLight.intensity = 0.24;
        this.scene.environmentIntensity = 0.46;
        this.renderer.toneMappingExposure = 1.05;
      }

      this.currentSkyColor.lerp(this.targetSkyColor, 1 - Math.exp(-5 * delta));
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.copy(this.currentSkyColor);
      }

      // Keep directional sun shadows crisp around player across the expanded village & farm
      if (this.mode === 'town') {
        if (this.shadowFrustumSize !== 26) {
          this.shadowFrustumSize = 26;
          this.keyLight.shadow.camera.left = -26;
          this.keyLight.shadow.camera.right = 26;
          this.keyLight.shadow.camera.top = 26;
          this.keyLight.shadow.camera.bottom = -26;
          this.keyLight.shadow.camera.updateProjectionMatrix();
        }
        this.keyLight.position.set(this.townPos.x + 11, 20, this.townPos.z + 12);
        this.keyLight.target.position.set(this.townPos.x, 0, this.townPos.z);
        this.keyLight.target.updateMatrixWorld();
      } else {
        if (this.shadowFrustumSize !== 13) {
          this.shadowFrustumSize = 13;
          this.keyLight.shadow.camera.left = -13;
          this.keyLight.shadow.camera.right = 13;
          this.keyLight.shadow.camera.top = 13;
          this.keyLight.shadow.camera.bottom = -13;
          this.keyLight.shadow.camera.updateProjectionMatrix();
        }
        this.keyLight.position.set(8, 14, 9);
        this.keyLight.target.position.set(0, 0, 0);
        this.keyLight.target.updateMatrixWorld();
      }

      if (this.mode === 'avatar' || this.mode === 'town') {
        this.townScene.update(delta, elapsed, this.mode === 'avatar');
        if (this.mode === 'town') {
          this.townScene.updateAmbientAudio(this.townPos.x, this.townPos.z, delta);
          const nowMs = performance.now();
          if (
            this.townPos.x < -38 &&
            this.townPos.z > -18 &&
            this.townPos.z < 36 &&
            nowMs - this.lastFarmHudEmit > 450
          ) {
            this.lastFarmHudEmit = nowMs;
            this.emitHud();
          }
        }
      } else if (this.mode === 'cakes') {
        this.cakesScene.update(delta, elapsed);
        this.updateFirstPersonHands(delta, elapsed);
      } else if (this.mode === 'bookshop') {
        this.bookShopScene.updateProximity(this.roomPos.x, this.roomPos.z);
        this.bookShopScene.update(delta, elapsed);
        if (this.firstPersonBookBag.root.visible) {
          this.firstPersonBookBag.root.position.y = this.isWalkingRoom
            ? -0.24 + Math.abs(Math.sin(elapsed * 9)) * 0.018
            : THREE.MathUtils.damp(this.firstPersonBookBag.root.position.y, -0.24, 10, delta);
        }
      } else if (this.mode === 'exchange') {
        this.exchangeScene.updateProximity(this.roomPos.x, this.roomPos.z);
        this.exchangeScene.update(delta, elapsed);
      }

      if (this.coopNoticeTimer > 0) {
        this.coopNoticeTimer = Math.max(0, this.coopNoticeTimer - delta);
        if (this.coopNoticeTimer === 0 && this.coopNotice !== null) {
          this.coopNotice = null;
          this.emitHud();
        }
      }

      if (this.playMode === 'room' && this.roomCode) {
        this.broadcastPlayerPose(false);
        this.remotePlayers.update(delta, elapsed);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      tick();
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose() {
    this.disposed = true;
    sound.stopMusic();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.multiplayer.dispose();
    this.remotePlayers.dispose();

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointerleave', this.onPointerLeave);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.townScene.dispose();
    this.cakesScene.dispose();
    this.bookShopScene.dispose();
    this.exchangeScene.dispose();
    this.firstPersonBasket.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material?.dispose();
      }
    });
    this.firstPersonBookBag.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material?.dispose();
      }
    });
    this.particleGeo.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }

  private clearHeldProp() {
    if (this.handAction.heldProp) {
      this.handsRig.rightHoldAnchor.remove(this.handAction.heldProp);
      this.handAction.heldProp.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          m.geometry.dispose();
          const disp = (mt: THREE.Material) => {
            const std = mt as THREE.MeshStandardMaterial;
            if (std.map && std.map.userData?.autoDispose) std.map.dispose();
            mt.dispose();
          };
          if (Array.isArray(m.material)) m.material.forEach(disp);
          else disp(m.material);
        }
      });
      this.handAction.heldProp = null;
    }
  }

  private triggerHandPickup(
    category: CakeOptionCategory,
    value: string
  ) {
    this.clearHeldProp();
    const held = buildHeldIngredientProp(category, value);
    this.handsRig.rightHoldAnchor.add(held);
    this.handAction = {
      active: true,
      category,
      value,
      progress: 0,
      heldProp: held,
      particleSpawnTimer: 0,
    };
  }

  private getActionParticleColor(
    category: CakeOptionCategory,
    value: string
  ): number {
    if (category === 'icing' || category === 'pattern') {
      const map: Record<string, number> = {
        pink: 0xec4899,
        mint: 0x10b981,
        chocolate: 0x3f1d0b,
        lemon: 0xfacc15,
        blueberry: 0x3b82f6,
        lavender: 0xa855f7,
        caramel: 0xd97706,
        creamwhite: 0xfef3c7,
      };
      return map[value] ?? 0xec4899;
    }
    if (category === 'batter') {
      const map: Record<string, number> = {
        vanilla: 0xfef08a,
        chocolate: 0x4b2615,
        strawberry: 0xfb7185,
        redvelvet: 0x991b1b,
        matcha: 0x65a30d,
      };
      return map[value] ?? 0xfef08a;
    }
    const sprinklePalette = [0xff1e56, 0x2563eb, 0xfacc15, 0x10b981, 0xffffff];
    return sprinklePalette[Math.floor(Math.random() * sprinklePalette.length)];
  }

  private updateFirstPersonHands(delta: number, elapsed: number) {
    const walkBob = this.isWalkingRoom ? Math.sin(elapsed * 11) * 0.022 : 0;
    const idleBob = Math.sin(elapsed * 2.4) * 0.008;

    const { leftArm, rightArm, rightHoldAnchor } = this.handsRig;

    let rX = 0.44;
    let rY = -0.34 + idleBob + walkBob;
    let rZ = -0.58;
    let rRotX = 0;
    let rRotZ = 0;

    let lX = -0.44;
    let lY = -0.34 + idleBob - walkBob;
    let lZ = -0.58;
    let lRotX = 0;

    if (this.handAction.active) {
      this.handAction.progress += delta / 0.85;
      const p = this.handAction.progress;
      const cat = this.handAction.category;

      if (p < 0.3) {
        // Phase 1: Reach forward & grab ingredient
        const t = p / 0.3;
        const s = Math.sin(t * Math.PI * 0.5);
        rX = THREE.MathUtils.lerp(0.44, 0.36, s);
        rY = THREE.MathUtils.lerp(-0.34, -0.2, s);
        rZ = THREE.MathUtils.lerp(-0.58, -0.78, s);
        rRotX = 0.25 * s;
      } else if (p < 0.78) {
        // Phase 2: Bring over cake & pour / pipe / sprinkle / place
        const t = (p - 0.3) / 0.48;
        lX = THREE.MathUtils.lerp(-0.44, -0.28, Math.sin(t * Math.PI));
        lY = THREE.MathUtils.lerp(-0.34, -0.25, Math.sin(t * Math.PI));
        lRotX = 0.25 * Math.sin(t * Math.PI);

        if (cat === 'icing' || cat === 'pattern') {
          // Swirl piping cream in a circle while tilting nozzle down
          rX = 0.08 + Math.cos(t * Math.PI * 3) * 0.11;
          rY = -0.14 + Math.sin(t * Math.PI) * 0.04;
          rZ = -0.78 + Math.sin(t * Math.PI * 3) * 0.07;
          rRotX = -0.45;
          rRotZ = 0.38;
        } else if (cat === 'batter') {
          // Tilt batter bowl to pour smoothly
          rX = 0.1;
          rY = -0.12;
          rZ = -0.78;
          rRotX = -0.3;
          rRotZ = 0.85 * Math.sin(t * Math.PI);
        } else if (cat === 'topping') {
          // Shake sprinkle jar / dish up and down
          rX = 0.08 + Math.sin(t * Math.PI * 5) * 0.05;
          rY = -0.12 + Math.abs(Math.sin(t * Math.PI * 6)) * 0.07;
          rZ = -0.78;
          rRotX = -0.65;
          rRotZ = 0.45;
        } else {
          // Place pan / tier / cherry topper / greeting card smoothly downward
          rX = 0.08;
          rY = -0.14 - Math.sin(t * Math.PI) * 0.1;
          rZ = -0.82;
          rRotX = -0.2;
        }

        // Spawn falling cream / batter / sprinkle droplets during pour/sprinkle!
        if (
          cat === 'icing' ||
          cat === 'pattern' ||
          cat === 'batter' ||
          (cat === 'topping' && this.handAction.value !== 'none')
        ) {
          this.handAction.particleSpawnTimer += delta;
          if (this.handAction.particleSpawnTimer >= 0.045) {
            this.handAction.particleSpawnTimer = 0;
            const col = this.getActionParticleColor(cat, this.handAction.value);
            const drop = new THREE.Mesh(
              this.particleGeo,
              new THREE.MeshBasicMaterial({ color: col })
            );
            drop.position.set(
              rX + (Math.random() - 0.5) * 0.06,
              rY - 0.05,
              rZ - 0.14 + (Math.random() - 0.5) * 0.05
            );
            this.handsRig.root.add(drop);
            this.handParticles.push({
              mesh: drop,
              vx: (Math.random() - 0.5) * 0.18,
              vy: -0.35 - Math.random() * 0.25,
              vz: -0.08 + (Math.random() - 0.5) * 0.1,
              life: 0.45,
            });
          }
        }
      } else if (p < 1.0) {
        // Phase 3: Clear held item & settle back
        this.clearHeldProp();
        const t = (p - 0.78) / 0.22;
        rX = THREE.MathUtils.lerp(0.14, 0.44, t);
        rY = THREE.MathUtils.lerp(-0.18, -0.34, t);
        rZ = THREE.MathUtils.lerp(-0.74, -0.58, t);
      } else {
        this.handAction.active = false;
        this.clearHeldProp();
      }
    }

    rightArm.position.x = THREE.MathUtils.damp(rightArm.position.x, rX, 16, delta);
    rightArm.position.y = THREE.MathUtils.damp(rightArm.position.y, rY, 16, delta);
    rightArm.position.z = THREE.MathUtils.damp(rightArm.position.z, rZ, 16, delta);
    rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, rRotX, 16, delta);
    rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, rRotZ, 16, delta);
    rightHoldAnchor.rotation.z = Math.sin(elapsed * 4) * 0.04;

    leftArm.position.x = THREE.MathUtils.damp(leftArm.position.x, lX, 14, delta);
    leftArm.position.y = THREE.MathUtils.damp(leftArm.position.y, lY, 14, delta);
    leftArm.position.z = THREE.MathUtils.damp(leftArm.position.z, lZ, 14, delta);
    leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, lRotX, 14, delta);

    // Update falling pour/sprinkle particles
    for (let i = this.handParticles.length - 1; i >= 0; i--) {
      const hp = this.handParticles[i];
      hp.life -= delta;
      hp.vy -= 1.4 * delta;
      hp.mesh.position.x += hp.vx * delta;
      hp.mesh.position.y += hp.vy * delta;
      hp.mesh.position.z += hp.vz * delta;
      if (hp.life <= 0) {
        this.handsRig.root.remove(hp.mesh);
        (hp.mesh.material as THREE.Material).dispose();
        this.handParticles.splice(i, 1);
      }
    }
  }
}
