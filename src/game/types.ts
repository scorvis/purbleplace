export type GameMode = 'avatar' | 'town' | 'cakes' | 'bookshop' | 'exchange';
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export type BuildingMode = 'cakes' | 'bookshop' | 'exchange';

// --- Avatar Customization ---
export interface AvatarSpec {
  name: string;
  skinColor: number;
  hat: number;
  eyes: number;
  nose: number;
  mouth: number;
  outfit: number;
}

// --- Comfy Cakes Types ---
export type CakeShape = 'round' | 'square' | 'heart' | 'star' | 'hexagon';
export type CakeBatter = 'vanilla' | 'chocolate' | 'strawberry' | 'redvelvet' | 'matcha';
export type CakeIcing =
  | 'pink'
  | 'mint'
  | 'chocolate'
  | 'lemon'
  | 'blueberry'
  | 'lavender'
  | 'caramel'
  | 'creamwhite';
export type CakePattern = 'solid' | 'stripes' | 'polkadots' | 'drip' | 'checker';
export type CakeTopping = 'none' | 'sprinkles' | 'chips' | 'swirl' | 'berries' | 'macarons' | 'oreos';
export type CakeTopper = 'none' | 'cherry' | 'candle' | 'star' | 'crown' | 'flower' | 'bow';
export type CakeCardType = 'none' | 'birthday' | 'congrats' | 'love' | 'custom';

export interface CakeSpec {
  shape: CakeShape;
  batter: CakeBatter;
  tiers: 1 | 2 | 3;
  icing: CakeIcing;
  pattern: CakePattern;
  topping: CakeTopping;
  topper: CakeTopper;
  cakeCard: CakeCardType;
  cakeText: string;
}

export interface CakeDialogue {
  speaker: string;
  text: string;
  tone: 'neutral' | 'happy' | 'oops';
}

export interface CakeChatMessage {
  id: number;
  speaker: string;
  role: 'chef' | 'customer' | 'regular';
  category: 'tip' | 'story' | 'chat' | 'order';
  text: string;
  time: string;
}

export interface CakesHudState {
  target: CakeSpec;
  current: Partial<CakeSpec>;
  activeStation: number; // 0: Shape, 1: Batter, 2: Cream, 3: Pattern, 4: Topping, 5: Topper & Card, 6: Deliver
  freeBake: boolean;
  conveyorRunning: boolean;
  cakesCompleted: number;
  mistakes: number;
  feedback: string | null;
  feedbackType: 'neutral' | 'success' | 'error';
  hoveredOption: string | null;
  animatingDelivery: 'none' | 'gift' | 'trash';
  orderTimeLeft: number | null;
  dialogue: CakeDialogue | null;
  chatLog: CakeChatMessage[];
}

// --- Book Shop Types ---
export interface BookCatalogItem {
  id: string;
  title: string;
  author: string;
  genre: string;
  priceCoins: number;
  sellCoins: number;
  colorHex: string;
}

export interface BookShopHudState {
  hoveredItem: string | null;
  selectedBook: BookCatalogItem | null;
  nearbyBookId: string | null;
  nearBillingSpot: boolean;
  catalog: BookCatalogItem[];
  booksBrowsed: number;
  feedback: string | null;
}

// --- Farm & Basket Economy Types ---
export type FarmItemId =
  | 'corn'
  | 'wheat'
  | 'carrots'
  | 'onions'
  | 'coconuts'
  | 'eggs'
  | 'pumpkins'
  | 'tomatoes';

export interface FarmPlotHudInfo {
  id: FarmItemId;
  name: string;
  stock: number;
  maxStock: number;
  growthPct: number;
  farmPrice: number;
  marketPrice: number;
  statusLabel: string;
}

export interface FarmHudState {
  inFarmZone: boolean;
  farmerMessage: string | null;
  focusedPlot: FarmPlotHudInfo | null;
  plots: FarmPlotHudInfo[];
}

