import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Cake,
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Coins,
  Copy,
  DoorOpen,
  KeyRound,
  Landmark,
  Lock,
  LogOut,
  MessageCircle,
  Moon,
  MousePointer,
  Music,
  Pause,
  PenLine,
  Play,
  Plus,
  RotateCcw,
  Send,
  ShoppingBag,
  ShoppingBasket,
  SkipForward,
  Sparkles,
  Sprout,
  Sun,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VillageMiniMap } from './VillageMiniMap';
import {
  AVATAR_PRESETS,
  AVATAR_SKIN_COLORS,
  SHOP_TRAIT_NAMES,
} from '../game/models';
import type { PurbleEngine } from '../game/PurbleEngine';
import { FARM_MARKET_PRICES } from '../game/scenes/TownScene';
import { sound } from '../game/sound';
import type {
  BuildingMode,
  Difficulty,
  FarmItemId,
  GameHudSnapshot,
  GameMode,
  ShopSlotKey,
} from '../game/types';

interface GameHUDProps {
  snapshot: GameHudSnapshot;
  engineRef: React.RefObject<PurbleEngine | null>;
}

const MODE_LABELS: Record<GameMode, string> = {
  avatar: 'Choose Avatar',
  town: 'Purble Valley Village',
  cakes: 'Comfy Cakes',
  bookshop: 'Page & Leaf Book Shop',
  exchange: 'Purble City Exchange',
};

const BUILDING_TITLES: Record<BuildingMode, string> = {
  cakes: 'Comfy Cakes Bakery',
  bookshop: 'Page & Leaf Book Shop',
  exchange: 'Purble City Exchange',
};

const HOVER_DESCRIPTIONS: Record<BuildingMode, string> = {
  cakes: 'Comfy Cakes Bakery — Click to walk up to the door',
  bookshop: 'Page & Leaf Book Shop — Click to walk up to the door',
  exchange: 'Purble City Exchange — Sell farm produce & trade books for coins',
};

const DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
];

const AVATAR_SLOTS: ShopSlotKey[] = ['hat', 'eyes', 'nose', 'mouth', 'outfit'];

const LOCATION_LABELS: Record<GameMode, string> = {
  avatar: 'Avatar Dais',
  town: 'Village',
  cakes: 'Bakery',
  bookshop: 'Book Shop',
  exchange: 'Exchange',
};

