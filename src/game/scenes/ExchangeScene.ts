import * as THREE from 'three';
import {
  buildCashRegister,
  buildFarmProduceMiniProp,
  buildPottedBakeryPlant,
  buildPurbleCharacter,
  createHingedDoor,
  createSpeechBubbleController,
} from '../models';
import { sound } from '../sound';
import {
  createCheckerTexture,
  createExchangeBoardTexture,
  createExchangeItemPlaqueTexture,
  createMarbleTexture,
  createRadialShadowTexture,
  createSellAllPlaqueTexture,
  createVillageBuildingSignTexture,
  drawExchangeItemPlaque,
  drawSellAllPlaque,
} from '../textures';
import type { BasketInventory, ExchangeHudState, FarmItemId } from '../types';
import { FARM_MARKET_PRICES } from './TownScene';

interface SolidBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface ProduceSlotDisplay {
  itemId: FarmItemId;
  accentHex: string;
  tex: THREE.CanvasTexture;
  ctx: CanvasRenderingContext2D;
}

interface AnimatedCoin {
  mesh: THREE.Mesh;
  active: boolean;
  delay: number;
  timer: number;
  phase: 'wait' | 'hop' | 'stack' | 'give';
  targetX: number;
  targetY: number;
  targetZ: number;
  tickPlayed: boolean;
}

const LEFT_RACK_ITEMS: { id: FarmItemId; accent: string }[] = [
  { id: 'tomatoes', accent: '#ef4444' },
  { id: 'onions', accent: '#a855f7' },
  { id: 'carrots', accent: '#f97316' },
  { id: 'pumpkins', accent: '#ea580c' },
];

const RIGHT_RACK_ITEMS: { id: FarmItemId; accent: string }[] = [
  { id: 'eggs', accent: '#fef08a' },
  { id: 'corn', accent: '#facc15' },
  { id: 'wheat', accent: '#eab308' },
  { id: 'coconuts', accent: '#34d399' },
];

export interface ExchangeActionResult {
  ok: boolean;
  coins: number;
  message: string;
}

export class ExchangeScene {
  public readonly root = new THREE.Group();
  public state: ExchangeHudState = {
    hoveredItem: null,
    nearCounter: false,
    countingCoinsActive: false,
    feedback:
      'Walk up to the Exchange Counter! See all 8 farm produce prices on your left & right, click any item or press [E] to Sell ALL.',
    totalEarnedCoins: 0,
  };

  private clickables: THREE.Object3D[] = [];
  private solidBoxes: SolidBox[] = [];
  private exitDoorPivot: THREE.Object3D | null = null;
  private exitDoorOpen = 0;
  private targetExitDoorOpen = 0;
  private exitingToVillage = false;
  private exitTimer = 0;

  private tellerSterling!: THREE.Group;
  private brokerPenny!: THREE.Group;
  private floatingCoin!: THREE.Mesh;
  private counterRing!: THREE.Mesh;
  private speechBubble = createSpeechBubbleController(3.2, 1.2);
  private bubbleTimer = 5.5;

  private produceDisplays: ProduceSlotDisplay[] = [];
  private produceProps: { itemId: FarmItemId; mesh: THREE.Object3D; baseY: number; carried: boolean }[] = [];
  private soundAmbienceTimer = 4.2;
  private sellAllPlaqueTex!: THREE.CanvasTexture;
  private sellAllPlaqueCtx!: CanvasRenderingContext2D;

  // 3D Coin-Counting & Handover Animation Pool
  private coinPool: AnimatedCoin[] = [];
  private coinAnimElapsed = 0;
  private coinGiveStart = 0;
  private tellerReachProgress = 0;

  private onStateChange: () => void;
  private onExitToVillage: () => void;
  private onSellAllFarm: () => ExchangeActionResult;
  private onSellFarmItem: (itemId: FarmItemId) => ExchangeActionResult;
  private onSellFirstBook: () => ExchangeActionResult;
  private onRedeemPoints: () => ExchangeActionResult;
  private disposables: { dispose: () => void }[] = [];