export interface BasketInventory {
  corn: number;
  wheat: number;
  carrots: number;
  onions: number;
  coconuts: number;
  eggs: number;
  pumpkins: number;
  tomatoes: number;
}

// --- City Exchange Center Types ---
export interface ExchangeHudState {
  hoveredItem: string | null;
  nearCounter: boolean;
  countingCoinsActive: boolean;
  feedback: string | null;
  totalEarnedCoins: number;
}

// --- Avatar / Character Trait Keys ---
export type ShopSlotKey = 'hat' | 'eyes' | 'nose' | 'mouth' | 'outfit';

export interface ShopCharacterSpec {
  hat: number;
  eyes: number;
  nose: number;
  mouth: number;
  outfit: number;
}

// --- Village Mini-Map Points of Interest ---
export type VillagePoiKind =
  | 'bakery'
  | 'bookshop'
  | 'exchange'
  | 'hospital'
  | 'social'
  | 'park'
  | 'station'
  | 'airfield'
  | 'market'
  | 'farm'
  | 'house';

export interface VillageMapPoi {
  id: string;
  name: string;
  kind: VillagePoiKind;
  x: number;
  z: number;
  color: string;
}

export type PairSymbol =
  | 'clover'
  | 'cake'
  | 'tophat'
  | 'star'
  | 'teacup'
  | 'butterfly'
  | 'apple'
  | 'moon'
  | 'bell'
  | 'heart'
  | 'crown'
  | 'flower'
  | 'clock'
  | 'peek';

export type MultiplayerPlayMode = 'solo' | 'room';

export type CakeSyncAction =
  | 'setDifficulty'
  | 'toggleFreeBake'
  | 'selectStation'
  | 'moveNext'
  | 'toggleConveyor'
  | 'applyShape'
  | 'applyBatter'
  | 'applyTiers'
  | 'applyIcing'
  | 'applyPattern'
  | 'applyTopping'
  | 'applyTopper'
  | 'applyCard'
  | 'setText'
  | 'resetPlate'
  | 'deliverSuccess'
  | 'deliverFail'
  | 'newOrder';

export interface SharedCakeSnapshot {
  difficulty: Difficulty;
  freeBake: boolean;
  target: CakeSpec;
  current: Partial<CakeSpec>;
  activeStation: number;
  conveyorRunning: boolean;
  cakesCompleted: number;
  mistakes: number;
  seq: number;
}

export interface RemotePlayerInfo {
  id: string;
  name: string;
  avatar: AvatarSpec;
  mode: GameMode;
  x: number;
  z: number;
  yaw: number;
  moving: boolean;
}

export interface RoomChatMsg {
  id: string;
  playerId: string;
  senderName: string;
  skinColor: number;
  text: string;
  time: string;
  system?: boolean;
}

export interface MultiplayerHudState {
  playMode: MultiplayerPlayMode;
  status: 'idle' | 'connecting' | 'connected' | 'error';
  roomCode: string | null;
  localPlayerId: string | null;
  error: string | null;
  players: RemotePlayerInfo[];
  chatMessages: RoomChatMsg[];
  coopNotice: string | null;
}

export interface GameHudSnapshot {
  mode: GameMode;
  difficulty: Difficulty;
  totalScore: number;
  lastPointsGain: number;
  coins: number;
  lastCoinsGain: number;
  ownedBookIds: string[];
  bookBagIds: string[];
  basket: BasketInventory;
  mouseLookEnabled: boolean;
  nightMode: boolean;
  avatar: AvatarSpec;
  hoveredBuilding: BuildingMode | null;
  nearbyBuilding: BuildingMode | null;
  enteringBuilding: BuildingMode | null;
  playerTownPos: { x: number; z: number; yaw: number };
  villagePois: VillageMapPoi[];
  farm: FarmHudState;
  cakes: CakesHudState;
  bookshop: BookShopHudState;
  exchange: ExchangeHudState;
  multiplayer: MultiplayerHudState;
}