export const GameHUD: React.FC<GameHUDProps> = ({ snapshot, engineRef }) => {
  const [dockOpen, setDockOpen] = useState(true);
  const [chatOpen, setChatOpen] = useState(true);
  const [roomChatOpen, setRoomChatOpen] = useState(true);
  const [playModeOpen, setPlayModeOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomChatInput, setRoomChatInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [unreadRoomMsgs, setUnreadRoomMsgs] = useState(0);
  const [muted, setMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [pointsPopup, setPointsPopup] = useState<number | null>(null);
  const [coinsPopup, setCoinsPopup] = useState<number | null>(null);
  const prevScoreRef = useRef(snapshot.totalScore);
  const prevCoinsRef = useRef(snapshot.coins);
  const prevRoomChatLenRef = useRef(snapshot.multiplayer.chatMessages.length);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const roomChatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [snapshot.cakes.chatLog.length, chatOpen]);

  useEffect(() => {
    const len = snapshot.multiplayer.chatMessages.length;
    if (roomChatOpen) {
      setUnreadRoomMsgs(0);
      if (roomChatScrollRef.current) {
        roomChatScrollRef.current.scrollTop = roomChatScrollRef.current.scrollHeight;
      }
    } else if (len > prevRoomChatLenRef.current) {
      setUnreadRoomMsgs((c) => c + (len - prevRoomChatLenRef.current));
    }
    prevRoomChatLenRef.current = len;
  }, [snapshot.multiplayer.chatMessages.length, roomChatOpen]);

  useEffect(() => {
    if (snapshot.mode !== 'avatar' && playModeOpen) {
      setPlayModeOpen(false);
    }
  }, [snapshot.mode, playModeOpen]);

  useEffect(() => {
    if (snapshot.totalScore > prevScoreRef.current) {
      const gained = snapshot.totalScore - prevScoreRef.current;
      prevScoreRef.current = snapshot.totalScore;
      setPointsPopup(gained);
      const t = window.setTimeout(() => setPointsPopup(null), 1800);
      return () => window.clearTimeout(t);
    }
    prevScoreRef.current = snapshot.totalScore;
  }, [snapshot.totalScore]);

  useEffect(() => {
    if (snapshot.coins > prevCoinsRef.current) {
      const gained = snapshot.coins - prevCoinsRef.current;
      prevCoinsRef.current = snapshot.coins;
      setCoinsPopup(gained);
      const t = window.setTimeout(() => setCoinsPopup(null), 1800);
      return () => window.clearTimeout(t);
    }
    prevCoinsRef.current = snapshot.coins;
  }, [snapshot.coins]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleMute = () => {
    const next = !muted;
    sound.setMuted(next);
    setMuted(next);
  };

  const toggleMusic = () => {
    const next = !musicMuted;
    sound.setMusicMuted(next);
    setMusicMuted(next);
  };

  const surfaceCls = 'bg-white/95 text-slate-900 border border-slate-900/10 shadow-xl';
  const mutedTextCls = 'text-slate-600';
  const subtleBgCls = 'bg-slate-100';

  const engine = engineRef.current;
  const basketEntries = (Object.entries(snapshot.basket) as [FarmItemId, number][]).filter(
    ([, qty]) => qty > 0
  );
  const totalBasketItems = basketEntries.reduce((sum, [, q]) => sum + q, 0);
  const totalBasketCityValue = basketEntries.reduce(
    (sum, [id, q]) => sum + q * FARM_MARKET_PRICES[id].marketPrice,
    0
  );

  const bagBooks = snapshot.bookshop.catalog.filter((b) =>
    snapshot.bookBagIds.includes(b.id)
  );
  const bagTotalCoins = bagBooks.reduce((sum, b) => sum + b.priceCoins, 0);
  const nearbyBook = snapshot.bookshop.nearbyBookId
    ? snapshot.bookshop.catalog.find((b) => b.id === snapshot.bookshop.nearbyBookId) ?? null
    : null;
  const ownedBooks = snapshot.bookshop.catalog.filter((b) =>
    snapshot.ownedBookIds.includes(b.id)
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Bar: Opening Title Banner in Avatar Mode OR Compact HUD Bar */}
      {snapshot.mode === 'avatar' ? (
        <div className="relative flex flex-col items-center pt-2 text-center">
          <div className="pointer-events-auto rounded-2xl bg-white/95 px-7 py-3.5 text-slate-900 shadow-xl border border-slate-900/10">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              Purble Place - Reimagined
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm font-medium text-slate-600">
              Choose your 3D Purble character at the welcome pedestal, then step into the village
            </p>
          </div>
          <button
            type="button"
            onClick={() => engine?.toggleNightMode()}
            title="Toggle Day / Night Mode (N)"
            className={`pointer-events-auto sm:absolute sm:right-0 sm:top-2 mt-2 sm:mt-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shadow-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              snapshot.nightMode
                ? 'bg-slate-900 text-amber-200 border-amber-300/30 hover:bg-slate-800'
                : 'bg-white/95 text-slate-900 border-slate-900/10 hover:bg-slate-100'
            }`}
          >
            {snapshot.nightMode ? (
              <>
                <Moon className="h-3.5 w-3.5 text-amber-300" />
                Night Mode (N)
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-500" />
                Day Mode (N)
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-4">
          <div
            className={`pointer-events-auto flex flex-wrap items-center gap-3 rounded-xl px-4 py-2.5 ${surfaceCls}`}
          >
            {snapshot.mode !== 'town' ? (
              <button
                type="button"
                onClick={() => engine?.setMode('town')}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer bg-slate-100 text-slate-800 hover:bg-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Village
              </button>
            ) : (
              <button
                type="button"
                onClick={() => engine?.setMode('avatar')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <User className="h-3.5 w-3.5" />
                Avatar
              </button>
            )}
            <span className="font-display text-base font-bold tracking-tight whitespace-nowrap shrink-0">
              Purble Place - Reimagined
            </span>
            <span className={mutedTextCls} aria-hidden="true">
              ·
            </span>
            <span className={`text-sm font-medium whitespace-nowrap shrink-0 ${mutedTextCls}`}>
              {MODE_LABELS[snapshot.mode]}
            </span>
            <span className={mutedTextCls} aria-hidden="true">
              ·
            </span>
            <span className="text-sm font-bold tabular-nums whitespace-nowrap shrink-0">
              Points {snapshot.totalScore}
              {pointsPopup !== null && (
                <span className="ml-1.5 text-xs font-bold text-emerald-600">
                  +{pointsPopup}
                </span>
              )}
            </span>
            <span className={mutedTextCls} aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-bold tabular-nums text-amber-700 whitespace-nowrap shrink-0">
              <Coins className="h-3.5 w-3.5 text-amber-500" />
              {snapshot.coins} Coins
              {coinsPopup !== null && (
                <span className="ml-1 text-xs font-bold text-emerald-600">
                  +{coinsPopup}
                </span>
              )}
            </span>
            {totalBasketItems > 0 && (
              <>
                <span className={mutedTextCls} aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-emerald-700 whitespace-nowrap shrink-0">
                  <ShoppingBasket className="h-3.5 w-3.5" />
                  Basket {totalBasketItems}
                </span>
              </>
            )}
            {(snapshot.mode === 'bookshop' || bagBooks.length > 0) && (
              <>
                <span className={mutedTextCls} aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-emerald-800 whitespace-nowrap shrink-0">
                  <ShoppingBag className="h-3.5 w-3.5" />
                  Bag {bagBooks.length}
                </span>
              </>
            )}
            <button
              type="button"
              onClick={() => engine?.toggleMouseLook()}
              title="Toggle Mouse Perspective Turning (Esc)"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                snapshot.mouseLookEnabled
                  ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
              }`}
            >
              {snapshot.mouseLookEnabled ? (
                <>
                  <MousePointer className="h-3.5 w-3.5" />
                  Look: On (Esc)
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Look: Paused (Esc)
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => engine?.toggleNightMode()}
              title="Toggle Day / Night Mode (N)"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                snapshot.nightMode
                  ? 'bg-slate-900 text-amber-200 hover:bg-slate-800'
                  : 'bg-sky-50 text-sky-900 hover:bg-sky-100'
              }`}
            >
              {snapshot.nightMode ? (
                <>
                  <Moon className="h-3.5 w-3.5 text-amber-300" />
                  Night (N)
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                  Day (N)
                </>
              )}
            </button>

            {snapshot.multiplayer.roomCode && (
              <>
                <span className={mutedTextCls} aria-hidden="true">
                  ·
                </span>
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-900 border border-violet-200">
                  <Users className="h-3.5 w-3.5 text-violet-600 shrink-0" />
                  <span className="font-mono tracking-wider font-bold">
                    {snapshot.multiplayer.roomCode}
                  </span>
                  <span className="text-violet-500">
                    ({snapshot.multiplayer.players.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (snapshot.multiplayer.roomCode) {
                        navigator.clipboard?.writeText(snapshot.multiplayer.roomCode);
                        setCopiedCode(true);
                        window.setTimeout(() => setCopiedCode(false), 1600);
                      }
                    }}
                    className="ml-0.5 rounded p-0.5 text-violet-600 hover:bg-violet-200/70 cursor-pointer"
                    title="Copy Room Code"
                  >
                    {copiedCode ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => engine?.leaveMultiplayerRoom()}
                    className="ml-0.5 inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-200 cursor-pointer"
                    title="Leave Room"
                  >
                    <LogOut className="h-2.5 w-2.5" />
                    Leave
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Right-Side Contextual Cards (Bakery Dialogue / Live Farm Status / Book Counter / City Exchange Desk) */}
          {snapshot.mode === 'cakes' && snapshot.cakes.dialogue && (
            <div
              className={`pointer-events-auto max-w-sm rounded-xl px-4 py-2.5 ${surfaceCls}`}
            >
              <div className="flex items-start gap-2.5">
                <MessageCircle
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    snapshot.cakes.dialogue.tone === 'happy'
                      ? 'text-emerald-600'
                      : snapshot.cakes.dialogue.tone === 'oops'
                      ? 'text-rose-600'
                      : 'text-pink-600'
                  }`}
                />
                <div className="text-xs leading-snug">
                  <span className="font-bold text-slate-900">
                    {snapshot.cakes.dialogue.speaker}:{' '}
                  </span>
                  <span className="text-slate-700">{snapshot.cakes.dialogue.text}</span>
                </div>
              </div>
            </div>
          )}

          {snapshot.mode === 'town' && snapshot.farm.inFarmZone && (
            <div
              className={`pointer-events-auto w-[340px] max-w-[92vw] rounded-2xl p-3.5 ${surfaceCls}`}
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-900/10">
                <div className="flex items-center gap-1.5">
                  <Sprout className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span className="font-display text-sm font-bold text-slate-900">
                    Purble Valley Farm Market
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-amber-700">
                  Sell high in City Exchange
                </span>
              </div>

              {snapshot.farm.farmerMessage && (
                <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs leading-snug text-amber-950 border border-amber-200/70">
                  {snapshot.farm.farmerMessage}
                </p>
              )}

              {snapshot.farm.focusedPlot && (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2 border border-emerald-200/80">
                  <div className="text-xs">
                    <div className="font-bold text-slate-900">
                      {snapshot.farm.focusedPlot.name}
                    </div>
                    <div className="text-[11px] text-emerald-800 tabular-nums">
                      {snapshot.farm.focusedPlot.stock > 0
                        ? `${snapshot.farm.focusedPlot.stock}/${snapshot.farm.focusedPlot.maxStock} ready · Farm ${snapshot.farm.focusedPlot.farmPrice}c -> City ${snapshot.farm.focusedPlot.marketPrice}c`
                        : `Growing (${snapshot.farm.focusedPlot.growthPct}%)...`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => engine?.harvestFarmPlot(snapshot.farm.focusedPlot!.id)}
                    disabled={snapshot.farm.focusedPlot.stock <= 0}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Harvest {snapshot.farm.focusedPlot.farmPrice}c (F)
                  </button>
                </div>
              )}

              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                {snapshot.farm.plots.map((plot) => (
                  <button
                    key={plot.id}
                    type="button"
                    onClick={() => engine?.harvestFarmPlot(plot.id)}
                    className="flex flex-col rounded-lg bg-slate-50 px-2.5 py-1.5 text-left border border-slate-900/10 hover:bg-emerald-50/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-900">
                      <span className="truncate">{plot.name}</span>
                      <span className="tabular-nums text-amber-700">{plot.farmPrice}c</span>
                    </div>
                    <span className="text-[10px] tabular-nums text-slate-600">
                      {plot.stock > 0
                        ? `${plot.stock}/${plot.maxStock} ready`
                        : `Growing ${plot.growthPct}%`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

        </div>
      )}

      {/* Contextual Center-Bottom Prompt (Nearby Door Enter / Book Pick & Billing / Exchange Sell-All / 3D Hover) */}
      <div className="pointer-events-none mb-24 flex flex-col items-center gap-2">
        {snapshot.mode === 'town' && snapshot.nearbyBuilding && !snapshot.enteringBuilding && (
          <button
            type="button"
            onClick={() => engine?.enterNearbyBuilding()}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xl hover:bg-slate-800 transition-transform active:scale-95 cursor-pointer"
          >
            <DoorOpen className="h-4 w-4 text-amber-300" />
            Enter {BUILDING_TITLES[snapshot.nearbyBuilding]} (E)
          </button>
        )}

        {snapshot.mode === 'town' &&
          snapshot.hoveredBuilding &&
          snapshot.hoveredBuilding !== snapshot.nearbyBuilding && (
            <div className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${surfaceCls}`}>
              {HOVER_DESCRIPTIONS[snapshot.hoveredBuilding]}
            </div>
          )}

        {snapshot.mode === 'cakes' && snapshot.multiplayer.coopNotice && (
          <div className="rounded-xl bg-violet-700 px-4 py-1.5 text-xs font-semibold text-white shadow-xl">
            {snapshot.multiplayer.coopNotice}
          </div>
        )}

        {snapshot.mode === 'cakes' && snapshot.cakes.hoveredOption && (
          <div className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${surfaceCls}`}>
            {snapshot.cakes.hoveredOption}
          </div>
        )}

        {snapshot.mode === 'bookshop' && snapshot.bookshop.nearBillingSpot && bagBooks.length > 0 && (
          <button
            type="button"
            onClick={() => engine?.bookShopCheckoutBag()}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xl hover:bg-emerald-600 transition-transform active:scale-95 cursor-pointer"
          >
            <ShoppingBag className="h-4 w-4 text-amber-300" />
            Confirm &amp; Buy Books ({bagBooks.length} · {bagTotalCoins} Coins) [E]
          </button>
        )}

        {snapshot.mode === 'bookshop' && nearbyBook && !snapshot.bookshop.nearBillingSpot && (
          <button
            type="button"
            onClick={() => engine?.bookShopPickNearby()}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xl hover:bg-slate-800 transition-transform active:scale-95 cursor-pointer"
          >
            <BookOpen className="h-4 w-4 text-emerald-300" />
            Press [P] or Click to Pick &ldquo;{nearbyBook.title}&rdquo; ({nearbyBook.priceCoins}c)
          </button>
        )}

        {snapshot.mode === 'bookshop' && snapshot.bookshop.hoveredItem && (
          <div className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${surfaceCls}`}>
            {snapshot.bookshop.hoveredItem}
          </div>
        )}

        {snapshot.mode === 'exchange' && snapshot.exchange.countingCoinsActive && (
          <div className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-xl">
            Counting Gold Coins on Counter…
          </div>
        )}

        {snapshot.mode === 'exchange' &&
          snapshot.exchange.nearCounter &&
          totalBasketItems > 0 &&
          !snapshot.exchange.countingCoinsActive && (
            <button
              type="button"
              onClick={() => engine?.exchangeSellAllBasket()}
              className="pointer-events-auto inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-xl hover:bg-amber-400 transition-transform active:scale-95 cursor-pointer"
            >
              <Coins className="h-4 w-4" />
              Click or Press [E] to Sell ALL ({totalBasketItems} items · +{totalBasketCityValue} Coins)
            </button>
          )}

        {snapshot.mode === 'exchange' && snapshot.exchange.hoveredItem && (
          <div className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${surfaceCls}`}>
            {snapshot.exchange.hoveredItem}
          </div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div
        className={`pointer-events-none fixed left-1/2 bottom-5 flex flex-col items-center transition-transform duration-300 ease-out ${
          snapshot.mode === 'cakes' || snapshot.mode === 'town'
            ? 'w-[min(940px,94vw)] md:left-[calc(50%-132px)] md:w-[min(680px,calc(100vw-296px))] lg:left-[calc(50%-148px)] lg:w-[min(740px,calc(100vw-340px))]'
            : 'w-[min(940px,94vw)]'
        }`}
        style={{
          transform: dockOpen ? 'translate(-50%, 0)' : 'translate(-50%, calc(100% - 34px))',
        }}
      >
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className={`pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg rounded-b-md px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${surfaceCls}`}
          title="Toggle Controls (H)"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Hide Controls
            </>
          ) : (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Show Controls
            </>
          )}
        </button>

        <div className={`pointer-events-auto w-full rounded-2xl p-3 sm:p-3.5 ${surfaceCls}`}>
          {snapshot.mode === 'avatar' ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-900/10">
                {/* Preset Avatars */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-600 mr-1">Presets:</span>
                  {AVATAR_PRESETS.map((preset, idx) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => engine?.selectAvatarPreset(idx)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                        snapshot.avatar.name === preset.name &&
                        snapshot.avatar.skinColor === preset.skinColor
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                      }`}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>

                {/* Skin Color Swatches */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-600 mr-1">Color:</span>
                  {AVATAR_SKIN_COLORS.map((col) => (
                    <button
                      key={col.name}
                      type="button"
                      onClick={() => engine?.setAvatarSkinColor(col.hex)}
                      title={col.name}
                      className={`h-6 w-6 rounded-full border-2 cursor-pointer transition-transform ${
                        snapshot.avatar.skinColor === col.hex
                          ? 'border-slate-900 scale-110'
                          : 'border-white shadow'
                      }`}
                      style={{ backgroundColor: `#${col.hex.toString(16).padStart(6, '0')}` }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleMusic}
                    className={`inline-flex items-center justify-center rounded-lg p-1.5 cursor-pointer ${
                      musicMuted ? 'bg-slate-100 text-slate-400' : 'bg-violet-100 text-violet-700'
                    }`}
                    title={musicMuted ? 'Enable Ambient Music' : 'Mute Ambient Music'}
                    aria-label={musicMuted ? 'Enable ambient music' : 'Mute ambient music'}
                  >
                    <Music className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="inline-flex items-center justify-center rounded-lg bg-slate-100 p-1.5 cursor-pointer"
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
                    <User className="h-3.5 w-3.5 text-violet-600 shrink-0" />
                    <span className="text-slate-500">Name:</span>
                    <input
                      type="text"
                      maxLength={16}
                      value={snapshot.avatar.name}
                      onChange={(e) => engine?.setAvatarName(e.target.value)}
                      placeholder="Your name..."
                      className="w-24 bg-transparent font-bold text-slate-900 focus:outline-none border-b border-slate-300 focus:border-violet-600"
                    />
                  </div>
                  {AVATAR_SLOTS.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => engine?.cycleAvatarTrait(slot)}
                      className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-200 cursor-pointer"
                    >
                      <span className="capitalize text-slate-500">{slot}:</span>{' '}
                      <span className="font-semibold">
                        {SHOP_TRAIT_NAMES[slot][snapshot.avatar[slot] % 5]}
                      </span>
                    </button>
                  ))}
                </div>

                {snapshot.multiplayer.roomCode ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => engine?.confirmAvatarAndEnterVillage()}
                      className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Back to Room ({snapshot.multiplayer.roomCode})
                    </button>
                    <button
                      type="button"
                      onClick={() => engine?.leaveMultiplayerRoom()}
                      className="rounded-xl bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-200 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Leave
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      engine?.clearMultiplayerError();
                      setPlayModeOpen(true);
                    }}
                    className="rounded-xl bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-700 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Continue to Play →
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Standard Top Row in Dock */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-current/10">
                <div className={`flex items-center gap-1 rounded-lg p-0.5 ${subtleBgCls}`}>
                  {DIFFICULTIES.map((d) => {
                    const active = snapshot.difficulty === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => engine?.setDifficulty(d.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white'
                            : `${mutedTextCls} hover:opacity-100`
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => engine?.walkToAndEnterBuilding('cakes')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      snapshot.mode === 'cakes'
                        ? 'bg-pink-600 text-white'
                        : `${subtleBgCls} hover:opacity-90`
                    }`}
                  >
                    <Cake className="h-3.5 w-3.5" />
                    Comfy Cakes
                  </button>
                  <button
                    type="button"
                    onClick={() => engine?.walkToAndEnterBuilding('bookshop')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      snapshot.mode === 'bookshop'
                        ? 'bg-emerald-600 text-white'
                        : `${subtleBgCls} hover:opacity-90`
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Book Shop
                  </button>
                  <button
                    type="button"
                    onClick={() => engine?.walkToAndEnterBuilding('exchange')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      snapshot.mode === 'exchange'
                        ? 'bg-amber-500 text-slate-950'
                        : `${subtleBgCls} hover:opacity-90`
                    }`}
                  >
                    <Landmark className="h-3.5 w-3.5" />
                    City Exchange
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => engine?.resetCamera()}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${subtleBgCls}`}
                    title="Reset Camera"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    View
                  </button>
                  <button
                    type="button"
                    onClick={toggleMusic}
                    className={`inline-flex items-center justify-center rounded-lg p-1.5 cursor-pointer ${
                      musicMuted ? `${subtleBgCls} opacity-50` : 'bg-amber-500/20 text-amber-700'
                    }`}
                    title={musicMuted ? 'Enable Ambient Music' : 'Mute Ambient Music'}
                    aria-label={musicMuted ? 'Enable ambient music' : 'Mute ambient music'}
                  >
                    <Music className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={toggleMute}
                    className={`inline-flex items-center justify-center rounded-lg p-1.5 cursor-pointer ${subtleBgCls}`}
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Active Mode Details Row */}
              <div className="pt-2.5">
                {snapshot.mode === 'town' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={mutedTextCls}>
                      WASD / Arrows: Explore Village, Park, Station &amp; West Farm · F or Click Crop: Harvest · E: Enter Building
                    </span>
                    <span className="font-semibold">
                      {snapshot.nearbyBuilding
                        ? `At ${BUILDING_TITLES[snapshot.nearbyBuilding]}`
                        : snapshot.farm.inFarmZone
                        ? 'At Purble Valley Farm'
                        : 'Exploring Village'}
                    </span>
                  </div>
                )}

                {snapshot.mode === 'cakes' && (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col gap-0.5 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900">
                            {snapshot.cakes.freeBake ? 'Free Bake Mode:' : 'Target Order:'}
                          </span>
                          {snapshot.cakes.freeBake ? (
                            <span className={mutedTextCls}>
                              Craft any multi-tier cake, pattern, card &amp; piped name! (+18 Coins)
                            </span>
                          ) : (
                            <span className={mutedTextCls}>
                              {snapshot.cakes.target.shape === 'square'
                                ? 'rectangle box'
                                : snapshot.cakes.target.shape}{' '}
                              · {snapshot.cakes.target.tiers}-tier {snapshot.cakes.target.batter} ·{' '}
                              {snapshot.cakes.target.icing} ({snapshot.cakes.target.pattern}) ·{' '}
                              {snapshot.cakes.target.topping} · {snapshot.cakes.target.topper}
                              {snapshot.cakes.target.cakeCard !== 'none'
                                ? ` · ${snapshot.cakes.target.cakeCard} card`
                                : ''}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500">
                          WASD: Walk Bakery (Café → Beverage Bar → Kitchen) · Esc: Pause/Resume Mouse Turn · Space: Next Step
                        </span>
                        {snapshot.cakes.feedback && (
                          <span
                            className={`font-medium ${
                              snapshot.cakes.feedbackType === 'success'
                                ? 'text-emerald-700'
                                : snapshot.cakes.feedbackType === 'error'
                                ? 'text-rose-600'
                                : mutedTextCls
                            }`}
                          >
                            {snapshot.cakes.feedback}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!snapshot.cakes.freeBake && snapshot.cakes.orderTimeLeft !== null && (
                          <span className="text-xs font-bold text-rose-600 tabular-nums mr-1">
                            {Math.ceil(snapshot.cakes.orderTimeLeft)}s
                          </span>
                        )}
                        <span className="text-xs font-semibold tabular-nums text-slate-700 mr-1">
                          Baked {snapshot.cakes.cakesCompleted}
                        </span>
                        <button
                          type="button"
                          onClick={() => engine?.cakesMoveNext()}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer whitespace-nowrap shrink-0"
                          title="Advance Conveyor to Next Step (Space)"
                        >
                          <SkipForward className="h-3.5 w-3.5" />
                          Next Step
                        </button>
                        <button
                          type="button"
                          onClick={() => engine?.cakesToggleConveyor()}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                            snapshot.cakes.conveyorRunning
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          }`}
                        >
                          {snapshot.cakes.conveyorRunning ? (
                            <>
                              <Pause className="h-3.5 w-3.5" />
                              Stop Belt
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" />
                              Start Belt
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => engine?.cakesResetPlate()}
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${subtleBgCls}`}
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          onClick={() => engine?.cakesDeliver()}
                          disabled={snapshot.cakes.animatingDelivery !== 'none'}
                          className="rounded-lg bg-pink-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-pink-700 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Deliver Cake
                        </button>
                      </div>
                    </div>

                    {/* Cake Writing / Card Text + Bakery Zones + Free Bake Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-900/10 text-xs">
                      <div className="flex items-center gap-1.5">
                        <PenLine className="h-3.5 w-3.5 text-pink-600 shrink-0" />
                        <input
                          type="text"
                          maxLength={16}
                          value={snapshot.cakes.current.cakeText ?? ''}
                          onChange={(e) => engine?.cakesSetText(e.target.value)}
                          placeholder="Write name on cake..."
                          className="w-40 sm:w-44 rounded-lg border border-slate-900/15 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-pink-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => engine?.cakesToggleFreeBake()}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                            snapshot.cakes.freeBake
                              ? 'bg-violet-600 text-white hover:bg-violet-700'
                              : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {snapshot.cakes.freeBake ? 'Free Bake: On' : 'Free Bake'}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500">Zones:</span>
                        <button
                          type="button"
                          onClick={() => engine?.cakesFocusZone('cafe')}
                          className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-800 hover:bg-slate-200 cursor-pointer"
                        >
                          Café &amp; Display
                        </button>
                        <button
                          type="button"
                          onClick={() => engine?.cakesFocusZone('beverage')}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-800 hover:bg-slate-200 cursor-pointer"
                        >
                          <Coffee className="h-3 w-3" />
                          Beverage Bar
                        </button>
                        <button
                          type="button"
                          onClick={() => engine?.cakesFocusZone('kitchen')}
                          className="rounded-lg bg-pink-50 px-2.5 py-1 font-semibold text-pink-700 hover:bg-pink-100 cursor-pointer"
                        >
                          Cake Kitchen
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {snapshot.mode === 'bookshop' && (
                  <div className="flex flex-col gap-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-emerald-700">
                            Page &amp; Leaf Books
                          </span>
                          <span className={mutedTextCls}>·</span>
                          <span className="font-semibold tabular-nums">
                            Bag {bagBooks.length} ({bagTotalCoins}c) · Owned {ownedBooks.length}
                          </span>
                        </div>
                        <span className={mutedTextCls}>
                          {snapshot.bookshop.feedback}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {bagBooks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => engine?.bookShopCheckoutBag()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            Buy Bag ({bagTotalCoins}c) [E]
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => engine?.setMode('town')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <DoorOpen className="h-3.5 w-3.5" />
                          Exit to Village
                        </button>
                      </div>
                    </div>

                    {(bagBooks.length > 0 || ownedBooks.length > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-900/10">
                        {bagBooks.map((book) => (
                          <button
                            key={book.id}
                            type="button"
                            onClick={() => engine?.bookShopRemoveFromBag(book.id)}
                            title="Put back on shelf"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
                          >
                            <span>In Bag: {book.title} ({book.priceCoins}c)</span>
                            <X className="h-3 w-3 text-emerald-700" />
                          </button>
                        ))}
                        {ownedBooks.map((book) => (
                          <button
                            key={book.id}
                            type="button"
                            onClick={() => engine?.bookShopReturnBook(book.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-200 cursor-pointer"
                          >
                            Return &ldquo;{book.title}&rdquo; (+{book.sellCoins}c)
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {snapshot.mode === 'exchange' && (
                  <div className="flex flex-col gap-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-amber-700">
                            Purble City Exchange
                          </span>
                          <span className={mutedTextCls}>·</span>
                          <span className="font-semibold tabular-nums">
                            Basket {totalBasketItems} items ({totalBasketCityValue}c) · Earned {snapshot.exchange.totalEarnedCoins}c
                          </span>
                        </div>
                        <span className={mutedTextCls}>
                          {snapshot.exchange.feedback}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => engine?.exchangeSellAllBasket()}
                          disabled={totalBasketItems === 0}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Coins className="h-3.5 w-3.5" />
                          Sell All (+{totalBasketCityValue}c)
                        </button>
                        <button
                          type="button"
                          onClick={() => engine?.exchangeRedeemPoints()}
                          disabled={snapshot.totalScore < 100}
                          className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Mint 100 Pts → +10c
                        </button>
                        <button
                          type="button"
                          onClick={() => engine?.setMode('town')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <DoorOpen className="h-3.5 w-3.5" />
                          Exit to Village
                        </button>
                      </div>
                    </div>

                    {ownedBooks.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-900/10">
                        <span className="text-[11px] font-semibold text-slate-500">Trade Books:</span>
                        {ownedBooks.map((book) => (
                          <button
                            key={book.id}
                            type="button"
                            onClick={() => engine?.exchangeSellBook(book.id)}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-200 cursor-pointer"
                          >
                            Sell &ldquo;{book.title}&rdquo; (+{book.sellCoins + 2}c)
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom-Right Bakery Room Chat (Customers, Chef Pip & Regulars sharing tips, stories & chit-chat) */}
      {snapshot.mode === 'cakes' && (
        <div className="pointer-events-auto fixed right-4 bottom-5 z-10 hidden md:flex w-[275px] lg:w-[320px] flex-col rounded-2xl bg-white/95 text-slate-900 border border-slate-900/10 shadow-xl">
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-900/10">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-pink-600 shrink-0" />
              <span className="font-display text-sm font-bold tracking-tight text-slate-900">
                Bakery Room Chat
              </span>
            </div>
            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label={chatOpen ? 'Minimize bakery chat' : 'Expand bakery chat'}
            >
              {chatOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>
          </div>

          {chatOpen && (
            <div
              ref={chatScrollRef}
              className="flex max-h-44 flex-col gap-2.5 overflow-y-auto px-3.5 py-3 text-xs"
            >
              {snapshot.cakes.chatLog.map((msg) => {
                const tagLabel =
                  msg.category === 'tip'
                    ? 'Tip'
                    : msg.category === 'story'
                    ? 'Story'
                    : msg.category === 'order'
                    ? 'Order'
                    : 'Chat';
                const speakerColor =
                  msg.role === 'chef'
                    ? 'text-violet-700'
                    : msg.role === 'regular'
                    ? 'text-emerald-700'
                    : 'text-pink-700';

                return (
                  <div key={msg.id} className="leading-relaxed border-b border-slate-900/5 pb-2 last:border-b-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span className={`font-bold ${speakerColor}`}>{msg.speaker}</span>
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-500">{tagLabel}</span>
                      </div>
                      <span className="tabular-nums text-slate-400">{msg.time}</span>
                    </div>
                    <p className="mt-0.5 text-slate-700">{msg.text}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Post-Avatar Play Mode Selector (Free Play / Create Room / Join with Room Code) */}
      {snapshot.mode === 'avatar' && playModeOpen && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 text-slate-900 shadow-2xl border border-slate-900/10">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-900/10">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Choose How to Play
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Playing as <span className="font-bold text-violet-700">{snapshot.avatar.name.trim() || 'Player'}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlayModeOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Back to avatar customization"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {snapshot.multiplayer.error && (
              <div className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 border border-rose-200">
                {snapshot.multiplayer.error}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-3">
              {/* Option 1: Free Play (Current Solo Mode) */}
              <button
                type="button"
                onClick={() => {
                  setPlayModeOpen(false);
                  engine?.confirmAvatarAndEnterVillage();
                }}
                className="flex items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-left text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-sm font-bold">Free Play (Solo)</div>
                  <div className="text-xs text-slate-300">
                    Explore Purble Valley, bake, farm &amp; trade on your own
                  </div>
                </div>
                <Play className="h-4 w-4 text-amber-300 shrink-0" />
              </button>

              {/* Option 2: Create a New Multiplayer Room */}
              <button
                type="button"
                disabled={snapshot.multiplayer.status === 'connecting'}
                onClick={() => engine?.createMultiplayerRoom()}
                className="flex items-center justify-between gap-3 rounded-xl bg-violet-600 px-4 py-3 text-left text-white hover:bg-violet-700 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-sm font-bold">
                    {snapshot.multiplayer.status === 'connecting' ? 'Connecting…' : 'Create New Room'}
                  </div>
                  <div className="text-xs text-violet-100">
                    Get a shareable room code to roam, chat &amp; bake together
                  </div>
                </div>
                <Plus className="h-5 w-5 text-white shrink-0" />
              </button>

              {/* Option 3: Join Existing Room with Code */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (joinCodeInput.trim()) {
                    engine?.joinMultiplayerRoom(joinCodeInput.trim());
                  }
                }}
                className="rounded-xl bg-slate-50 p-3 border border-slate-900/10"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 mb-2">
                  <KeyRound className="h-3.5 w-3.5 text-emerald-600" />
                  Join a Friend&rsquo;s Room
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCodeInput}
                    onChange={(e) => {
                      engine?.clearMultiplayerError();
                      setJoinCodeInput(e.target.value.toUpperCase());
                    }}
                    placeholder="Enter Room Code (e.g. K7M4P2)"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold uppercase tracking-wider text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!joinCodeInput.trim() || snapshot.multiplayer.status === 'connecting'}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Join Room
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Separate Multiplayer Room Chat & Live Players Panel */}
      {snapshot.mode !== 'avatar' && snapshot.multiplayer.roomCode && (
        <div className="pointer-events-auto fixed left-4 top-20 z-10 flex w-[275px] sm:w-[300px] flex-col rounded-2xl bg-white/95 text-slate-900 border border-slate-900/10 shadow-xl">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-900/10">
            <div className="flex items-center gap-2 min-w-0">
              <Users className="h-4 w-4 text-violet-600 shrink-0" />
              <span className="font-display text-sm font-bold text-slate-900 truncate">
                Room Chat
              </span>
              <span className="rounded bg-violet-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-violet-800">
                {snapshot.multiplayer.roomCode}
              </span>
              {!roomChatOpen && unreadRoomMsgs > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                  {unreadRoomMsgs}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setRoomChatOpen((v) => !v)}
              className="rounded-md p-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label={roomChatOpen ? 'Minimize room chat' : 'Expand room chat'}
            >
              {roomChatOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>
          </div>

          {roomChatOpen && (
            <>
              {/* Online Room Members with Live Scene Badges */}
              <div className="flex flex-wrap gap-1.5 px-3 py-2 border-b border-slate-900/10 bg-slate-50/80 max-h-20 overflow-y-auto">
                {snapshot.multiplayer.players.map((p) => {
                  const isSelf = p.id === snapshot.multiplayer.localPlayerId;
                  const dotHex = `#${p.avatar.skinColor.toString(16).padStart(6, '0')}`;
                  return (
                    <div
                      key={p.id}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] border ${
                        isSelf
                          ? 'bg-violet-50 border-violet-200 text-violet-950 font-semibold'
                          : 'bg-white border-slate-200 text-slate-800 font-medium'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: dotHex }}
                      />
                      <span className="max-w-[84px] truncate">
                        {p.name}
                        {isSelf ? ' (You)' : ''}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        · {LOCATION_LABELS[p.mode]}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Chat History */}
              <div
                ref={roomChatScrollRef}
                className="flex h-44 flex-col gap-2 overflow-y-auto px-3 py-2.5 text-xs"
              >
                {snapshot.multiplayer.chatMessages.map((msg) => {
                  if (msg.system) {
                    return (
                      <div key={msg.id} className="text-center text-[11px] font-medium text-slate-500 py-0.5">
                        {msg.text}
                      </div>
                    );
                  }
                  const nameHex = `#${msg.skinColor.toString(16).padStart(6, '0')}`;
                  return (
                    <div key={msg.id} className="leading-snug">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold" style={{ color: nameHex }}>
                          {msg.senderName}
                        </span>
                        <span className="tabular-nums text-slate-400">{msg.time}</span>
                      </div>
                      <p className="mt-0.5 text-slate-800 break-words">{msg.text}</p>
                    </div>
                  );
                })}
              </div>

              {/* Send Chat Message */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!roomChatInput.trim()) return;
                  engine?.sendRoomChat(roomChatInput);
                  setRoomChatInput('');
                }}
                className="flex items-center gap-1.5 border-t border-slate-900/10 p-2"
              >
                <input
                  type="text"
                  maxLength={180}
                  value={roomChatInput}
                  onChange={(e) => setRoomChatInput(e.target.value)}
                  placeholder="Say hi to your room..."
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!roomChatInput.trim()}
                  className="inline-flex items-center justify-center rounded-lg bg-violet-600 p-1.5 text-white hover:bg-violet-700 disabled:opacity-45 cursor-pointer"
                  aria-label="Send message"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* Bottom-Right Circular 2D Mini-Map (shown when outside in the Village without entering any building) */}
      {snapshot.mode === 'town' && (
        <VillageMiniMap
          playerPos={snapshot.playerTownPos}
          pois={snapshot.villagePois}
          remotePlayers={snapshot.multiplayer.players}
          localPlayerId={snapshot.multiplayer.localPlayerId}
        />
      )}
    </div>
  );
};
