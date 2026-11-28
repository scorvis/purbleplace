import { useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { AVATAR_PRESETS } from './game/models';
import { PurbleEngine } from './game/PurbleEngine';
import type { GameHudSnapshot } from './game/types';

const INITIAL_SNAPSHOT: GameHudSnapshot = {
  mode: 'avatar',
  difficulty: 'beginner',
  totalScore: 0,
  lastPointsGain: 0,
  coins: 25,
  lastCoinsGain: 0,
  ownedBookIds: [],
  bookBagIds: [],
  basket: {
    corn: 0,
    wheat: 0,
    carrots: 0,
    onions: 0,
    coconuts: 0,
    eggs: 0,
    pumpkins: 0,
    tomatoes: 0,
  },
  mouseLookEnabled: true,
  nightMode: false,
  avatar: { ...AVATAR_PRESETS[0] },
  hoveredBuilding: null,
  nearbyBuilding: null,
  enteringBuilding: null,
  playerTownPos: { x: 0, z: 4.8, yaw: 0 },
  villagePois: [],
  farm: {
    inFarmZone: false,
    farmerMessage: null,
    focusedPlot: null,
    plots: [],
  },
  cakes: {
    target: {
      shape: 'round',
      batter: 'vanilla',
      tiers: 1,
      icing: 'pink',
      pattern: 'solid',
      topping: 'sprinkles',
      topper: 'cherry',
      cakeCard: 'none',
      cakeText: '',
    },
    current: { tiers: 1, pattern: 'solid', cakeCard: 'none', cakeText: '' },
    activeStation: 0,
    freeBake: false,
    conveyorRunning: true,
    cakesCompleted: 0,
    mistakes: 0,
    feedback: null,
    feedbackType: 'neutral',
    hoveredOption: null,
    animatingDelivery: 'none',
    orderTimeLeft: null,
    dialogue: null,
    chatLog: [],
  },
  bookshop: {
    hoveredItem: null,
    selectedBook: null,
    nearbyBookId: null,
    nearBillingSpot: false,
    catalog: [],
    booksBrowsed: 0,
    feedback: 'Walk near any book & press [P] to pick into your bag, then press [E] at the Cash Register to buy!',
  },
  exchange: {
    hoveredItem: null,
    nearCounter: false,
    countingCoinsActive: false,
    feedback: 'Walk up to the Exchange Counter! See all 8 farm produce prices left & right, or press [E] to Sell ALL.',
    totalEarnedCoins: 0,
  },
  multiplayer: {
    playMode: 'solo',
    status: 'idle',
    roomCode: null,
    localPlayerId: null,
    error: null,
    players: [],
    chatMessages: [],
    coopNotice: null,
  },
};

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PurbleEngine | null>(null);
  const [snapshot, setSnapshot] = useState<GameHudSnapshot>(INITIAL_SNAPSHOT);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new PurbleEngine(
      container,
      (next) => setSnapshot(next),
      (lost) => setContextLost(lost)
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#cbe4f9]">
      <div ref={mountRef} className="h-full w-full" />

      {contextLost && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/85 text-white">
          <div className="rounded-xl bg-slate-800 px-6 py-4 text-center shadow-xl">
            <h2 className="font-display text-lg font-bold">Graphics Context Paused</h2>
            <p className="mt-1 text-sm text-slate-300">
              Restoring your 3D Purble Place scene…
            </p>
          </div>
        </div>
      )}

      <GameHUD snapshot={snapshot} engineRef={engineRef} />
    </main>
  );
}

export default App;