  constructor(
    maxAnisotropy: number,
    onStateChange: () => void,
    onExitToVillage: () => void,
    onSellAllFarm: () => ExchangeActionResult,
    onSellFarmItem: (itemId: FarmItemId) => ExchangeActionResult,
    onSellFirstBook: () => ExchangeActionResult,
    onRedeemPoints: () => ExchangeActionResult
  ) {
    this.onStateChange = onStateChange;
    this.onExitToVillage = onExitToVillage;
    this.onSellAllFarm = onSellAllFarm;
    this.onSellFarmItem = onSellFarmItem;
    this.onSellFirstBook = onSellFirstBook;
    this.onRedeemPoints = onRedeemPoints;

    const floorTex = createCheckerTexture(maxAnisotropy, '#f8fafc', '#cbd5e1', 12);
    const marbleTex = createMarbleTexture(maxAnisotropy);
    const signTex = createVillageBuildingSignTexture(
      'PURBLE CITY EXCHANGE',
      'FARM PRODUCE MARKET · COIN MINT · BOOK TRADE',
      '#0f172a',
      '#fbbf24',
      '#fffbeb',
      '#fde68a',
      maxAnisotropy
    );
    const boardTex = createExchangeBoardTexture(maxAnisotropy);
    const shadowTex = createRadialShadowTexture();
    this.disposables.push(floorTex, marbleTex, signTex, boardTex, shadowTex);

    const addShadow = (x: number, z: number, r = 0.7) => {
      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(r * 2, r * 2),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.78,
        })
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(x, 0.015, z);
      this.root.add(sh);
    };

    // Marble Checkered Hall Floor (20 × 16)
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 16),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.35 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);

    // Emerald & Gold Carpet Runner down the center aisle
    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 11.2),
      new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.85 })
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.012, 1.4);
    runner.receiveShadow = true;
    this.root.add(runner);

    const wallMat = new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.55 });
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3420, roughness: 0.58 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.88 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.8 });

    const walls: [number, number, number, number, number, number][] = [
      [0, 4.0, -7.9, 20, 8.0, 0],
      [0, 4.0, 7.9, 20, 8.0, Math.PI],
      [-9.9, 4.0, 0, 16, 8.0, Math.PI / 2],
      [9.9, 4.0, 0, 16, 8.0, -Math.PI / 2],
    ];
    walls.forEach(([wx, wy, wz, ww, wh, ry]) => {
      const grp = new THREE.Group();
      grp.position.set(wx, wy, wz);
      grp.rotation.y = ry;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.32), wallMat);
      upper.receiveShadow = true;
      grp.add(upper);
      const wainscot = new THREE.Mesh(new THREE.BoxGeometry(ww, 1.5, 0.38), navyMat);
      wainscot.position.y = -wh / 2 + 0.75;
      grp.add(wainscot);
      this.root.add(grp);
    });

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 8.0;
    this.root.add(ceiling);

    // Back Wall Sign & Live Market Rate Chalkboard
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.0, 1.65),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 })
    );
    sign.position.set(0, 6.2, -7.7);
    this.root.add(sign);

    const tickerBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 3.8),
      new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.5 })
    );
    tickerBoard.position.set(0, 3.45, -7.68);
    this.root.add(tickerBoard);

    // Grand Brass Teller Counter (Back Center)
    const counter = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.32, 1.45), navyMat);
    counter.position.set(0, 0.66, -4.1);
    counter.castShadow = true;
    counter.receiveShadow = true;
    this.root.add(counter);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(7.45, 0.12, 1.65), wallMat);
    counterTop.position.set(0, 1.36, -4.1);
    this.root.add(counterTop);
    addShadow(0, -4.1, 3.8);
    this.solidBoxes.push({ minX: -3.8, maxX: 3.8, minZ: -5.0, maxZ: -3.25 });

    // Brass Coin-Counting Tray centered on front of counter
    const trayRim = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.06, 0.85), brassMat);
    trayRim.position.set(0, 1.44, -3.56);
    this.root.add(trayRim);
    const trayVelvet = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.03, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.88 })
    );
    trayVelvet.position.set(0, 1.465, -3.56);
    this.root.add(trayVelvet);

    // Clickable Center "PRESS [E] TO SELL ALL" Plaque mounted cleanly on front of Counter
    const sellAllInit = createSellAllPlaqueTexture(0, 0, maxAnisotropy);
    this.sellAllPlaqueTex = sellAllInit.tex;
    this.sellAllPlaqueCtx = sellAllInit.ctx;
    this.disposables.push(this.sellAllPlaqueTex);

    const sellAllSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 0.86),
      new THREE.MeshStandardMaterial({ map: this.sellAllPlaqueTex, roughness: 0.35 })
    );
    sellAllSign.position.set(0, 0.82, -3.35);
    sellAllSign.layers.enable(1);
    sellAllSign.userData.exchangeAction = 'sellAllFarm';
    sellAllSign.userData.hoverLabel = 'Press [E] or Click to Sell ALL Carried Farm Produce!';
    this.root.add(sellAllSign);
    this.clickables.push(sellAllSign);

    // Glowing Golden Floor Marker Ring in front of Counter
    this.counterRing = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.16, 36),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.52,
      })
    );
    this.counterRing.rotation.x = -Math.PI / 2;
    this.counterRing.position.set(0, 0.022, -2.25);
    this.root.add(this.counterRing);

    // Cash Registers flanking the Coin Tray
    for (const rx of [-2.4, 2.4]) {
      const reg = buildCashRegister();
      reg.position.set(rx, 1.42, -4.1);
      this.root.add(reg);
    }

    // Floating Giant Spinning Gold Coin Emblem above Counter
    this.floatingCoin = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.14, 24), goldMat);
    this.floatingCoin.rotation.x = Math.PI / 2;
    this.floatingCoin.position.set(0, 2.65, -4.1);
    this.floatingCoin.layers.enable(1);
    this.floatingCoin.userData.exchangeAction = 'redeemPoints';
    this.floatingCoin.userData.hoverLabel = 'Click Gold Emblem: Mint 100 Bakery Pts -> +10 Coins';
    this.root.add(this.floatingCoin);
    this.clickables.push(this.floatingCoin);

    // Teller Sterling & Broker Penny behind Counter
    this.tellerSterling = buildPurbleCharacter(
      { hat: 2, eyes: 4, nose: 0, mouth: 3, outfit: 2 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.88,
      0x2563eb,
      true,
      false
    );
    this.tellerSterling.position.set(-1.35, 0, -5.55);
    this.root.add(this.tellerSterling);
    addShadow(-1.35, -5.55, 0.68);
    this.solidBoxes.push({ minX: -2.05, maxX: -0.65, minZ: -6.25, maxZ: -4.85 });

    this.brokerPenny = buildPurbleCharacter(
      { hat: 3, eyes: 0, nose: 2, mouth: 0, outfit: 3 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.86,
      0xf59e0b,
      true,
      false
    );
    this.brokerPenny.position.set(1.35, 0, -5.55);
    this.root.add(this.brokerPenny);
    addShadow(1.35, -5.55, 0.68);
    this.solidBoxes.push({ minX: 0.65, maxX: 2.05, minZ: -6.25, maxZ: -4.85 });

    this.speechBubble.sprite.position.set(-1.35, 2.7, -5.55);
    this.speechBubble.show(
      'Teller Sterling',
      'Step up to the counter! Click any item left/right or press [E] to Sell ALL for gold coins!',
      '#d97706'
    );
    this.root.add(this.speechBubble.sprite);

    // =========================================================================
    // 3D LEFT & RIGHT TIERED PRODUCE DISPLAY RACKS IN FRONT OF TELLER COUNTER
    // (When user approaches counter, Tomatoes/Onions/Carrots/Pumpkins sit clearly on Left,
    //  Eggs/Corn/Wheat/Coconuts sit clearly on Right, stacked top-to-bottom in 3D!)
    // =========================================================================
    const buildRack = (
      side: -1 | 1,
      items: { id: FarmItemId; accent: string }[]
    ) => {
      const rack = new THREE.Group();
      const rx = side * 3.15;
      const rz = -2.25;
      rack.position.set(rx, 0, rz);
      // Angled cleanly toward center aisle so both racks face the player approaching counter
      rack.rotation.y = side * -0.42;

      const backBoard = new THREE.Mesh(new THREE.BoxGeometry(2.35, 3.35, 0.16), navyMat);
      backBoard.position.set(0, 1.72, -0.22);
      backBoard.castShadow = true;
      backBoard.receiveShadow = true;
      rack.add(backBoard);

      const frameTop = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.28), brassMat);
      frameTop.position.set(0, 3.44, -0.18);
      rack.add(frameTop);

      items.forEach((entry, idx) => {
        // Top-to-bottom 4 shelves: y = 2.95, 2.22, 1.49, 0.76
        const shelfY = 2.9 - idx * 0.72;
        const meta = FARM_MARKET_PRICES[entry.id];

        const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.08, 0.56), woodMat);
        ledge.position.set(0, shelfY - 0.18, 0.08);
        ledge.castShadow = true;
        rack.add(ledge);

        // 3D Produce Model on the inner side of shelf
        const prop = buildFarmProduceMiniProp(entry.id);
        prop.position.set(side * -0.68, shelfY - 0.14, 0.16);
        prop.scale.setScalar(1.22);
        rack.add(prop);
        this.produceProps.push({
          itemId: entry.id,
          mesh: prop,
          baseY: shelfY - 0.14,
          carried: false,
        });

        // Live 3D Plaque showing Name, Market Price, & Player Carried Qty
        const { tex, ctx } = createExchangeItemPlaqueTexture(
          meta.label,
          meta.marketPrice,
          0,
          entry.accent,
          maxAnisotropy
        );
        this.disposables.push(tex);
        this.produceDisplays.push({
          itemId: entry.id,
          accentHex: entry.accent,
          tex,
          ctx,
        });

        const plaque = new THREE.Mesh(
          new THREE.PlaneGeometry(1.38, 0.62),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 })
        );
        plaque.position.set(side * 0.32, shelfY + 0.08, -0.11);
        plaque.layers.enable(1);
        plaque.userData.sellFarmId = entry.id;
        plaque.userData.hoverLabel = `Click to Sell ${meta.label} (${meta.marketPrice}c each)`;
        rack.add(plaque);
        this.clickables.push(plaque);

        // Make prop clickable as well
        const propHit = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 0.52, 0.52),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        propHit.position.set(side * -0.68, shelfY + 0.04, 0.16);
        propHit.layers.set(1);
        propHit.userData.sellFarmId = entry.id;
        propHit.userData.hoverLabel = `Click to Sell ${meta.label} (${meta.marketPrice}c each)`;
        rack.add(propHit);
        this.clickables.push(propHit);
      });

      this.root.add(rack);
      addShadow(rx, rz, 1.35);
      this.solidBoxes.push({ minX: rx - 1.25, maxX: rx + 1.25, minZ: rz - 0.95, maxZ: rz + 0.95 });
    };

    buildRack(-1, LEFT_RACK_ITEMS);
    buildRack(1, RIGHT_RACK_ITEMS);

    // RIGHT SIDE STATION: Rare Book & Asset Appraisal Desk (Sell Owned Books for Coins!)
    const bookDesk = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.15, 2.2), navyMat);
    bookDesk.position.set(6.5, 0.575, 1.4);
    bookDesk.castShadow = true;
    this.root.add(bookDesk);
    addShadow(6.5, 1.4, 1.5);
    this.solidBoxes.push({ minX: 5.15, maxX: 7.85, minZ: 0.2, maxZ: 2.6 });

    const appraisalPad = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.1, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.7 })
    );
    appraisalPad.position.set(6.5, 1.2, 1.4);
    appraisalPad.layers.enable(1);
    appraisalPad.userData.exchangeAction = 'sellBook';
    appraisalPad.userData.hoverLabel = 'Click Appraisal Desk: Sell an Owned Book for Coins';
    this.root.add(appraisalPad);
    this.clickables.push(appraisalPad);

    const bookProp = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.14, 0.72),
      new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.42 })
    );
    bookProp.position.set(6.5, 1.32, 1.4);
    bookProp.layers.enable(1);
    bookProp.userData.exchangeAction = 'sellBook';
    bookProp.userData.hoverLabel = 'Click Appraisal Desk: Sell an Owned Book for Coins';
    this.root.add(bookProp);
    this.clickables.push(bookProp);

    // Pre-allocate 16 Gold Coins for the 3D Coin-Counting & Handover Animation
    const coinGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.032, 16);
    const animCoinMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.28,
      roughness: 0.18,
      metalness: 0.9,
    });
    this.disposables.push(coinGeo, animCoinMat);

    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(coinGeo, animCoinMat);
      m.visible = false;
      m.castShadow = true;
      this.root.add(m);
      this.coinPool.push({
        mesh: m,
        active: false,
        delay: 0,
        timer: 0,
        phase: 'wait',
        targetX: 0,
        targetY: 1.5,
        targetZ: -3.56,
        tickPlayed: false,
      });
    }

    // Potted Marble Hall Plants
    for (const [px, pz] of [
      [-8.3, 6.2],
      [8.3, 6.2],
      [-8.3, -6.4],
      [8.3, -6.4],
    ] as const) {
      const plant = buildPottedBakeryPlant(1.15);
      plant.position.set(px, 0, pz);
      this.root.add(plant);
      addShadow(px, pz, 0.7);
      this.solidBoxes.push({ minX: px - 0.7, maxX: px + 0.7, minZ: pz - 0.7, maxZ: pz + 0.7 });
    }

    // Exit Door back to Village (z = +7.75)
    const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 4.0, 0.32), navyMat);
    exitFrame.position.set(0, 2.0, 7.75);
    this.root.add(exitFrame);

    const exitDoor = createHingedDoor(2.1, 3.6, 0x1e293b, 0xfbbf24, [0, 0.02, 7.66], true);
    exitDoor.rotation.y = Math.PI;
    this.exitDoorPivot = exitDoor.getObjectByName('doorPivot') ?? null;
    this.root.add(exitDoor);

    const doorCol = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 3.8, 0.9),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    doorCol.position.set(0, 1.9, 7.55);
    doorCol.layers.set(1);
    doorCol.userData.exchangeAction = 'exitDoor';
    doorCol.userData.hoverLabel = 'Click Door to Exit to Village';
    this.root.add(doorCol);
    this.clickables.push(doorCol);
  }

  public syncBasketBoard(basket: BasketInventory) {
    let totalItems = 0;
    let totalPayout = 0;
    for (const slot of this.produceDisplays) {
      const qty = basket[slot.itemId] ?? 0;
      const meta = FARM_MARKET_PRICES[slot.itemId];
      totalItems += qty;
      totalPayout += qty * meta.marketPrice;
      drawExchangeItemPlaque(slot.ctx, meta.label, meta.marketPrice, qty, slot.accentHex);
      slot.tex.needsUpdate = true;
    }
    for (const p of this.produceProps) {
      p.carried = (basket[p.itemId] ?? 0) > 0;
    }
    drawSellAllPlaque(this.sellAllPlaqueCtx, totalItems, totalPayout);
    this.sellAllPlaqueTex.needsUpdate = true;
  }

  public updateProximity(px: number, pz: number) {
    const near = Math.hypot(px - 0, pz - -2.25) < 3.4;
    if (near !== this.state.nearCounter) {
      this.state.nearCounter = near;
      this.onStateChange();
    }
  }

  public startCoinCountAnimation(totalCoins: number) {
    const count = Math.min(16, Math.max(2, Math.ceil(totalCoins / 2)));
    this.coinAnimElapsed = 0;
    this.coinGiveStart = count * 0.07 + 0.55;
    this.tellerReachProgress = 1;
    this.state.countingCoinsActive = true;

    for (let i = 0; i < this.coinPool.length; i++) {
      const c = this.coinPool[i];
      if (i < count) {
        const colIdx = i % 4;
        const layerIdx = Math.floor(i / 4);
        c.active = true;
        c.delay = i * 0.068;
        c.timer = 0;
        c.phase = 'wait';
        c.targetX = -0.36 + colIdx * 0.24;
        c.targetY = 1.5 + layerIdx * 0.036;
        c.targetZ = -3.56 + (colIdx % 2 === 0 ? 0.06 : -0.06);
        c.tickPlayed = false;
        c.mesh.visible = false;
        c.mesh.scale.setScalar(1);
      } else {
        c.active = false;
        c.mesh.visible = false;
      }
    }
    this.onStateChange();
  }

  private say(speaker: 'Teller Sterling' | 'Broker Penny', text: string) {
    const npc = speaker === 'Teller Sterling' ? this.tellerSterling : this.brokerPenny;
    this.bubbleTimer = 5.4;
    this.speechBubble.sprite.position.set(npc.position.x, 2.7, npc.position.z);
    this.speechBubble.show(speaker, text, speaker === 'Teller Sterling' ? '#2563eb' : '#d97706');
    sound.speechBlip(speaker.charCodeAt(0));
  }

  public triggerSellAllFarm() {
    const res = this.onSellAllFarm();
    this.state.feedback = res.message;
    this.say('Teller Sterling', res.message);
    if (res.ok && res.coins > 0) {
      this.startCoinCountAnimation(res.coins);
    } else {
      this.onStateChange();
    }
  }

  public triggerSellFarmItem(itemId: FarmItemId) {
    const res = this.onSellFarmItem(itemId);
    this.state.feedback = res.message;
    this.say('Teller Sterling', res.message);
    if (res.ok && res.coins > 0) {
      this.startCoinCountAnimation(res.coins);
    } else {
      this.onStateChange();
    }
  }

  public triggerSellFirstBook() {
    const res = this.onSellFirstBook();
    this.state.feedback = res.message;
    this.say('Broker Penny', res.message);
    if (res.ok && res.coins > 0) {
      this.startCoinCountAnimation(res.coins);
    } else {
      this.onStateChange();
    }
  }

  public triggerRedeemPoints() {
    const res = this.onRedeemPoints();
    this.state.feedback = res.message;
    this.say('Teller Sterling', res.message);
    if (res.ok && res.coins > 0) {
      this.startCoinCountAnimation(res.coins);
    } else {
      this.onStateChange();
    }
  }

  public resolveCollision(x: number, z: number, radius = 0.6): [number, number] {
    let rx = THREE.MathUtils.clamp(x, -9.0, 9.0);
    let rz = THREE.MathUtils.clamp(z, -7.1, 7.1);
    for (let pass = 0; pass < 2; pass++) {
      for (const box of this.solidBoxes) {
        const minX = box.minX - radius;
        const maxX = box.maxX + radius;
        const minZ = box.minZ - radius;
        const maxZ = box.maxZ + radius;
        if (rx > minX && rx < maxX && rz > minZ && rz < maxZ) {
          const dLeft = Math.abs(rx - minX);
          const dRight = Math.abs(maxX - rx);
          const dBack = Math.abs(rz - minZ);
          const dFront = Math.abs(maxZ - rz);
          const m = Math.min(dLeft, dRight, dBack, dFront);
          if (m === dFront) rz = maxZ;
          else if (m === dBack) rz = minZ;
          else if (m === dLeft) rx = minX;
          else rx = maxX;
        }
      }
    }
    return [rx, rz];
  }

  public resetExitDoor() {
    this.exitingToVillage = false;
    this.exitTimer = 0;
    this.exitDoorOpen = 0;
    this.targetExitDoorOpen = 0;
    if (this.exitDoorPivot) this.exitDoorPivot.rotation.y = 0;
  }

  public getClickables(): THREE.Object3D[] {
    return this.clickables;
  }

  public handleHover(obj: THREE.Object3D | null) {
    const label = (obj?.userData.hoverLabel as string | undefined) ?? null;
    if (label !== this.state.hoveredItem) {
      this.state.hoveredItem = label;
      this.onStateChange();
    }
  }

  public handleMeshClick(obj: THREE.Object3D) {
    const farmId = obj.userData.sellFarmId as FarmItemId | undefined;
    if (farmId) {
      this.triggerSellFarmItem(farmId);
      return;
    }

    const act = obj.userData.exchangeAction as string | undefined;
    if (act === 'exitDoor') {
      if (!this.exitingToVillage) {
        this.exitingToVillage = true;
        this.exitTimer = 0;
        this.targetExitDoorOpen = 1;
        sound.whoosh();
      }
      return;
    }
    if (act === 'sellAllFarm') {
      this.triggerSellAllFarm();
    } else if (act === 'sellBook') {
      this.triggerSellFirstBook();
    } else if (act === 'redeemPoints') {
      this.triggerRedeemPoints();
    }
  }

  public update(delta: number, elapsed: number) {
    this.exitDoorOpen = THREE.MathUtils.damp(this.exitDoorOpen, this.targetExitDoorOpen, 10, delta);
    if (this.exitDoorPivot) {
      this.exitDoorPivot.rotation.y = -this.exitDoorOpen * Math.PI * 0.65;
    }
    if (this.exitingToVillage) {
      this.exitTimer += delta;
      if (this.exitTimer >= 0.48) {
        this.resetExitDoor();
        this.onExitToVillage();
        return;
      }
    }

    if (this.counterRing) {
      const mat = this.counterRing.material as THREE.MeshBasicMaterial;
      mat.opacity = this.state.nearCounter ? 0.92 : 0.42 + Math.sin(elapsed * 3.0) * 0.16;
      const pulse = this.state.nearCounter ? 1.05 + Math.sin(elapsed * 5.5) * 0.05 : 1.0;
      this.counterRing.scale.setScalar(pulse);
    }

    for (const p of this.produceProps) {
      if (p.carried) {
        p.mesh.rotation.y += delta * 1.9;
        p.mesh.position.y = p.baseY + Math.sin(elapsed * 3.2) * 0.035 + 0.04;
      } else {
        p.mesh.position.y = THREE.MathUtils.damp(p.mesh.position.y, p.baseY, 10, delta);
      }
    }

    if (this.floatingCoin) {
      this.floatingCoin.rotation.z = elapsed * 1.8;
      this.floatingCoin.position.y = 2.65 + Math.sin(elapsed * 2.5) * 0.1;
    }

    if (this.tellerSterling) {
      this.tellerSterling.position.y = Math.sin(elapsed * 2.0) * 0.02;
      if (this.state.countingCoinsActive) {
        this.tellerReachProgress = THREE.MathUtils.damp(this.tellerReachProgress, 1, 8, delta);
        this.tellerSterling.position.z = THREE.MathUtils.lerp(-5.55, -5.05, this.tellerReachProgress);
        const rArm = this.tellerSterling.getObjectByName('rightArm');
        if (rArm) rArm.rotation.x = -0.8 + Math.sin(elapsed * 16) * 0.28;
      } else {
        this.tellerSterling.position.z = THREE.MathUtils.damp(this.tellerSterling.position.z, -5.55, 6, delta);
        const rArm = this.tellerSterling.getObjectByName('rightArm');
        if (rArm) rArm.rotation.x = THREE.MathUtils.damp(rArm.rotation.x, 0, 8, delta);
      }
    }
    if (this.brokerPenny) {
      this.brokerPenny.position.y = Math.cos(elapsed * 2.1) * 0.02;
      const rArm = this.brokerPenny.getObjectByName('rightArm');
      if (rArm) rArm.rotation.x = -0.35 + Math.sin(elapsed * 2.8) * 0.14;
      this.brokerPenny.rotation.y = Math.sin(elapsed * 0.9) * 0.12;
    }

    this.soundAmbienceTimer -= delta;
    if (this.soundAmbienceTimer <= 0) {
      this.soundAmbienceTimer = 5.5 + Math.random() * 4.0;
      sound.exchangeAmbience(0.75);
    }

    // Animate Gold Coins being counted onto tray then handed across counter to user
    if (this.state.countingCoinsActive) {
      this.coinAnimElapsed += delta;
      let anyActive = false;
      for (let i = 0; i < this.coinPool.length; i++) {
        const c = this.coinPool[i];
        if (!c.active) continue;
        anyActive = true;

        if (this.coinAnimElapsed < c.delay) {
          continue;
        }
        if (c.phase === 'wait') {
          c.phase = 'hop';
          c.timer = 0;
          c.mesh.visible = true;
          if (!c.tickPlayed) {
            c.tickPlayed = true;
            sound.coinCountTick(i);
          }
        }

        c.timer += delta;
        if (c.phase === 'hop') {
          const t = Math.min(1, c.timer / 0.22);
          c.mesh.position.set(
            THREE.MathUtils.lerp(-0.9, c.targetX, t),
            THREE.MathUtils.lerp(1.85, c.targetY, t) + Math.sin(t * Math.PI) * 0.22,
            THREE.MathUtils.lerp(-4.35, c.targetZ, t)
          );
          c.mesh.rotation.y = t * Math.PI * 2;
          if (t >= 1) {
            c.phase = 'stack';
          }
        } else if (c.phase === 'stack') {
          c.mesh.position.set(c.targetX, c.targetY, c.targetZ);
          if (this.coinAnimElapsed >= this.coinGiveStart) {
            c.phase = 'give';
            c.timer = 0;
          }
        } else if (c.phase === 'give') {
          const t = Math.min(1, c.timer / 0.52);
          c.mesh.position.set(
            THREE.MathUtils.lerp(c.targetX, 0, t),
            c.targetY + Math.sin(t * Math.PI) * 0.55,
            THREE.MathUtils.lerp(c.targetZ, -1.3, t)
          );
          c.mesh.rotation.z = t * Math.PI * 4;
          c.mesh.scale.setScalar(1 - t * 0.65);
          if (t >= 1) {
            c.active = false;
            c.mesh.visible = false;
          }
        }
      }

      if (!anyActive) {
        this.state.countingCoinsActive = false;
        this.onStateChange();
      }
    }

    if (this.bubbleTimer > 0) {
      this.bubbleTimer = Math.max(0, this.bubbleTimer - delta);
      this.speechBubble.setOpacity(this.bubbleTimer < 0.8 ? this.bubbleTimer / 0.8 : 1);
    }
  }

  public dispose() {
    this.speechBubble.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material.dispose();
      }
    });
  }
}
