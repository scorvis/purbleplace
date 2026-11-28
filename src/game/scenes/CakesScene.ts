import * as THREE from 'three';
import {
  buildBakeryDustbin,
  buildBistroChair,
  buildBreadDisplayRack,
  buildCakeMesh,
  buildCakeOptionProp,
  buildCashRegister,
  buildEspressoMachine,
  buildGiftWrappedCake,
  buildGiftWrapStation,
  buildGlassCakeCloche,
  buildGrandBakeryDisplayCase,
  buildMountedCopperPansPlaque,
  buildPastryDisplayContents,
  buildPottedBakeryPlant,
  buildPurbleCharacter,
  buildRollingPinProp,
  buildWallClock,
  buildWallGarlandBunting,
  buildWallShelfWithJars,
  type CakeOptionCategory,
  createHingedDoor,
  createSpeechBubbleController,
  seatPurbleCharacter,
} from '../models';
import { sound } from '../sound';
import {
  createBakerySignTexture,
  createBakeryWallPosterTexture,
  createBeverageBoardTexture,
  createChalkboardTexture,
  createCheckerTexture,
  createConveyorBeltTexture,
  createMarbleTexture,
  createMenuBoardTexture,
  createRadialShadowTexture,
  createStripedTexture,
  createWoodGrainTexture,
} from '../textures';
import type {
  CakeBatter,
  CakeCardType,
  CakeChatMessage,
  CakeIcing,
  CakePattern,
  CakeShape,
  CakesHudState,
  CakeSpec,
  CakeSyncAction,
  CakeTopper,
  CakeTopping,
  Difficulty,
  SharedCakeSnapshot,
} from '../types';

const SHAPES: CakeShape[] = ['round', 'square', 'heart', 'star', 'hexagon'];
const BATTERS: CakeBatter[] = ['vanilla', 'chocolate', 'strawberry', 'redvelvet', 'matcha'];
const ICINGS: CakeIcing[] = [
  'pink',
  'mint',
  'chocolate',
  'lemon',
  'blueberry',
  'lavender',
  'caramel',
  'creamwhite',
];
const PATTERNS: CakePattern[] = ['solid', 'stripes', 'polkadots', 'drip', 'checker'];
const TOPPINGS: CakeTopping[] = ['none', 'sprinkles', 'chips', 'swirl', 'berries', 'macarons', 'oreos'];
const TOPPERS: CakeTopper[] = ['none', 'cherry', 'candle', 'star', 'crown', 'flower', 'bow'];
const CARDS: CakeCardType[] = ['none', 'birthday', 'congrats', 'love', 'custom'];

// 7 Conveyor Stations across the expanded cake workbench
const STATION_X = [-6.2, -4.0, -1.8, 0.4, 2.6, 4.8, 6.8];
const BELT_Z = -2.1;

interface OptionPropEntry {
  group: THREE.Group;
  collider: THREE.Mesh;
  highlightRing: THREE.Mesh;
  baseY: number;
  hovered: boolean;
  label: string;
  category: CakeOptionCategory;
  value: string;
  stationIdx: number;
}

interface FlyingPickup {
  mesh: THREE.Group;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  progress: number;
  onArrive: () => void;
}

interface BakeryNpcMover {
  name: string;
  accentHex: string;
  group: THREE.Group;
  shadowMesh: THREE.Mesh;
  waypoints: [number, number][];
  wpIdx: number;
  pauseTimer: number;
  walkPhase: number;
  speed: number;
  seated?: boolean;
  baseSeatY?: number;
}

interface SolidBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function lerpNpcAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}

export class CakesScene {
  public readonly root = new THREE.Group();
  private difficulty: Difficulty = 'beginner';
  private beltTex: THREE.CanvasTexture;
  private rollers: THREE.Mesh[] = [];
  private clickableButtons: THREE.Object3D[] = [];
  private optionProps: OptionPropEntry[] = [];
  private flyingPickups: FlyingPickup[] = [];
  private solidBoxes: SolidBox[] = [];

  // Target showcase
  private orderPedestal = new THREE.Group();
  private orderCakeMesh: THREE.Group | null = null;

  // Player conveyor plate
  private plateAnchor = new THREE.Group();
  private playerCakeMesh: THREE.Group | null = null;
  private plateX = STATION_X[0];
  private targetPlateX = STATION_X[0];
  private plateBounce = 0;

  // Conveyor physical buttons
  private nextBtnMesh!: THREE.Mesh;
  private stopBtnMesh!: THREE.Mesh;
  private deliverBellMesh!: THREE.Mesh;

  // People in room (chefs, baristas, seated café diners, and patrons)
  private npcs: BakeryNpcMover[] = [];
  private chefExcite = 0;

  // In-world speech bubble synced with bottom-right chat
  private speechBubble = createSpeechBubbleController(3.4, 1.32);
  private activeSpeakerNpc: BakeryNpcMover | null = null;
  private speechBubbleTimer = 0;

  // Interactive Exit Door behind user (z = +18.6)
  private exitDoorPivot: THREE.Object3D | null = null;
  private exitDoorOpen = 0;
  private targetExitDoorOpen = 0;
  private exitingToVillage = false;
  private exitDoorTimer = 0;

  // Ambient Room Chat & Ambience
  private chatTimer = 0;
  private nextChatInterval = 7.0;
  private chatMsgId = 1;
  private chatCursor = 0;
  private ambienceTimer = 4.5;
  private chatterTimer = 1.6;
  private readyForSpeechAudio = false;

  // Delivery & Dustbin animations
  private dustbinGroup!: THREE.Group;
  private dustbinLid: THREE.Object3D | null = null;
  private dustbinLidOpen = 0;
  private targetDustbinLidOpen = 0;

  private giftBoxMesh: THREE.Group | null = null;
  private deliveryAnimTimer = 0;
  private deliveryMode: 'none' | 'gift' | 'trash' = 'none';
  private trashArcCake: THREE.Group | null = null;

  private emberMesh!: THREE.Mesh;
  private shadowDiscTex: THREE.CanvasTexture;
  private disposables: { dispose: () => void }[] = [];

  public state: CakesHudState;
  private onStateChange: () => void;
  private onPointsEarned: (pts: number) => void;
  private onCoinsEarned?: (coins: number) => void;
  private onHandPickup?: (category: CakeOptionCategory, value: string) => void;
  private onExitToVillage?: () => void;
  private onCoopCakeAction?: (action: CakeSyncAction, payload: Record<string, unknown>) => void;
  private applyingRemoteSync = false;
  private remoteTriggeredDelivery = false;

  constructor(
    maxAnisotropy: number,
    onStateChange: () => void,
    onPointsEarned: (pts: number) => void,
    onHandPickup?: (category: CakeOptionCategory, value: string) => void,
    onExitToVillage?: () => void,
    onCoinsEarned?: (coins: number) => void,
    onCoopCakeAction?: (action: CakeSyncAction, payload: Record<string, unknown>) => void
  ) {
    this.onStateChange = onStateChange;
    this.onPointsEarned = onPointsEarned;
    this.onHandPickup = onHandPickup;
    this.onExitToVillage = onExitToVillage;
    this.onCoinsEarned = onCoinsEarned;
    this.onCoopCakeAction = onCoopCakeAction;

    const woodTex = createWoodGrainTexture(maxAnisotropy, '#9a6544');
    const darkWoodTex = createWoodGrainTexture(maxAnisotropy, '#6a4026');
    const tileTex = createCheckerTexture(maxAnisotropy, '#fff6ee', '#f3dfd0', 16);
    const wallpaperTex = createStripedTexture(maxAnisotropy, '#fce7f3', '#fff7ed', 18, 6);
    const marbleTex = createMarbleTexture(maxAnisotropy);
    const chalkboardTex = createChalkboardTexture(maxAnisotropy);
    const menuBoardTex = createMenuBoardTexture(maxAnisotropy);
    const beverageBoardTex = createBeverageBoardTexture(maxAnisotropy);
    const signTex = createBakerySignTexture(maxAnisotropy);
    const posterLeftTex = createBakeryWallPosterTexture(
      'FRESH SOURDOUGH',
      'Baked Every Morning',
      '#fef3c7',
      '#d97706',
      maxAnisotropy
    );
    const posterRightTex = createBakeryWallPosterTexture(
      'GIFT WRAPPING',
      'Ribbons & Custom Cards',
      '#fdf2f8',
      '#db2777',
      maxAnisotropy
    );
    const thankYouTex = createBakeryWallPosterTexture(
      'THANK YOU!',
      'Visit Us Again Soon',
      '#ecfdf5',
      '#059669',
      maxAnisotropy
    );
    this.shadowDiscTex = createRadialShadowTexture();
    this.beltTex = createConveyorBeltTexture(maxAnisotropy);
    this.disposables.push(
      woodTex,
      darkWoodTex,
      tileTex,
      wallpaperTex,
      marbleTex,
      chalkboardTex,
      menuBoardTex,
      beverageBoardTex,
      signTex,
      posterLeftTex,
      posterRightTex,
      thankYouTex,
      this.shadowDiscTex,
      this.beltTex
    );

    const addContactShadow = (x: number, z: number, radius: number): THREE.Mesh => {
      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(radius * 2, radius * 2),
        new THREE.MeshBasicMaterial({
          map: this.shadowDiscTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
        })
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(x, 0.015, z);
      this.root.add(sh);
      return sh;
    };

    // -------------------------------------------------------------------------
    // Spacious 3-Zone Grand Bakery (38 × 30 units: Front Café -> Beverage Bar -> Cake Kitchen)
    // -------------------------------------------------------------------------
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(38, 30),
      new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.72, metalness: 0.02 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 4.0);
    floor.receiveShadow = true;
    this.root.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ map: wallpaperTex, roughness: 0.85 });
    const wainscotMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.65 });
    const beamMat = new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.65 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6b447, roughness: 0.25, metalness: 0.82 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfde68a,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    const wallSpecs: [number, number, number, number, number, number][] = [
      [0, 5.2, -10.8, 38, 10.4, 0],
      [0, 5.2, 18.8, 38, 10.4, Math.PI],
      [-18.8, 5.2, 4.0, 30, 10.4, Math.PI / 2],
      [18.8, 5.2, 4.0, 30, 10.4, -Math.PI / 2],
    ];
    wallSpecs.forEach(([wx, wy, wz, ww, wh, ry]) => {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, wy, wz);
      wGroup.rotation.y = ry;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.36), wallMat);
      upper.receiveShadow = true;
      wGroup.add(upper);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.3, 0.44), wainscotMat);
      trim.position.y = -wh / 2 + 1.15;
      trim.receiveShadow = true;
      wGroup.add(trim);
      this.root.add(wGroup);
    });

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(38, 30),
      new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.9 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 10.4, 4.0);
    this.root.add(ceiling);

    for (let bx = -14; bx <= 14; bx += 7) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.5, 29.6), beamMat);
      beam.position.set(bx, 10.15, 4.0);
      this.root.add(beam);
    }

    // Hanging Pendant Lamps across all 3 zones
    for (const lz of [-2.0, 6.6, 13.4]) {
      for (const lx of [-8.0, 0, 8.0]) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.6, 8), beamMat);
        cord.position.set(lx, 8.85, lz);
        this.root.add(cord);
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.44, 16, 1, true), brassMat);
        shade.position.set(lx, 7.55, lz);
        this.root.add(shade);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), bulbMat);
        bulb.position.set(lx, 7.4, lz);
        this.root.add(bulb);
      }
    }

    // Festive Bunting Flags above Kitchen Entrance & Back Wall
    const flagColors = [0xf43f5e, 0xfacc15, 0x34d399, 0x60a5fa, 0xa855f7];
    for (const fz of [-4.2, 3.8]) {
      for (let i = 0; i < 18; i++) {
        const fx = -11.5 + i * 1.35;
        const fy = 7.7 - Math.sin((i / 17) * Math.PI) * 0.68;
        const flag = new THREE.Mesh(
          new THREE.ConeGeometry(0.28, 0.5, 3),
          new THREE.MeshStandardMaterial({ color: flagColors[i % flagColors.length], roughness: 0.5 })
        );
        flag.rotation.x = Math.PI;
        flag.position.set(fx, fy, fz);
        this.root.add(flag);
      }
    }

    // =========================================================================
    // ZONE 1: FRONT MAIN BAKERY, SEATING TABLES & GRAND PASTRY DISPLAY (z = 10..18.6)
    // =========================================================================
    const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(2.9, 4.3, 0.36), beamMat);
    exitFrame.position.set(0, 2.15, 18.58);
    this.root.add(exitFrame);

    const exitDoorObj = createHingedDoor(2.25, 3.9, 0x7c4a2d, 0xe6b447, [0, 0.02, 18.48], true);
    exitDoorObj.rotation.y = Math.PI;
    this.exitDoorPivot = exitDoorObj.getObjectByName('doorPivot') ?? null;
    this.root.add(exitDoorObj);

    const exitDoorCollider = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 4.1, 1.0),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    exitDoorCollider.position.set(0, 2.05, 18.35);
    exitDoorCollider.layers.set(1);
    exitDoorCollider.userData.cakeAction = 'exitDoor';
    exitDoorCollider.userData.hoverLabel = 'Click Glass Door to Exit to Village';
    this.root.add(exitDoorCollider);
    this.clickableButtons.push(exitDoorCollider);

    const openSign = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.46, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0xec4899,
        emissive: 0xbe185d,
        emissiveIntensity: 0.45,
        roughness: 0.35,
      })
    );
    openSign.position.set(0, 4.55, 18.38);
    this.root.add(openSign);

    const doorMat = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.04, 1.5),
      new THREE.MeshStandardMaterial({ color: 0xbe185d, roughness: 0.9 })
    );
    doorMat.position.set(0, 0.02, 17.45);
    doorMat.receiveShadow = true;
    this.root.add(doorMat);

    // Front Bakery Storefront Glass Windows with Window-Sill Cloches
    for (const wx of [-6.4, 6.4]) {
      const fWinFrame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.1, 0.28), beamMat);
      fWinFrame.position.set(wx, 3.2, 18.56);
      this.root.add(fWinFrame);

      const skyVista = new THREE.Mesh(
        new THREE.PlaneGeometry(4.8, 2.75),
        new THREE.MeshBasicMaterial({ color: 0xbae6fd })
      );
      skyVista.rotation.y = Math.PI;
      skyVista.position.set(wx, 3.2, 18.53);
      this.root.add(skyVista);

      const fGlass = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 2.75, 0.12),
        new THREE.MeshPhysicalMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.36,
          roughness: 0.06,
          clearcoat: 1.0,
        })
      );
      fGlass.position.set(wx, 3.2, 18.46);
      this.root.add(fGlass);

      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.75, 0.16), beamMat);
      vBar.position.set(wx, 3.2, 18.42);
      this.root.add(vBar);

      const sill = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.18, 0.9), wainscotMat);
      sill.position.set(wx, 1.6, 18.2);
      sill.receiveShadow = true;
      this.root.add(sill);

      const cloche = buildGlassCakeCloche(wx < 0 ? 'pink' : 'mint');
      cloche.position.set(wx + (wx < 0 ? -1.1 : 1.1), 1.69, 18.15);
      this.root.add(cloche);
    }

    // Door-Side Wall Bakery Artifacts & Decorations (z = 17.9 .. 18.6)
    const breadRack = buildBreadDisplayRack();
    breadRack.position.set(-13.0, 0, 17.95);
    breadRack.rotation.y = Math.PI;
    this.root.add(breadRack);
    addContactShadow(-13.0, 17.95, 1.5);

    const giftStation = buildGiftWrapStation();
    giftStation.position.set(13.0, 0, 17.95);
    giftStation.rotation.y = Math.PI;
    this.root.add(giftStation);
    addContactShadow(13.0, 17.95, 1.45);

    // Wall Sconces flanking the Exit Door
    for (const sx of [-2.05, 2.05]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.45, 0.24), brassMat);
      bracket.position.set(sx, 3.3, 18.5);
      this.root.add(bracket);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), bulbMat);
      globe.position.set(sx, 3.62, 18.36);
      this.root.add(globe);
    }

    // Copper Pan Plaques + Framed Bakery Posters + Overhead Thank-You Sign & Floral Garland
    for (const px of [-3.1, 3.1]) {
      const plaque = buildMountedCopperPansPlaque();
      plaque.position.set(px, 5.75, 18.54);
      plaque.rotation.y = Math.PI;
      this.root.add(plaque);
    }

    const posterL = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.95, 0.1),
      new THREE.MeshStandardMaterial({ map: posterLeftTex, roughness: 0.48 })
    );
    posterL.position.set(-11.8, 5.2, 18.54);
    posterL.rotation.y = Math.PI;
    this.root.add(posterL);

    const posterR = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.95, 0.1),
      new THREE.MeshStandardMaterial({ map: posterRightTex, roughness: 0.48 })
    );
    posterR.position.set(11.8, 5.2, 18.54);
    posterR.rotation.y = Math.PI;
    this.root.add(posterR);

    const thankSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 1.05, 0.1),
      new THREE.MeshStandardMaterial({ map: thankYouTex, roughness: 0.45 })
    );
    thankSign.position.set(0, 5.65, 18.54);
    thankSign.rotation.y = Math.PI;
    this.root.add(thankSign);

    const doorGarland = buildWallGarlandBunting(16.0);
    doorGarland.position.set(0, 6.75, 18.42);
    this.root.add(doorGarland);

    // Grand Glass Bakery Display Case (Cakes, Cheesecakes, Croissants & Glazed Donuts!)
    const grandDisplay = buildGrandBakeryDisplayCase(woodTex);
    grandDisplay.position.set(8.6, 0, 14.0);
    grandDisplay.rotation.y = -0.35;
    this.root.add(grandDisplay);
    addContactShadow(8.6, 14.0, 3.4);

    // Pastry Checkout Register & Side Pastry Case near Grand Display
    const pastryCounter = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.35, 1.45),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.56 })
    );
    pastryCounter.position.set(14.2, 0.675, 14.0);
    pastryCounter.castShadow = true;
    pastryCounter.receiveShadow = true;
    this.root.add(pastryCounter);
    const pastryTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.35, 0.1, 1.6),
      new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.3 })
    );
    pastryTop.position.set(14.2, 1.38, 14.0);
    this.root.add(pastryTop);
    const frontRegister = buildCashRegister();
    frontRegister.position.set(13.8, 1.43, 14.0);
    frontRegister.rotation.y = -0.45;
    this.root.add(frontRegister);

    // Café Dining Tables with Seated Purble Diners Eating Cakes & Croissants!
    const diningSetConfigs: {
      tx: number;
      tz: number;
      cakeIcing: CakeIcing;
      chairCol: number;
      diners: {
        name: string;
        accent: string;
        side: -1 | 1;
        skin: number;
        spec: { hat: number; eyes: number; nose: number; mouth: number; outfit: number };
      }[];
    }[] = [
      {
        tx: -12.6,
        tz: 14.5,
        cakeIcing: 'pink',
        chairCol: 0xf472b6,
        diners: [
          {
            name: 'Olive',
            accent: '#db2777',
            side: -1,
            skin: 0xf472b6,
            spec: { hat: 0, eyes: 2, nose: 0, mouth: 0, outfit: 1 },
          },
          {
            name: 'Theo',
            accent: '#2563eb',
            side: 1,
            skin: 0x3b82f6,
            spec: { hat: 1, eyes: 0, nose: 2, mouth: 1, outfit: 2 },
          },
        ],
      },
      {
        tx: -6.8,
        tz: 14.5,
        cakeIcing: 'lemon',
        chairCol: 0xfacc15,
        diners: [
          {
            name: 'Penny',
            accent: '#d97706',
            side: -1,
            skin: 0xf59e0b,
            spec: { hat: 3, eyes: 3, nose: 1, mouth: 0, outfit: 3 },
          },
        ],
      },
      {
        tx: -12.6,
        tz: 9.8,
        cakeIcing: 'mint',
        chairCol: 0x34d399,
        diners: [
          {
            name: 'Gideon',
            accent: '#059669',
            side: 1,
            skin: 0x10b981,
            spec: { hat: 2, eyes: 4, nose: 3, mouth: 3, outfit: 0 },
          },
        ],
      },
      {
        tx: -6.8,
        tz: 9.8,
        cakeIcing: 'blueberry',
        chairCol: 0xa855f7,
        diners: [
          {
            name: 'Mimi',
            accent: '#7c3aed',
            side: -1,
            skin: 0xa855f7,
            spec: { hat: 0, eyes: 1, nose: 4, mouth: 0, outfit: 1 },
          },
          {
            name: 'Bram',
            accent: '#e11d48',
            side: 1,
            skin: 0xe11d48,
            spec: { hat: 1, eyes: 2, nose: 1, mouth: 1, outfit: 2 },
          },
        ],
      },
    ];

    diningSetConfigs.forEach((cfg) => {
      const cafeTable = new THREE.Group();
      cafeTable.position.set(cfg.tx, 0, cfg.tz);

      const tableTop = new THREE.Mesh(
        new THREE.CylinderGeometry(1.18, 1.18, 0.12, 22),
        new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.36 })
      );
      tableTop.position.y = 1.22;
      tableTop.castShadow = true;
      tableTop.receiveShadow = true;
      cafeTable.add(tableTop);

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 1.22, 12), beamMat);
      leg.position.y = 0.61;
      leg.castShadow = true;
      cafeTable.add(leg);

      // Centerpiece mini cake + diner plates & cups
      const miniCafeCake = buildCakeMesh(
        {
          shape: 'round',
          batter: 'strawberry',
          tiers: 1,
          icing: cfg.cakeIcing,
          pattern: 'drip',
          topping: 'berries',
          topper: 'cherry',
          cakeCard: 'none',
          cakeText: '',
        },
        true
      );
      miniCafeCake.position.y = 1.28;
      miniCafeCake.scale.setScalar(0.44);
      cafeTable.add(miniCafeCake);

      for (const side of [-1, 1] as const) {
        const plate = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.19, 0.04, 16),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22 })
        );
        plate.position.set(side * 0.68, 1.3, 0.18);
        cafeTable.add(plate);

        const slice = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.12, 0.16),
          new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.6 })
        );
        slice.position.set(side * 0.68, 1.36, 0.18);
        cafeTable.add(slice);

        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.075, 0.15, 14),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24 })
        );
        cup.position.set(side * 0.56, 1.35, -0.32);
        cafeTable.add(cup);

        const chair = buildBistroChair(cfg.chairCol);
        chair.position.set(cfg.tx + side * 1.42, 0, cfg.tz);
        chair.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        this.root.add(chair);
        addContactShadow(cfg.tx + side * 1.42, cfg.tz, 0.56);
      }

      this.root.add(cafeTable);
      addContactShadow(cfg.tx, cfg.tz, 1.35);

      // Seat Purble characters right in those chairs!
      cfg.diners.forEach((d, idx) => {
        const dinerGroup = buildPurbleCharacter(
          d.spec,
          ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
          0.78,
          d.skin,
          true,
          false
        );
        seatPurbleCharacter(dinerGroup);
        const dx = cfg.tx + d.side * 1.36;
        const dz = cfg.tz;
        const baseY = 0.54;
        dinerGroup.position.set(dx, baseY, dz);
        dinerGroup.rotation.y = d.side < 0 ? Math.PI / 2 : -Math.PI / 2;
        this.root.add(dinerGroup);
        const sh = addContactShadow(dx, dz, 0.5);
        this.npcs.push({
          name: d.name,
          accentHex: d.accent,
          group: dinerGroup,
          shadowMesh: sh,
          waypoints: [[dx, dz]],
          wpIdx: 0,
          pauseTimer: 99,
          walkPhase: idx * 1.1,
          speed: 0,
          seated: true,
          baseSeatY: baseY,
        });
      });
    });

    // =========================================================================
    // ZONE 2: BEVERAGE / COFFEE, LATTE & MOCHA BAR (z = 4.2 .. 9.0)
    // =========================================================================
    const bevCounter = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 1.38, 1.55),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.55 })
    );
    bevCounter.position.set(9.8, 0.69, 6.4);
    bevCounter.castShadow = true;
    bevCounter.receiveShadow = true;
    this.root.add(bevCounter);

    const bevTop = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 0.1, 1.72),
      new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.28 })
    );
    bevTop.position.set(9.8, 1.4, 6.4);
    bevTop.castShadow = true;
    this.root.add(bevTop);
    addContactShadow(9.8, 6.4, 3.8);

    // Two Espresso / Latte Machines + Latte Cups + Pastry Cloche + Pastry Tray
    for (const ex of [7.6, 10.6]) {
      const em = buildEspressoMachine();
      em.position.set(ex, 1.45, 6.32);
      this.root.add(em);
    }

    const latteCloche = buildGlassCakeCloche('caramel');
    latteCloche.position.set(12.6, 1.45, 6.4);
    this.root.add(latteCloche);

    const smallPastryCase = buildPastryDisplayContents();
    smallPastryCase.position.set(15.6, 0, 6.4);
    smallPastryCase.rotation.y = -Math.PI / 2;
    this.root.add(smallPastryCase);

    // Latte & Mocha cups lined up on the beverage counter
    const cupColors = [0xffffff, 0xfbcfe8, 0xfef3c7, 0xdbeafe, 0xa7f3d0];
    for (let i = 0; i < 5; i++) {
      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.085, 0.18, 12),
        new THREE.MeshStandardMaterial({ color: cupColors[i], roughness: 0.25 })
      );
      mug.position.set(8.6 + i * 0.42, 1.54, 6.85);
      this.root.add(mug);
      const crema = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.095, 0.02, 12),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xd99b66 : 0x5c3420, roughness: 0.5 })
      );
      crema.position.set(8.6 + i * 0.42, 1.63, 6.85);
      this.root.add(crema);
    }

    // Large Beverage Menu Board on Right Wall beside the Coffee Bar
    const bevBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 2.6),
      new THREE.MeshStandardMaterial({ map: beverageBoardTex, roughness: 0.8 })
    );
    bevBoard.rotation.y = -Math.PI / 2;
    bevBoard.position.set(18.55, 5.2, 6.4);
    this.root.add(bevBoard);

    const coffeeSideMenu = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.7),
      new THREE.MeshStandardMaterial({ map: menuBoardTex, roughness: 0.82 })
    );
    coffeeSideMenu.rotation.y = -Math.PI / 2;
    coffeeSideMenu.position.set(18.55, 5.0, 12.6);
    this.root.add(coffeeSideMenu);

    // Barista Staff attending behind the Beverage Counter (z = 4.75)
    const barista1 = buildPurbleCharacter(
      { hat: 0, eyes: 2, nose: 0, mouth: 0, outfit: 1 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.88,
      0x7c3aed,
      true,
      true
    );
    barista1.position.set(8.2, 0, 4.75);
    barista1.rotation.y = 0;
    this.root.add(barista1);
    const b1Sh = addContactShadow(8.2, 4.75, 0.65);

    const barista2 = buildPurbleCharacter(
      { hat: 1, eyes: 1, nose: 2, mouth: 0, outfit: 0 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.86,
      0xf472b6,
      true,
      true
    );
    barista2.position.set(11.4, 0, 4.75);
    barista2.rotation.y = 0;
    this.root.add(barista2);
    const b2Sh = addContactShadow(11.4, 4.75, 0.65);

    const pastryAttendant = buildPurbleCharacter(
      { hat: 0, eyes: 3, nose: 0, mouth: 0, outfit: 1 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.86,
      0xf59e0b,
      true,
      true
    );
    pastryAttendant.position.set(13.6, 0, 16.3);
    pastryAttendant.rotation.y = Math.PI;
    this.root.add(pastryAttendant);
    const lottieSh = addContactShadow(13.6, 16.3, 0.65);

    // Customers ordering Coffee, Latte & Mocha in front of the Beverage Counter!
    const bevCust1 = buildPurbleCharacter(
      { hat: 4, eyes: 0, nose: 1, mouth: 0, outfit: 2 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.84,
      0x2563eb,
      true,
      false
    );
    bevCust1.position.set(8.2, 0, 7.9);
    bevCust1.rotation.y = Math.PI;
    this.root.add(bevCust1);
    const bc1Sh = addContactShadow(8.2, 7.9, 0.65);

    const bevCust2 = buildPurbleCharacter(
      { hat: 1, eyes: 3, nose: 4, mouth: 1, outfit: 1 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.82,
      0x10b981,
      true,
      false
    );
    bevCust2.position.set(11.2, 0, 8.1);
    bevCust2.rotation.y = Math.PI;
    this.root.add(bevCust2);
    const bc2Sh = addContactShadow(11.2, 8.1, 0.65);

    // Framed Bakery Art & Potted Plants across the expanded room
    const artColors = [0xf472b6, 0x38bdf8, 0xfbbf24, 0xa855f7];
    [-6.0, 1.5, 9.0, 14.5].forEach((az, i) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 2.0), beamMat);
      frame.position.set(-18.55, 5.0, az);
      this.root.add(frame);
      const canvasArt = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 1.32, 1.64),
        new THREE.MeshStandardMaterial({ color: artColors[i % artColors.length], roughness: 0.65 })
      );
      canvasArt.position.set(-18.53, 5.0, az);
      this.root.add(canvasArt);
    });

    for (const [px, pz, sc] of [
      [-16.8, 16.8, 1.25],
      [16.8, 16.8, 1.2],
      [-16.8, 3.8, 1.1],
      [16.8, 3.8, 1.1],
      [12.8, -9.2, 1.1],
    ] as const) {
      const plant = buildPottedBakeryPlant(sc);
      plant.position.set(px, 0, pz);
      this.root.add(plant);
      addContactShadow(px, pz, 0.65 * sc);
    }

    // =========================================================================
    // ZONE 3: CAKE BAKING SECTION (z = -10.5 .. +3.2)
    // =========================================================================
    const shopSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.0, 1.7),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
    );
    shopSign.position.set(0.4, 8.1, -10.52);
    this.root.add(shopSign);

    const chalkboard = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 3.1),
      new THREE.MeshStandardMaterial({ map: chalkboardTex, roughness: 0.85 })
    );
    chalkboard.position.set(0.4, 5.3, -10.55);
    this.root.add(chalkboard);

    const wallClock = buildWallClock();
    wallClock.position.set(-10.5, 6.4, -10.52);
    this.root.add(wallClock);

    for (const sx of [-4.2, 5.2]) {
      const shelf = buildWallShelfWithJars();
      shelf.position.set(sx, 3.4, -10.22);
      this.root.add(shelf);
    }

    for (const wx of [-7.4, 8.2]) {
      const winFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, 0.22), beamMat);
      winFrame.position.set(wx, 5.3, -10.54);
      this.root.add(winFrame);
      const winPane = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 2.2),
        new THREE.MeshBasicMaterial({ color: 0xbae6fd })
      );
      winPane.position.set(wx, 5.3, -10.42);
      this.root.add(winPane);
    }

    // Brick Baking Oven (Left-Back)
    const ovenGroup = new THREE.Group();
    ovenGroup.position.set(-14.6, 0, -7.8);
    ovenGroup.rotation.y = 0.48;
    const brickMat = new THREE.MeshStandardMaterial({ color: 0xb4533c, roughness: 0.85 });
    const ovenBody = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.4, 1.9), brickMat);
    ovenBody.position.y = 1.7;
    ovenBody.castShadow = true;
    ovenGroup.add(ovenBody);
    const hearthArch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 0.2, 16, 1, false, 0, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    hearthArch.rotation.z = Math.PI / 2;
    hearthArch.rotation.y = Math.PI / 2;
    hearthArch.position.set(0, 1.3, 0.98);
    ovenGroup.add(hearthArch);
    this.emberMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 12, 12),
      new THREE.MeshStandardMaterial({
        color: 0xff6b2b,
        emissive: 0xff5400,
        emissiveIntensity: 1.4,
        roughness: 0.3,
      })
    );
    this.emberMesh.scale.set(1.2, 0.55, 0.6);
    this.emberMesh.position.set(0, 1.2, 0.9);
    ovenGroup.add(this.emberMesh);
    const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 6.2, 14), brickMat);
    flue.position.set(0, 6.4, -0.2);
    ovenGroup.add(flue);
    this.root.add(ovenGroup);

    // Flour sacks stacked on back-right floor
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xf5ebd6, roughness: 0.92 });
    for (const [sx, sy, sz] of [
      [14.2, 0.45, -7.8],
      [15.2, 0.45, -7.6],
      [14.7, 1.18, -7.7],
    ]) {
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 12), sackMat);
      sack.scale.set(1.1, 0.85, 0.95);
      sack.position.set(sx, sy, sz);
      sack.castShadow = true;
      this.root.add(sack);
    }

    // Kitchen Checkout Counter & Gift Boxes
    const checkoutCounter = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 1.35, 1.45),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.58 })
    );
    checkoutCounter.position.set(13.6, 0.675, -4.6);
    checkoutCounter.castShadow = true;
    checkoutCounter.receiveShadow = true;
    this.root.add(checkoutCounter);
    const checkoutTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.95, 0.1, 1.6),
      new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.32 })
    );
    checkoutTop.position.set(13.6, 1.38, -4.6);
    this.root.add(checkoutTop);
    addContactShadow(13.6, -4.6, 1.8);
    const kitchenReg = buildCashRegister();
    kitchenReg.position.set(13.0, 1.43, -4.6);
    kitchenReg.rotation.y = -0.3;
    this.root.add(kitchenReg);
    const stackBox = buildGiftWrappedCake(0xf43f5e);
    stackBox.scale.setScalar(0.38);
    stackBox.position.set(14.3, 1.43, -4.55);
    this.root.add(stackBox);

    // Chefs + Kitchen Staff Moving Between Kitchen, Beverage Bar & Café
    const chefPip = buildPurbleCharacter(
      { hat: 2, eyes: 2, nose: 0, mouth: 0, outfit: 0 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.95,
      0x7c3aed,
      true,
      true
    );
    chefPip.position.set(-10.5, 0, -5.8);
    this.root.add(chefPip);
    const pipSh = addContactShadow(-10.5, -5.8, 0.72);

    const chefCoco = buildPurbleCharacter(
      { hat: 0, eyes: 1, nose: 1, mouth: 0, outfit: 1 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.9,
      0xf472b6,
      true,
      true
    );
    chefCoco.position.set(9.8, 0, -5.2);
    this.root.add(chefCoco);
    const cocoSh = addContactShadow(9.8, -5.2, 0.7);

    const walkerMochi = buildPurbleCharacter(
      { hat: 0, eyes: 3, nose: 4, mouth: 0, outfit: 1 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.85,
      0xf43f5e,
      true,
      false
    );
    walkerMochi.position.set(-2.5, 0, 12.2);
    this.root.add(walkerMochi);
    const mochiSh = addContactShadow(-2.5, 12.2, 0.65);

    const walkerBarnaby = buildPurbleCharacter(
      { hat: 2, eyes: 0, nose: 1, mouth: 1, outfit: 2 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.85,
      0x10b981,
      true,
      false
    );
    walkerBarnaby.position.set(3.2, 0, 9.5);
    this.root.add(walkerBarnaby);
    const barnabySh = addContactShadow(3.2, 9.5, 0.65);

    this.npcs.push(
      {
        name: 'Chef Pip',
        accentHex: '#6d28d9',
        group: chefPip,
        shadowMesh: pipSh,
        waypoints: [[-10.8, -5.8], [-5.2, -5.2], [2.8, -5.4], [-8.2, -5.2]],
        wpIdx: 0,
        pauseTimer: 2.0,
        walkPhase: 0,
        speed: 1.65,
      },
      {
        name: 'Chef Coco',
        accentHex: '#db2777',
        group: chefCoco,
        shadowMesh: cocoSh,
        waypoints: [[9.6, -5.4], [10.8, -4.4], [13.2, -1.8], [13.2, 2.8], [13.2, -1.8], [4.6, -5.5]],
        wpIdx: 0,
        pauseTimer: 1.8,
        walkPhase: 1.2,
        speed: 1.7,
      },
      {
        name: 'Barista Milo',
        accentHex: '#7c3aed',
        group: barista1,
        shadowMesh: b1Sh,
        waypoints: [[7.1, 4.75], [9.2, 4.75], [10.4, 4.75], [8.2, 4.75]],
        wpIdx: 0,
        pauseTimer: 2.8,
        walkPhase: 0.4,
        speed: 1.15,
      },
      {
        name: 'Barista Brie',
        accentHex: '#ec4899',
        group: barista2,
        shadowMesh: b2Sh,
        waypoints: [[12.6, 4.75], [10.8, 4.75], [11.6, 4.75]],
        wpIdx: 0,
        pauseTimer: 2.5,
        walkPhase: 1.7,
        speed: 1.1,
      },
      {
        name: 'Lottie',
        accentHex: '#d97706',
        group: pastryAttendant,
        shadowMesh: lottieSh,
        waypoints: [[12.6, 16.3], [14.8, 16.3]],
        wpIdx: 0,
        pauseTimer: 2.6,
        walkPhase: 0.5,
        speed: 1.0,
      },
      {
        name: 'Toby',
        accentHex: '#2563eb',
        group: bevCust1,
        shadowMesh: bc1Sh,
        waypoints: [[8.2, 8.2], [10.2, 8.2], [5.8, 10.6], [8.2, 8.2]],
        wpIdx: 0,
        pauseTimer: 3.2,
        walkPhase: 0.9,
        speed: 1.35,
      },
      {
        name: 'Maya',
        accentHex: '#059669',
        group: bevCust2,
        shadowMesh: bc2Sh,
        waypoints: [[11.4, 8.3], [4.2, 11.2], [8.4, 9.6], [11.4, 8.3]],
        wpIdx: 0,
        pauseTimer: 2.9,
        walkPhase: 2.0,
        speed: 1.3,
      },
      {
        name: 'Mochi',
        accentHex: '#e11d48',
        group: walkerMochi,
        shadowMesh: mochiSh,
        waypoints: [[-2.5, 12.2], [3.6, 13.0], [1.4, 8.6], [-3.4, 15.6]],
        wpIdx: 0,
        pauseTimer: 2.2,
        walkPhase: 0.7,
        speed: 1.5,
      },
      {
        name: 'Barnaby',
        accentHex: '#059669',
        group: walkerBarnaby,
        shadowMesh: barnabySh,
        waypoints: [[3.2, 9.5], [-2.8, 7.2], [3.6, 11.4], [1.6, 4.6]],
        wpIdx: 0,
        pauseTimer: 2.4,
        walkPhase: 1.6,
        speed: 1.4,
      }
    );

    // Solid furniture & wall obstacle boxes inside the 3-zone bakery (prevents NPC & player clipping)
    this.solidBoxes = [
      // Main Prep Workbench + Conveyor + Target Pedestal Island
      { minX: -11.95, maxX: 12.15, minZ: -3.45, maxZ: 3.25 },
      // Dustbin beside conveyor exit
      { minX: 8.35, maxX: 10.05, minZ: -1.75, maxZ: -0.05 },
      // Brick Baking Oven (Back-Left)
      { minX: -16.35, maxX: -12.85, minZ: -9.2, maxZ: -6.2 },
      // Stacked Flour Sacks (Back-Right)
      { minX: 13.3, maxX: 16.0, minZ: -8.65, maxZ: -6.75 },
      // Kitchen Checkout Counter
      { minX: 12.05, maxX: 15.2, minZ: -5.45, maxZ: -3.75 },
      // Beverage / Espresso Bar Counter
      { minX: 5.85, maxX: 13.75, minZ: 5.48, maxZ: 7.32 },
      // Side Pastry Display Case
      { minX: 14.55, maxX: 16.75, minZ: 4.95, maxZ: 7.85 },
      // Grand Bakery Glass Showcase
      { minX: 5.1, maxX: 12.1, minZ: 12.45, maxZ: 15.55 },
      // Front Pastry Checkout Counter
      { minX: 12.5, maxX: 15.9, minZ: 13.1, maxZ: 14.9 },
      // 4 Café Dining Table + Bistro Chair Sets
      { minX: -14.65, maxX: -10.55, minZ: 13.2, maxZ: 15.8 },
      { minX: -8.85, maxX: -4.75, minZ: 13.2, maxZ: 15.8 },
      { minX: -14.65, maxX: -10.55, minZ: 8.5, maxZ: 11.1 },
      { minX: -8.85, maxX: -4.75, minZ: 8.5, maxZ: 11.1 },
      // Corner Potted Plants
      { minX: -17.55, maxX: -16.05, minZ: 16.05, maxZ: 17.55 },
      { minX: 16.05, maxX: 17.55, minZ: 16.05, maxZ: 17.55 },
      { minX: -17.55, maxX: -16.05, minZ: 3.05, maxZ: 4.55 },
      { minX: 16.05, maxX: 17.55, minZ: 3.05, maxZ: 4.55 },
      { minX: 12.05, maxX: 13.55, minZ: -9.95, maxZ: -8.45 },
      // Door-Side Wall Bread Rack & Gift-Wrap Station
      { minX: -14.5, maxX: -11.5, minZ: 17.25, maxZ: 18.5 },
      { minX: 11.55, maxX: 14.45, minZ: 17.2, maxZ: 18.5 },
    ];

    // 3D Speech Bubble synced with Bottom-Right Chat
    this.speechBubble.sprite.position.set(-10.5, 2.8, -5.8);
    this.root.add(this.speechBubble.sprite);

    // -------------------------------------------------------------------------
    // Main Expanded Conveyor Counter & Belt (7 Stations across x = -7.0 .. +7.6)
    // -------------------------------------------------------------------------
    const counterMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.6, metalness: 0.05 });
    const counterBody = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.45, 2.25), counterMat);
    counterBody.position.set(0.3, 0.725, BELT_Z);
    counterBody.castShadow = true;
    counterBody.receiveShadow = true;
    this.root.add(counterBody);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.28, metalness: 0.78 });
    for (const rz of [BELT_Z - 0.96, BELT_Z + 0.96]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.22, 0.14), steelMat);
      rail.position.set(0.3, 1.54, rz);
      this.root.add(rail);
    }

    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(14.6, 0.16, 1.78),
      new THREE.MeshStandardMaterial({ map: this.beltTex, roughness: 0.75, metalness: 0.05 })
    );
    belt.position.set(0.3, 1.5, BELT_Z);
    belt.receiveShadow = true;
    this.root.add(belt);

    const rollerGeo = new THREE.CylinderGeometry(0.12, 0.12, 1.8, 16);
    for (const rx of [-6.4, -3.7, -1.0, 1.7, 4.4, 7.0]) {
      const roller = new THREE.Mesh(rollerGeo, steelMat);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(rx, 1.5, BELT_Z);
      this.rollers.push(roller);
      this.root.add(roller);
    }

    // Physical 3D Conveyor Move / Stop Control Box
    const ctrlHousing = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.42, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 })
    );
    ctrlHousing.position.set(0.4, 1.52, BELT_Z + 1.15);
    this.root.add(ctrlHousing);

    this.nextBtnMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.2, 0.16, 16),
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x16a34a,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );
    this.nextBtnMesh.rotation.x = Math.PI / 4;
    this.nextBtnMesh.position.set(0.0, 1.72, BELT_Z + 1.22);
    this.nextBtnMesh.layers.set(1);
    this.nextBtnMesh.userData.cakeAction = 'conveyorNext';
    this.nextBtnMesh.userData.hoverLabel = 'Move Conveyor -> Next Step';
    this.root.add(this.nextBtnMesh);
    this.clickableButtons.push(this.nextBtnMesh);

    this.stopBtnMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.2, 0.16, 16),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xb91c1c,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );
    this.stopBtnMesh.rotation.x = Math.PI / 4;
    this.stopBtnMesh.position.set(0.8, 1.72, BELT_Z + 1.22);
    this.stopBtnMesh.layers.set(1);
    this.stopBtnMesh.userData.cakeAction = 'conveyorToggle';
    this.stopBtnMesh.userData.hoverLabel = 'Stop / Start Conveyor Belt';
    this.root.add(this.stopBtnMesh);
    this.clickableButtons.push(this.stopBtnMesh);

    // Swinging Exit Arch on right end of conveyor (for gift-wrapped box exit!)
    const archGroup = new THREE.Group();
    archGroup.position.set(7.45, 1.55, BELT_Z);
    const archPostMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.35 });
    for (const az of [-0.9, 0.9]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.25, 0.22), archPostMat);
      post.position.set(0, 1.12, az);
      archGroup.add(post);
    }
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 2.1), archPostMat);
    archTop.position.set(0, 2.25, 0);
    archGroup.add(archTop);
    this.root.add(archGroup);

    // Flip-Lid Bakery Dustbin (Right side next to conveyor exit)
    this.dustbinGroup = buildBakeryDustbin();
    this.dustbinGroup.position.set(9.2, 0, BELT_Z + 1.2);
    this.dustbinGroup.rotation.y = -0.35;
    this.dustbinLid = this.dustbinGroup.getObjectByName('dustbinLid') ?? null;
    this.root.add(this.dustbinGroup);

    // Prominent Elevated Ideal Cake Target Showcase (Left Center!)
    this.orderPedestal.position.set(-10.1, 0, -1.5);
    const standBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.32, 1.55, 2.15, 28),
      new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.32 })
    );
    standBase.position.y = 1.075;
    standBase.castShadow = true;
    standBase.receiveShadow = true;
    this.orderPedestal.add(standBase);

    const standTop = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.08, 12, 32), brassMat);
    standTop.rotation.x = Math.PI / 2;
    standTop.position.y = 2.16;
    this.orderPedestal.add(standTop);

    const orderSpot = new THREE.SpotLight(0xfffbeb, 4.0, 14, Math.PI / 4, 0.45, 1);
    orderSpot.position.set(-10.1, 6.4, 1.2);
    orderSpot.target = this.orderPedestal;
    this.root.add(orderSpot);
    this.root.add(this.orderPedestal);

    // Deliver Bell right beside Station 6
    const bellBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.48, 0.16, 20),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 })
    );
    bellBase.position.set(6.8, 1.66, BELT_Z + 1.15);
    this.root.add(bellBase);

    this.deliverBellMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      brassMat
    );
    this.deliverBellMesh.position.set(6.8, 1.74, BELT_Z + 1.15);
    this.deliverBellMesh.layers.set(1);
    this.deliverBellMesh.userData.cakeAction = 'deliver';
    this.deliverBellMesh.userData.hoverLabel = 'Ring Bell to Deliver Cake!';
    this.root.add(this.deliverBellMesh);
    this.clickableButtons.push(this.deliverBellMesh);

    // -------------------------------------------------------------------------
    // Spacious Non-Overlapping Marble Prep Workbench (All 3D Cake Customizations!)
    // -------------------------------------------------------------------------
    const prepDesk = new THREE.Mesh(
      new THREE.BoxGeometry(23.6, 1.05, 3.15),
      new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.42 })
    );
    prepDesk.position.set(0.2, 0.525, 1.45);
    prepDesk.castShadow = true;
    prepDesk.receiveShadow = true;
    this.root.add(prepDesk);

    const rollingPin = buildRollingPinProp();
    rollingPin.position.set(-11.2, 1.06, 2.6);
    rollingPin.rotation.y = 0.35;
    this.root.add(rollingPin);

    this.buildInteractive3DOptionTrays();

    // Active Player Plate Anchor on conveyor
    this.plateAnchor.position.set(this.plateX, 1.58, BELT_Z);
    this.root.add(this.plateAnchor);

    const initialTarget = this.generateTarget('beginner');
    this.state = {
      target: initialTarget,
      current: {
        tiers: initialTarget.tiers,
        pattern: 'solid',
        cakeCard: 'none',
        cakeText: '',
      },
      activeStation: 0,
      freeBake: false,
      conveyorRunning: true,
      cakesCompleted: 0,
      mistakes: 0,
      feedback: 'Pick 3D shapes, batters, creams, patterns, toppings, toppers & cards on the marble bench!',
      feedbackType: 'neutral',
      hoveredOption: null,
      animatingDelivery: 'none',
      orderTimeLeft: null,
      dialogue: {
        speaker: 'Chef Pip',
        text: `Welcome! Walk past the café & latte bar or start baking: ${this.describeCake(initialTarget)}.`,
        tone: 'neutral',
      },
      chatLog: [],
    };

    this.pushChatMessage('Chef Pip', 'chef', 'order', `New order up! Let's bake a ${this.describeCake(initialTarget)}.`);
    this.pushChatMessage('Barista Milo', 'chef', 'chat', 'Fresh Vanilla Lattes and Caramel Mochas brewing at the coffee counter!');
    this.pushChatMessage('Olive', 'customer', 'chat', 'This strawberry cheesecake and croissant at the front table are heavenly!');
    this.pushChatMessage('Barnaby', 'regular', 'tip', 'Tip: Press ESC anytime to pause mouse turning while clicking ingredients or typing a cake name!');

    this.rebuildOrderCake();
    this.rebuildPlayerCake();
    this.readyForSpeechAudio = true;
  }

  private formatNow(): string {
    const d = new Date();
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  }

  private pushChatMessage(
    speaker: string,
    role: CakeChatMessage['role'],
    category: CakeChatMessage['category'],
    text: string
  ) {
    const entry: CakeChatMessage = {
      id: this.chatMsgId++,
      speaker,
      role,
      category,
      text,
      time: this.formatNow(),
    };
    this.state.chatLog = [...this.state.chatLog.slice(-22), entry];
    if (this.readyForSpeechAudio) {
      sound.speechBlip(speaker.charCodeAt(0));
    }

    const npc =
      this.npcs.find((n) => n.name === speaker) ??
      this.npcs[Math.floor(Math.random() * this.npcs.length)] ??
      null;
    if (npc) {
      this.activeSpeakerNpc = npc;
      this.speechBubbleTimer = 5.6;
      this.speechBubble.show(speaker, text, npc.accentHex);
      this.speechBubble.sprite.position.set(
        npc.group.position.x,
        npc.group.position.y + 2.65,
        npc.group.position.z
      );
    }
  }

  private describeCake(c: CakeSpec): string {
    const shapeName = c.shape === 'square' ? 'rectangle box' : c.shape;
    const patTxt = c.pattern !== 'solid' ? ` (${c.pattern})` : '';
    const cardTxt = c.cakeCard !== 'none' ? ` + ${c.cakeCard} card` : '';
    return `${c.tiers}-tier ${shapeName} ${c.batter} cake with ${c.icing} cream${patTxt}${cardTxt}`;
  }

  public resolveCollision(x: number, z: number, radius = 0.6): [number, number] {
    let rx = THREE.MathUtils.clamp(x, -17.3, 17.3);
    let rz = THREE.MathUtils.clamp(z, -9.5, 17.6);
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

  private buildInteractive3DOptionTrays() {
    // Rich dark espresso-slate trays with brushed brass rims for high contrast + crisp option shadows
    const trayMat = new THREE.MeshStandardMaterial({
      color: 0x263142,
      roughness: 0.44,
      metalness: 0.14,
    });
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe6b447,
      roughness: 0.25,
      metalness: 0.82,
    });
    const benchLightTarget = new THREE.Object3D();
    benchLightTarget.position.set(0, 1.15, 1.45);
    this.root.add(benchLightTarget);
    const benchKeySpot = new THREE.SpotLight(0xfffbeb, 5.2, 24, Math.PI / 2.2, 0.42, 0.8);
    benchKeySpot.position.set(2.5, 7.6, 5.2);
    benchKeySpot.target = benchLightTarget;
    this.root.add(benchKeySpot);

    // 6 Spacious Non-Overlapping Trays spanning x = -9.6 .. +8.7 along z = 1.45
    const groups: {
      x: number;
      w: number;
      cols: number;
      stationIdx: number;
      items: {
        cat: CakeOptionCategory;
        val: string;
        label: string;
      }[];
    }[] = [
      {
        x: -9.6,
        w: 2.1,
        cols: 2,
        stationIdx: 0,
        items: [
          { cat: 'shape', val: 'round', label: 'Round Pan' },
          { cat: 'shape', val: 'square', label: 'Rectangle / Box Pan' },
          { cat: 'shape', val: 'heart', label: 'Heart Pan' },
          { cat: 'shape', val: 'star', label: 'Star Pan' },
          { cat: 'shape', val: 'hexagon', label: 'Hexagon Pan' },
        ],
      },
      {
        x: -6.6,
        w: 3.0,
        cols: 3,
        stationIdx: 1,
        items: [
          { cat: 'batter', val: 'vanilla', label: 'Vanilla Batter' },
          { cat: 'batter', val: 'chocolate', label: 'Chocolate Batter' },
          { cat: 'batter', val: 'strawberry', label: 'Strawberry Batter' },
          { cat: 'batter', val: 'redvelvet', label: 'Red Velvet Batter' },
          { cat: 'batter', val: 'matcha', label: 'Matcha Green Tea Batter' },
          { cat: 'tiers', val: '1', label: '1 Tier Cake' },
          { cat: 'tiers', val: '2', label: '2 Tiers Cake' },
          { cat: 'tiers', val: '3', label: '3 Tiers Tower Cake' },
        ],
      },
      {
        x: -2.8,
        w: 3.4,
        cols: 3,
        stationIdx: 2,
        items: [
          { cat: 'icing', val: 'pink', label: 'Berry Pink Cream' },
          { cat: 'icing', val: 'mint', label: 'Mint Cream' },
          { cat: 'icing', val: 'chocolate', label: 'Dark Ganache Cream' },
          { cat: 'icing', val: 'lemon', label: 'Lemon Glaze Cream' },
          { cat: 'icing', val: 'blueberry', label: 'Blueberry Cream' },
          { cat: 'icing', val: 'lavender', label: 'Lavender Cream' },
          { cat: 'icing', val: 'caramel', label: 'Salted Caramel Cream' },
          { cat: 'icing', val: 'creamwhite', label: 'Whipped Vanilla Cream' },
        ],
      },
      {
        x: 0.8,
        w: 2.3,
        cols: 2,
        stationIdx: 3,
        items: [
          { cat: 'pattern', val: 'solid', label: 'Smooth Solid Frosting' },
          { cat: 'pattern', val: 'stripes', label: 'Candy Stripes Pattern' },
          { cat: 'pattern', val: 'polkadots', label: 'Polka Dots Pattern' },
          { cat: 'pattern', val: 'drip', label: 'Glossy Glaze Drip' },
          { cat: 'pattern', val: 'checker', label: 'Checkerboard Pattern' },
        ],
      },
      {
        x: 4.2,
        w: 3.1,
        cols: 3,
        stationIdx: 4,
        items: [
          { cat: 'topping', val: 'sprinkles', label: 'Rainbow Sprinkles' },
          { cat: 'topping', val: 'chips', label: 'Chocolate Chips' },
          { cat: 'topping', val: 'swirl', label: 'Whipped Swirls' },
          { cat: 'topping', val: 'berries', label: 'Fresh Berries' },
          { cat: 'topping', val: 'macarons', label: 'Pastel Macarons' },
          { cat: 'topping', val: 'oreos', label: 'Cookie Crumbles & Oreos' },
          { cat: 'topping', val: 'none', label: 'No Topping' },
        ],
      },
      {
        x: 8.7,
        w: 4.2,
        cols: 4,
        stationIdx: 5,
        items: [
          { cat: 'topper', val: 'cherry', label: 'Place Cherry Topper' },
          { cat: 'topper', val: 'candle', label: 'Place Lit Candle' },
          { cat: 'topper', val: 'star', label: 'Place Gold Star' },
          { cat: 'topper', val: 'crown', label: 'Place Royal Crown' },
          { cat: 'topper', val: 'flower', label: 'Place Sugar Flower' },
          { cat: 'topper', val: 'bow', label: 'Place Satin Bow' },
          { cat: 'topper', val: 'none', label: 'No Topper' },
          { cat: 'card', val: 'birthday', label: 'Insert Birthday Card' },
          { cat: 'card', val: 'congrats', label: 'Insert Congrats Card' },
          { cat: 'card', val: 'love', label: 'Insert Love Card' },
          { cat: 'card', val: 'custom', label: 'Insert Custom Note Card' },
          { cat: 'card', val: 'none', label: 'Remove Greeting Card' },
        ],
      },
    ];

    groups.forEach((grp) => {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(grp.w, 0.08, 2.85), trayMat);
      tray.position.set(grp.x, 1.09, 1.45);
      tray.castShadow = true;
      tray.receiveShadow = true;
      this.root.add(tray);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(grp.w + 0.06, 0.035, 2.91), brassTrimMat);
      trim.position.set(grp.x, 1.06, 1.45);
      this.root.add(trim);

      const cols = grp.cols;
      const rows = Math.ceil(grp.items.length / cols);

      grp.items.forEach((item, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const offsetX = (col - (cols - 1) / 2) * (grp.w / cols) * 0.92;
        const offsetZ = rows === 1 ? 0 : (row - (rows - 1) / 2) * 0.88;

        const propGroup = buildCakeOptionProp(item.cat, item.val);
        const px = grp.x + offsetX;
        const py = 1.135;
        const pz = 1.45 + offsetZ;
        propGroup.position.set(px, py, pz);
        propGroup.scale.setScalar(0.8);
        this.root.add(propGroup);

        // Grounded dark contact shadow directly underneath each option pedestal
        const trayShadow = new THREE.Mesh(
          new THREE.PlaneGeometry(0.72, 0.72),
          new THREE.MeshBasicMaterial({
            map: this.shadowDiscTex,
            transparent: true,
            depthWrite: false,
            opacity: 0.72,
          })
        );
        trayShadow.rotation.x = -Math.PI / 2;
        trayShadow.position.set(px, py + 0.005, pz);
        this.root.add(trayShadow);

        const highlightRing = new THREE.Mesh(
          new THREE.RingGeometry(0.32, 0.42, 24),
          new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        highlightRing.rotation.x = -Math.PI / 2;
        highlightRing.position.set(px, py + 0.022, pz);
        this.root.add(highlightRing);

        const collider = new THREE.Mesh(
          new THREE.BoxGeometry(0.58, 0.72, 0.58),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        collider.position.set(px, py + 0.28, pz);
        collider.layers.set(1);
        collider.userData.cakeOptionIndex = this.optionProps.length;
        collider.userData.hoverLabel = item.label;
        this.root.add(collider);
        this.clickableButtons.push(collider);

        this.optionProps.push({
          group: propGroup,
          collider,
          highlightRing,
          baseY: py,
          hovered: false,
          label: item.label,
          category: item.cat,
          value: item.val,
          stationIdx: grp.stationIdx,
        });
      });
    });
  }

  private generateTarget(diff: Difficulty): CakeSpec {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const tiers: 1 | 2 | 3 =
      diff === 'beginner'
        ? 1
        : diff === 'intermediate'
        ? Math.random() > 0.4 ? 2 : 1
        : pick([1, 2, 3]);
    const shape: CakeShape =
      diff === 'beginner' ? pick(['round', 'square', 'heart']) : pick(SHAPES);
    const batter: CakeBatter =
      diff === 'beginner' ? pick(['vanilla', 'chocolate', 'strawberry']) : pick(BATTERS);
    const icing: CakeIcing =
      diff === 'beginner'
        ? pick(['pink', 'mint', 'chocolate', 'lemon', 'blueberry'])
        : pick(ICINGS);
    const pattern: CakePattern =
      diff === 'beginner' ? 'solid' : pick(PATTERNS);
    const topping: CakeTopping =
      diff === 'beginner'
        ? pick(['sprinkles', 'berries', 'swirl', 'chips'])
        : pick(TOPPINGS);
    const topper: CakeTopper =
      diff === 'beginner' ? pick(['cherry', 'star', 'candle']) : pick(TOPPERS);
    const cakeCard: CakeCardType =
      diff === 'advanced' ? pick(['birthday', 'congrats', 'love', 'none']) : 'none';
    const cakeText =
      diff === 'advanced' && cakeCard !== 'none'
        ? pick(['Purble', 'Happy Day', 'Sweet'])
        : '';

    return {
      shape,
      batter,
      tiers,
      icing,
      pattern,
      topping,
      topper,
      cakeCard,
      cakeText,
    };
  }

  private emitCoop(action: CakeSyncAction, payload: Record<string, unknown> = {}) {
    if (!this.applyingRemoteSync) {
      this.onCoopCakeAction?.(action, payload);
    }
  }

  public getSharedSnapshot(): SharedCakeSnapshot {
    return {
      difficulty: this.difficulty,
      freeBake: this.state.freeBake,
      target: { ...this.state.target },
      current: { ...this.state.current },
      activeStation: this.state.activeStation,
      conveyorRunning: this.state.conveyorRunning,
      cakesCompleted: this.state.cakesCompleted,
      mistakes: this.state.mistakes,
      seq: 0,
    };
  }

  public applySharedSnapshot(snap: SharedCakeSnapshot) {
    this.applyingRemoteSync = true;
    try {
      this.difficulty = snap.difficulty;
      this.state.freeBake = snap.freeBake;
      this.state.target = { ...snap.target };
      this.state.current = { ...snap.current };
      this.state.activeStation = Math.max(0, Math.min(6, snap.activeStation));
      this.state.conveyorRunning = snap.conveyorRunning;
      this.state.cakesCompleted = snap.cakesCompleted;
      this.state.mistakes = snap.mistakes;
      this.targetPlateX = STATION_X[this.state.activeStation];
      this.plateX = this.targetPlateX;
      this.rebuildOrderCake();
      this.rebuildPlayerCake();
      this.onStateChange();
    } finally {
      this.applyingRemoteSync = false;
    }
  }

  public applyRemoteCakeAction(
    action: CakeSyncAction,
    payload: Record<string, unknown>,
    actorName: string,
    sharedCake?: SharedCakeSnapshot
  ) {
    this.applyingRemoteSync = true;
    try {
      switch (action) {
        case 'setDifficulty':
          if (sharedCake) {
            this.applySharedSnapshot(sharedCake);
          } else if (payload.difficulty) {
            this.setDifficulty(payload.difficulty as Difficulty);
          }
          this.state.feedback = `${actorName} switched bakery difficulty to ${this.difficulty}.`;
          break;
        case 'toggleFreeBake':
          this.state.freeBake = Boolean(payload.freeBake);
          this.state.feedback = `${actorName} turned Free Bake ${this.state.freeBake ? 'ON' : 'OFF'}.`;
          break;
        case 'selectStation':
          this.selectStation(Number(payload.index ?? 0), false);
          break;
        case 'moveNext':
          this.moveConveyorNext();
          this.state.feedback = `${actorName} moved the conveyor plate forward.`;
          break;
        case 'toggleConveyor':
          this.state.conveyorRunning = Boolean(payload.conveyorRunning);
          this.state.feedback = `${actorName} ${this.state.conveyorRunning ? 'started' : 'paused'} the conveyor belt.`;
          break;
        case 'applyShape':
          this.applyShape(payload.shape as CakeShape);
          this.state.feedback = `${actorName} placed a ${String(payload.shape)} cake pan!`;
          sound.pop();
          break;
        case 'applyBatter':
          this.applyBatter(payload.batter as CakeBatter);
          this.state.feedback = `${actorName} poured ${String(payload.batter)} batter!`;
          sound.pop();
          break;
        case 'applyTiers':
          this.applyTiers(((Number(payload.tiers) as 1 | 2 | 3) || 1));
          this.state.feedback = `${actorName} set ${String(payload.tiers)} tier(s)!`;
          sound.pop();
          break;
        case 'applyIcing':
          this.applyIcing(payload.icing as CakeIcing);
          this.state.feedback = `${actorName} frosted ${String(payload.icing)} cream!`;
          sound.pop();
          break;
        case 'applyPattern':
          this.applyPattern(payload.pattern as CakePattern);
          this.state.feedback = `${actorName} piped ${String(payload.pattern)} pattern!`;
          sound.pop();
          break;
        case 'applyTopping':
          this.applyTopping(payload.topping as CakeTopping);
          this.state.feedback = `${actorName} added ${String(payload.topping)}!`;
          sound.pop();
          break;
        case 'applyTopper':
          this.applyTopper(payload.topper as CakeTopper);
          this.state.feedback = `${actorName} placed a ${String(payload.topper)} topper!`;
          sound.pop();
          break;
        case 'applyCard':
          this.applyCakeCard(payload.card as CakeCardType);
          this.state.feedback = `${actorName} added a ${String(payload.card)} card!`;
          sound.pop();
          break;
        case 'setText':
          this.setCakeText(String(payload.text ?? ''));
          this.state.feedback = `${actorName} piped "${String(payload.text ?? '')}" on the cake!`;
          break;
        case 'resetPlate':
          this.resetPlate();
          this.state.feedback = `${actorName} cleared the cake plate.`;
          break;
        case 'deliverSuccess': {
          const pts = typeof payload.pts === 'number' ? payload.pts : 85;
          const coinsEarned = typeof payload.coinsEarned === 'number' ? payload.coinsEarned : 20;
          sound.win();
          sound.coinEarn();
          this.state.cakesCompleted += 1;
          this.chefExcite = 1.4;
          this.state.feedback = `Co-op Bake! ${actorName} delivered the cake (+${pts} pts, +${coinsEarned} coins)!`;
          this.state.feedbackType = 'success';
          this.state.animatingDelivery = 'gift';
          this.deliveryMode = 'gift';
          this.deliveryAnimTimer = 0;
          this.remoteTriggeredDelivery = true;
          if (!this.giftBoxMesh) {
            this.giftBoxMesh = buildGiftWrappedCake(0xec4899);
            this.giftBoxMesh.position.set(STATION_X[6], 3.4, BELT_Z);
            this.root.add(this.giftBoxMesh);
          }
          this.onPointsEarned(pts);
          this.onCoinsEarned?.(coinsEarned);
          break;
        }
        case 'deliverFail':
          sound.error();
          this.state.mistakes += 1;
          this.state.feedback = `${actorName} tried delivering — tossed into the dustbin!`;
          this.state.feedbackType = 'error';
          this.state.animatingDelivery = 'trash';
          this.deliveryMode = 'trash';
          this.deliveryAnimTimer = 0;
          this.remoteTriggeredDelivery = true;
          this.targetDustbinLidOpen = 1;
          if (!this.trashArcCake) {
            this.trashArcCake = buildCakeMesh(this.state.current, false);
            this.trashArcCake.position.set(STATION_X[6], 1.65, BELT_Z);
            this.root.add(this.trashArcCake);
          }
          if (this.playerCakeMesh) this.playerCakeMesh.visible = false;
          break;
        case 'newOrder':
          if (payload.target && typeof payload.target === 'object') {
            this.state.target = { ...(payload.target as CakeSpec) };
            this.state.current = {
              tiers: this.state.target.tiers,
              pattern: 'solid',
              cakeCard: 'none',
              cakeText: '',
            };
            this.state.activeStation = 0;
            this.state.animatingDelivery = 'none';
            this.targetPlateX = STATION_X[0];
            this.rebuildOrderCake();
            this.rebuildPlayerCake();
          }
          break;
      }
      this.onStateChange();
    } finally {
      this.applyingRemoteSync = false;
    }
  }

  public setDifficulty(diff: Difficulty) {
    this.difficulty = diff;
    this.applyingRemoteSync = true;
    try {
      this.startNewOrder(true);
    } finally {
      this.applyingRemoteSync = false;
    }
    this.emitCoop('setDifficulty', { difficulty: diff, target: this.state.target });
  }

  public toggleFreeBake() {
    this.state.freeBake = !this.state.freeBake;
    sound.click();
    this.state.feedback = this.state.freeBake
      ? 'Free Bake Mode ON! Design any multi-tier cake, pattern, card & piped name!'
      : 'Order Mode ON! Match the Target Cake on the left marble pedestal.';
    this.state.feedbackType = 'neutral';
    this.emitCoop('toggleFreeBake', { freeBake: this.state.freeBake });
    this.onStateChange();
  }

  public startNewOrder(resetScore = false) {
    this.state.target = this.generateTarget(this.difficulty);
    this.state.current = {
      tiers: this.state.target.tiers,
      pattern: 'solid',
      cakeCard: 'none',
      cakeText: '',
    };
    this.state.activeStation = 0;
    this.state.animatingDelivery = 'none';
    this.state.orderTimeLeft = this.difficulty === 'advanced' ? 60 : null;
    if (resetScore) {
      this.state.cakesCompleted = 0;
      this.state.mistakes = 0;
    }
    this.state.dialogue = {
      speaker: 'Customer',
      text: `Could I please have a ${this.describeCake(this.state.target)}?`,
      tone: 'neutral',
    };
    this.pushChatMessage(
      'Mochi',
      'customer',
      'order',
      `Ooh, next up: a ${this.describeCake(this.state.target)}!`
    );
    this.targetPlateX = STATION_X[0];
    this.rebuildOrderCake();
    this.rebuildPlayerCake();
    this.emitCoop('newOrder', { target: this.state.target });
    this.onStateChange();
  }

  private rebuildOrderCake() {
    if (this.orderCakeMesh) {
      this.orderPedestal.remove(this.orderCakeMesh);
      this.disposeGroup(this.orderCakeMesh);
    }
    this.orderCakeMesh = buildCakeMesh(this.state.target, true);
    this.orderCakeMesh.position.y = 2.18;
    this.orderCakeMesh.scale.setScalar(1.3);
    this.orderPedestal.add(this.orderCakeMesh);
  }

  private rebuildPlayerCake() {
    if (this.playerCakeMesh) {
      this.plateAnchor.remove(this.playerCakeMesh);
      this.disposeGroup(this.playerCakeMesh);
    }
    this.playerCakeMesh = buildCakeMesh(this.state.current, true);
    this.plateAnchor.add(this.playerCakeMesh);
  }

  private disposeGroup(g: THREE.Group) {
    g.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        const disposeMat = (mt: THREE.Material) => {
          const std = mt as THREE.MeshStandardMaterial;
          if (std.map && std.map.userData?.autoDispose) {
            std.map.dispose();
          }
          mt.dispose();
        };
        if (Array.isArray(m.material)) m.material.forEach(disposeMat);
        else disposeMat(m.material);
      }
    });
  }

  private launchFlyingIngredient(
    cat: CakeOptionCategory,
    val: string,
    startPos: THREE.Vector3,
    stationIdx: number,
    onArrive: () => void
  ) {
    this.selectStation(stationIdx);
    const prop = buildCakeOptionProp(cat, val);
    prop.position.copy(startPos);
    prop.scale.setScalar(0.75);
    this.root.add(prop);
    sound.pop();

    const endPos = new THREE.Vector3(STATION_X[stationIdx], 2.25, BELT_Z);
    this.flyingPickups.push({
      mesh: prop,
      startPos: startPos.clone(),
      endPos,
      progress: 0,
      onArrive,
    });
  }

  public toggleConveyor() {
    this.state.conveyorRunning = !this.state.conveyorRunning;
    sound.click();
    this.state.dialogue = {
      speaker: 'Chef Pip',
      text: this.state.conveyorRunning
        ? 'Conveyor belt running! Moving along smoothly.'
        : 'Conveyor belt stopped so you can inspect your cake!',
      tone: 'neutral',
    };
    this.emitCoop('toggleConveyor', { conveyorRunning: this.state.conveyorRunning });
    this.onStateChange();
  }

  public moveConveyorNext() {
    this.state.conveyorRunning = true;
    const next = (this.state.activeStation + 1) % 7;
    this.selectStation(next, false);
    sound.conveyorStep();
    const stepNames = [
      'Pan Shape',
      'Batter & Tiers',
      'Cream Icing',
      'Frosting Pattern',
      'Toppings',
      'Topper & Card',
      'Delivery Bell',
    ];
    this.state.dialogue = {
      speaker: 'Chef Pip',
      text: `Moved plate to Station ${next + 1}: ${stepNames[next]}!`,
      tone: 'neutral',
    };
    this.emitCoop('moveNext', { activeStation: next });
    this.onStateChange();
  }

  public selectStation(index: number, broadcast = true) {
    const clamped = Math.max(0, Math.min(6, index));
    this.state.activeStation = clamped;
    this.targetPlateX = STATION_X[clamped];
    if (broadcast) this.emitCoop('selectStation', { index: clamped });
    this.onStateChange();
  }

  public applyShape(shape: CakeShape) {
    this.selectStation(0, false);
    this.state.current.shape = shape;
    this.plateBounce = 0.22;
    this.rebuildPlayerCake();
    this.emitCoop('applyShape', { shape });
    this.onStateChange();
  }

  public applyBatter(batter: CakeBatter) {
    this.selectStation(1, false);
    if (!this.state.current.shape) this.state.current.shape = this.state.target.shape;
    this.state.current.batter = batter;
    this.plateBounce = 0.24;
    this.rebuildPlayerCake();
    this.emitCoop('applyBatter', { batter });
    this.onStateChange();
  }

  public applyTiers(tiers: 1 | 2 | 3) {
    this.selectStation(1, false);
    this.state.current.tiers = tiers;
    this.plateBounce = 0.2;
    this.rebuildPlayerCake();
    this.emitCoop('applyTiers', { tiers });
    this.onStateChange();
  }

  public applyIcing(icing: CakeIcing) {
    this.selectStation(2, false);
    if (!this.state.current.shape) this.state.current.shape = this.state.target.shape;
    if (!this.state.current.batter) this.state.current.batter = this.state.target.batter;
    this.state.current.icing = icing;
    this.plateBounce = 0.24;
    this.rebuildPlayerCake();
    this.emitCoop('applyIcing', { icing });
    this.onStateChange();
  }

  public applyPattern(pattern: CakePattern) {
    this.selectStation(3, false);
    if (!this.state.current.shape) this.state.current.shape = this.state.target.shape;
    if (!this.state.current.batter) this.state.current.batter = this.state.target.batter;
    if (!this.state.current.icing) this.state.current.icing = this.state.target.icing;
    this.state.current.pattern = pattern;
    this.plateBounce = 0.22;
    this.rebuildPlayerCake();
    this.emitCoop('applyPattern', { pattern });
    this.onStateChange();
  }

  public applyTopping(topping: CakeTopping) {
    this.selectStation(4, false);
    if (!this.state.current.shape) this.state.current.shape = this.state.target.shape;
    if (!this.state.current.batter) this.state.current.batter = this.state.target.batter;
    if (!this.state.current.icing) this.state.current.icing = this.state.target.icing;
    this.state.current.topping = topping;
    this.plateBounce = 0.22;
    this.rebuildPlayerCake();
    this.emitCoop('applyTopping', { topping });
    this.onStateChange();
  }

  public applyTopper(topper: CakeTopper) {
    this.selectStation(5, false);
    if (!this.state.current.shape) this.state.current.shape = this.state.target.shape;
    if (!this.state.current.batter) this.state.current.batter = this.state.target.batter;
    if (!this.state.current.icing) this.state.current.icing = this.state.target.icing;
    this.state.current.topper = topper;
    this.plateBounce = 0.25;
    this.rebuildPlayerCake();
    this.emitCoop('applyTopper', { topper });
    this.onStateChange();
  }

  public applyCakeCard(card: CakeCardType) {
    this.selectStation(5, false);
    if (!this.state.current.shape) this.state.current.shape = this.state.target.shape;
    if (!this.state.current.batter) this.state.current.batter = this.state.target.batter;
    if (!this.state.current.icing) this.state.current.icing = this.state.target.icing;
    this.state.current.cakeCard = card;
    this.plateBounce = 0.22;
    this.rebuildPlayerCake();
    this.emitCoop('applyCard', { card });
    this.onStateChange();
  }

  public setCakeText(text: string) {
    this.state.current.cakeText = text.slice(0, 16);
    if (this.state.current.shape || this.state.current.batter || this.state.current.icing) {
      this.rebuildPlayerCake();
    }
    this.emitCoop('setText', { text: this.state.current.cakeText });
    this.onStateChange();
  }

  public resetPlate() {
    this.state.current = {
      tiers: this.state.target.tiers,
      pattern: 'solid',
      cakeCard: 'none',
      cakeText: '',
    };
    this.state.feedback = 'Plate cleared — ready for a fresh cake!';
    this.state.feedbackType = 'neutral';
    this.selectStation(0, false);
    this.rebuildPlayerCake();
    this.emitCoop('resetPlate', {});
    this.onStateChange();
  }

  public deliverCake(): number {
    if (this.deliveryMode !== 'none') return 0;
    this.selectStation(6, false);
    const t = this.state.target;
    const c = this.state.current;
    const currentPattern = c.pattern ?? 'solid';
    const currentTopping = c.topping ?? 'none';
    const currentTopper = c.topper ?? 'none';
    const currentCard = c.cakeCard ?? 'none';

    const matches = this.state.freeBake
      ? Boolean(c.shape && c.batter && c.icing)
      : c.shape === t.shape &&
        c.batter === t.batter &&
        (c.tiers ?? 1) === t.tiers &&
        c.icing === t.icing &&
        currentPattern === t.pattern &&
        currentTopping === t.topping &&
        currentTopper === t.topper &&
        currentCard === t.cakeCard;

    if (matches) {
      sound.win();
      sound.bakeryAmbience('bell');
      sound.coinEarn();
      this.state.cakesCompleted += 1;
      this.chefExcite = 1.4;
      const pts = this.state.freeBake
        ? 90
        : this.difficulty === 'advanced'
        ? 180
        : this.difficulty === 'intermediate'
        ? 120
        : 85;
      const coinsEarned = this.state.freeBake
        ? 18
        : this.difficulty === 'advanced'
        ? 40
        : this.difficulty === 'intermediate'
        ? 30
        : 20;
      const customNote = c.cakeText?.trim() ? ` "${c.cakeText.trim()}"` : '';
      this.state.feedback = this.state.freeBake
        ? `Custom creation${customNote} gift-wrapped & shipped (+${pts} pts, +${coinsEarned} coins)!`
        : `Perfect cake! Gift-wrapped & shipped (+${pts} pts, +${coinsEarned} coins)!`;
      this.state.feedbackType = 'success';
      this.state.dialogue = {
        speaker: 'Customer',
        text: `It's gift-wrapped and gorgeous${customNote}! Thank you! (+${pts} pts, +${coinsEarned} coins)`,
        tone: 'happy',
      };
      this.pushChatMessage(
        'Barnaby',
        'regular',
        'chat',
        `Bravo! That gift-wrapped cake earned +${pts} pts and +${coinsEarned} coins!`
      );
      this.state.animatingDelivery = 'gift';
      this.deliveryMode = 'gift';
      this.deliveryAnimTimer = 0;
      this.remoteTriggeredDelivery = false;

      this.giftBoxMesh = buildGiftWrappedCake(0xec4899);
      this.giftBoxMesh.position.set(STATION_X[6], 3.4, BELT_Z);
      this.root.add(this.giftBoxMesh);
      this.onPointsEarned(pts);
      this.onCoinsEarned?.(coinsEarned);
      this.emitCoop('deliverSuccess', { pts, coinsEarned });
      this.onStateChange();
      return pts;
    } else {
      sound.error();
      this.state.mistakes += 1;
      const issues: string[] = [];
      if (this.state.freeBake) {
        if (!c.shape) issues.push('pan shape');
        if (!c.batter) issues.push('batter');
        if (!c.icing) issues.push('cream icing');
      } else {
        if (c.shape !== t.shape) issues.push('pan shape');
        if (c.batter !== t.batter) issues.push('batter');
        if ((c.tiers ?? 1) !== t.tiers) issues.push('tiers');
        if (c.icing !== t.icing) issues.push('cream icing');
        if (currentPattern !== t.pattern) issues.push('pattern');
        if (currentTopping !== t.topping) issues.push('topping');
        if (currentTopper !== t.topper) issues.push('topper');
        if (currentCard !== t.cakeCard) issues.push('greeting card');
      }

      this.state.feedback = `Wrong cake tossed into the dustbin! Check: ${issues.join(', ')}.`;
      this.state.feedbackType = 'error';
      this.state.dialogue = {
        speaker: 'Chef Pip',
        text: `Into the dustbin! That one missed the ${issues[0]} — let's try again!`,
        tone: 'oops',
      };
      this.pushChatMessage(
        'Chef Pip',
        'chef',
        'tip',
        `Oops — check the ${issues[0]} on the left marble pedestal before ringing the bell!`
      );
      this.state.animatingDelivery = 'trash';
      this.deliveryMode = 'trash';
      this.deliveryAnimTimer = 0;
      this.remoteTriggeredDelivery = false;
      this.targetDustbinLidOpen = 1;

      this.trashArcCake = buildCakeMesh(this.state.current, false);
      this.trashArcCake.position.set(STATION_X[6], 1.65, BELT_Z);
      this.root.add(this.trashArcCake);
      if (this.playerCakeMesh) this.playerCakeMesh.visible = false;

      this.emitCoop('deliverFail', {});
      this.onStateChange();
      return 0;
    }
  }

  public getClickables(): THREE.Object3D[] {
    return this.clickableButtons;
  }

  public handleHover(hitObj: THREE.Object3D | null) {
    let nextLabel: string | null = null;
    for (const op of this.optionProps) {
      const match = hitObj === op.collider;
      op.hovered = match;
      if (match) nextLabel = op.label;
    }
    if (!nextLabel && hitObj?.userData.hoverLabel) {
      nextLabel = hitObj.userData.hoverLabel as string;
    }
    if (nextLabel !== this.state.hoveredOption) {
      this.state.hoveredOption = nextLabel;
      this.onStateChange();
    }
  }

  public resetExitDoor() {
    this.exitingToVillage = false;
    this.exitDoorTimer = 0;
    this.exitDoorOpen = 0;
    this.targetExitDoorOpen = 0;
    if (this.exitDoorPivot) {
      this.exitDoorPivot.rotation.y = 0;
    }
  }

  public handleMeshClick(obj: THREE.Object3D): number {
    if (obj.userData.cakeAction === 'exitDoor') {
      if (!this.exitingToVillage) {
        this.exitingToVillage = true;
        this.exitDoorTimer = 0;
        this.targetExitDoorOpen = 1;
        sound.whoosh();
      }
      return 0;
    }
    if (obj.userData.cakeAction === 'conveyorToggle') {
      this.toggleConveyor();
      return 0;
    }
    if (obj.userData.cakeAction === 'conveyorNext') {
      this.moveConveyorNext();
      return 0;
    }

    if (this.deliveryMode !== 'none') return 0;

    if (obj.userData.cakeAction === 'deliver') {
      return this.deliverCake();
    }

    const optIdx = obj.userData.cakeOptionIndex as number | undefined;
    if (optIdx !== undefined) {
      const op = this.optionProps[optIdx];
      if (!op) return 0;

      this.onHandPickup?.(op.category, op.value);
      sound.ingredientAdd(op.category);

      const start = op.group.position.clone();
      this.launchFlyingIngredient(op.category, op.value, start, op.stationIdx, () => {
        if (op.category === 'shape') this.applyShape(op.value as CakeShape);
        else if (op.category === 'batter') this.applyBatter(op.value as CakeBatter);
        else if (op.category === 'tiers') {
          this.applyTiers((Number(op.value) as 1 | 2 | 3) || 1);
        } else if (op.category === 'icing') this.applyIcing(op.value as CakeIcing);
        else if (op.category === 'pattern') this.applyPattern(op.value as CakePattern);
        else if (op.category === 'topping') this.applyTopping(op.value as CakeTopping);
        else if (op.category === 'topper') this.applyTopper(op.value as CakeTopper);
        else if (op.category === 'card') this.applyCakeCard(op.value as CakeCardType);
      });
    }
    return 0;
  }

  private isOptionSelected(op: OptionPropEntry): boolean {
    const c = this.state.current;
    if (op.category === 'shape') return c.shape === op.value;
    if (op.category === 'batter') return c.batter === op.value;
    if (op.category === 'tiers') return String(c.tiers ?? 1) === op.value;
    if (op.category === 'icing') return c.icing === op.value;
    if (op.category === 'pattern') return (c.pattern ?? 'solid') === op.value;
    if (op.category === 'topping') return (c.topping ?? 'none') === op.value;
    if (op.category === 'topper') return (c.topper ?? 'none') === op.value;
    if (op.category === 'card') return (c.cakeCard ?? 'none') === op.value;
    return false;
  }

  public update(delta: number, elapsed: number) {
    // 1. Plate smooth glide
    const prevX = this.plateX;
    if (this.state.conveyorRunning) {
      this.plateX = THREE.MathUtils.damp(this.plateX, this.targetPlateX, 9, delta);
    }
    const velX = this.plateX - prevX;

    this.plateBounce = THREE.MathUtils.damp(this.plateBounce, 0, 12, delta);
    this.plateAnchor.position.x = this.plateX;
    this.plateAnchor.position.y = 1.58 + this.plateBounce;

    // 2. Belt & rollers motion
    if (this.state.conveyorRunning) {
      const extraSpeed = this.deliveryMode === 'gift' ? 1.8 : 0;
      this.beltTex.offset.x -= velX * 0.22 + delta * (0.06 + extraSpeed * 0.3);
      for (const r of this.rollers) {
        r.rotation.y -= velX * 1.4 + delta * (0.5 + extraSpeed * 2);
      }
    }

    // 3. Spin target cake clearly
    if (this.orderCakeMesh) {
      this.orderCakeMesh.rotation.y = elapsed * 0.7;
    }

    // 4. Exit door animation
    this.exitDoorOpen = THREE.MathUtils.damp(this.exitDoorOpen, this.targetExitDoorOpen, 10, delta);
    if (this.exitDoorPivot) {
      this.exitDoorPivot.rotation.y = -this.exitDoorOpen * Math.PI * 0.65;
    }
    if (this.exitingToVillage) {
      this.exitDoorTimer += delta;
      if (this.exitDoorTimer >= 0.48) {
        this.resetExitDoor();
        this.onExitToVillage?.();
        return;
      }
    }

    // 4a. Animate Bakery Chefs, Baristas, Seated Café Diners & Patrons
    if (this.chefExcite > 0) {
      this.chefExcite = Math.max(0, this.chefExcite - delta);
    }
    for (const npc of this.npcs) {
      if (npc.seated) {
        const rightArm = npc.group.getObjectByName('rightArm');
        const leftArm = npc.group.getObjectByName('leftArm');
        const eatWave = Math.sin(elapsed * 3.1 + npc.walkPhase);
        if (rightArm) rightArm.rotation.x = -0.68 + eatWave * 0.24;
        if (leftArm) leftArm.rotation.x = -0.22 + Math.cos(elapsed * 2.2 + npc.walkPhase) * 0.12;
        npc.group.position.y = (npc.baseSeatY ?? 0.54) + Math.sin(elapsed * 2.0 + npc.walkPhase) * 0.018;
        npc.group.rotation.y += Math.sin(elapsed * 0.8 + npc.walkPhase) * delta * 0.14;
        continue;
      }

      const target = npc.waypoints[npc.wpIdx];
      const dx = target[0] - npc.group.position.x;
      const dz = target[1] - npc.group.position.z;
      const dist = Math.hypot(dx, dz);

      const leftLeg = npc.group.getObjectByName('leftLeg');
      const rightLeg = npc.group.getObjectByName('rightLeg');
      const leftArm = npc.group.getObjectByName('leftArm');
      const rightArm = npc.group.getObjectByName('rightArm');
      let stepBounce = 0;

      if (npc.pauseTimer > 0) {
        npc.pauseTimer -= delta;
        if (leftLeg) leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 10, delta);
        if (rightLeg) rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 10, delta);
        if (leftArm) leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, Math.sin(elapsed * 2.6 + npc.walkPhase) * 0.14, 10, delta);
        if (rightArm) rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, Math.cos(elapsed * 2.4 + npc.walkPhase) * 0.16, 10, delta);
        npc.group.rotation.y += Math.sin(elapsed * 1.4 + npc.walkPhase) * delta * 0.3;
      } else if (dist > 0.14) {
        const step = Math.min(dist, npc.speed * delta);
        const prevX = npc.group.position.x;
        const prevZ = npc.group.position.z;
        let candX = prevX + (dx / dist) * step;
        let candZ = prevZ + (dz / dist) * step;

        // Soft separation from other walking NPCs so they never ghost through each other
        for (const other of this.npcs) {
          if (other === npc || other.seated) continue;
          const ox = candX - other.group.position.x;
          const oz = candZ - other.group.position.z;
          const od = Math.hypot(ox, oz);
          if (od > 0.001 && od < 1.05) {
            const push = (1.05 - od) * 0.5;
            candX += (ox / od) * push;
            candZ += (oz / od) * push;
          }
        }

        const [rx, rz] = this.resolveCollision(candX, candZ, 0.56);
        npc.group.position.x = rx;
        npc.group.position.z = rz;

        const moved = Math.hypot(rx - prevX, rz - prevZ);
        if (moved < step * 0.22) {
          npc.wpIdx = (npc.wpIdx + 1) % npc.waypoints.length;
          npc.pauseTimer = 0.6;
        }

        const targetYaw = Math.atan2(dx, dz);
        npc.group.rotation.y = lerpNpcAngle(npc.group.rotation.y, targetYaw, 8 * delta);

        npc.walkPhase += delta * 11;
        const swing = Math.sin(npc.walkPhase) * 0.52;
        stepBounce = Math.abs(Math.sin(npc.walkPhase)) * 0.032;
        if (leftLeg) leftLeg.rotation.x = swing;
        if (rightLeg) rightLeg.rotation.x = -swing;
        if (leftArm) leftArm.rotation.x = -swing * 0.65;
        if (rightArm) rightArm.rotation.x = swing * 0.65;
      } else {
        npc.wpIdx = (npc.wpIdx + 1) % npc.waypoints.length;
        npc.pauseTimer = 1.6 + Math.random() * 2.2;
      }

      const jumpY =
        npc.name === 'Chef Pip' && this.chefExcite > 0
          ? Math.abs(Math.sin(elapsed * 14)) * 0.25
          : stepBounce + Math.sin(elapsed * 2.2 + npc.walkPhase) * 0.02;
      npc.group.position.y = jumpY;
      npc.shadowMesh.position.x = npc.group.position.x;
      npc.shadowMesh.position.z = npc.group.position.z;
    }

    // Track speaker's live 3D position for the in-world speech bubble
    if (this.speechBubbleTimer > 0 && this.activeSpeakerNpc) {
      this.speechBubbleTimer = Math.max(0, this.speechBubbleTimer - delta);
      this.speechBubble.sprite.position.set(
        this.activeSpeakerNpc.group.position.x,
        this.activeSpeakerNpc.group.position.y + 2.65,
        this.activeSpeakerNpc.group.position.z
      );
      const fade = this.speechBubbleTimer < 0.8 ? this.speechBubbleTimer / 0.8 : 1;
      this.speechBubble.setOpacity(fade);
    }

    // 4b. Ambient Room Chat Rotation + Cozy Bakery Chatter, Espresso Steam & Café Clinks
    this.chatterTimer -= delta;
    if (this.chatterTimer <= 0) {
      this.chatterTimer = 2.1 + Math.random() * 1.9;
      if (Math.random() < 0.62) {
        sound.bakeryChatter(0.85);
      } else {
        sound.crowdMurmur(0.75);
      }
    }

    this.ambienceTimer -= delta;
    if (this.ambienceTimer <= 0) {
      this.ambienceTimer = 5.2 + Math.random() * 3.8;
      const roll = Math.random();
      sound.bakeryAmbience(roll > 0.55 ? 'espresso' : roll > 0.2 ? 'oven' : 'bell');
    }

    this.chatTimer += delta;
    if (this.chatTimer >= this.nextChatInterval) {
      this.chatTimer = 0;
      this.nextChatInterval = 7.0 + Math.random() * 4.5;
      const ambientPool: {
        speaker: string;
        role: CakeChatMessage['role'];
        category: CakeChatMessage['category'];
        text: string;
      }[] = [
        { speaker: 'Barista Milo', role: 'chef', category: 'order', text: 'One Caramel Mocha and an oat Vanilla Latte coming right up for Toby!' },
        { speaker: 'Toby', role: 'customer', category: 'chat', text: 'This iced caramel mocha smells amazing — love watching the latte art!' },
        { speaker: 'Olive', role: 'customer', category: 'story', text: 'Have you seen the glazed donuts and golden croissants in the grand glass showcase?' },
        { speaker: 'Chef Pip', role: 'chef', category: 'tip', text: 'Tip: Every finished cake earns Coins you can spend at Page & Leaf Books or Farmer Joe’s Farm!' },
        { speaker: 'Barista Brie', role: 'chef', category: 'chat', text: 'Steaming velvety foam for Maya’s matcha latte right now!' },
        { speaker: 'Penny', role: 'customer', category: 'chat', text: 'Sitting here with a lemon cheesecake slice is the best afternoon ever.' },
        { speaker: 'Chef Coco', role: 'chef', category: 'tip', text: 'Tip: Press ESC to freeze mouse turning whenever you want to click buttons or type on a cake!' },
        { speaker: 'Barnaby', role: 'regular', category: 'story', text: 'I tried the checkerboard frosting pattern with pastel macarons yesterday — instant classic!' },
        { speaker: 'Maya', role: 'customer', category: 'chat', text: 'Just ordered an espresso and a box of croissants before walking through to the cake kitchen!' },
        { speaker: 'Chef Pip', role: 'chef', category: 'tip', text: 'Tip: Don’t forget to check the greeting card and pattern on the left target pedestal!' },
      ];
      const item = ambientPool[this.chatCursor % ambientPool.length];
      this.chatCursor += 1;
      this.pushChatMessage(item.speaker, item.role, item.category, item.text);
      this.onStateChange();
    }

    // 5. Flicker candle flame & oven embers
    this.root.traverse((obj) => {
      if (obj.name === 'candleFlame') {
        const s = 1 + Math.sin(elapsed * 18) * 0.14;
        obj.scale.set(s, 1 + Math.cos(elapsed * 22) * 0.18, s);
      }
    });
    if (this.emberMesh) {
      (this.emberMesh.material as THREE.MeshStandardMaterial).emissiveIntensity =
        1.15 + Math.sin(elapsed * 9) * 0.35;
    }

    // 6. Hover bounce + Glow Highlight Ring on 3D ingredient props
    for (const op of this.optionProps) {
      const selected = this.isOptionSelected(op);
      const targetY = op.hovered ? op.baseY + 0.18 : selected ? op.baseY + 0.08 : op.baseY;
      op.group.position.y = THREE.MathUtils.damp(op.group.position.y, targetY, 14, delta);
      op.group.rotation.y = op.hovered
        ? THREE.MathUtils.damp(op.group.rotation.y, Math.sin(elapsed * 5) * 0.25, 10, delta)
        : THREE.MathUtils.damp(op.group.rotation.y, 0, 8, delta);

      const ringMat = op.highlightRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = op.hovered ? 0.95 : selected ? 0.65 : 0.0;
      ringMat.color.setHex(op.hovered ? 0xf59e0b : 0xec4899);
    }

    // 7. Flying ingredient pickup animations
    for (let i = this.flyingPickups.length - 1; i >= 0; i--) {
      const fp = this.flyingPickups[i];
      fp.progress = Math.min(1, fp.progress + delta * 3.1);
      const t = fp.progress;
      fp.mesh.position.lerpVectors(fp.startPos, fp.endPos, t);
      fp.mesh.position.y += Math.sin(t * Math.PI) * 1.35;
      fp.mesh.rotation.y = t * Math.PI * 2;
      if (t >= 1) {
        this.root.remove(fp.mesh);
        this.disposeGroup(fp.mesh);
        fp.onArrive();
        this.flyingPickups.splice(i, 1);
      }
    }

    // 8. Dustbin lid hinge
    this.dustbinLidOpen = THREE.MathUtils.damp(this.dustbinLidOpen, this.targetDustbinLidOpen, 12, delta);
    if (this.dustbinLid) {
      this.dustbinLid.rotation.x = -this.dustbinLidOpen * Math.PI * 0.62;
    }

    // 9. Gift-Wrap Exit or Dustbin Toss Animation
    if (this.deliveryMode === 'gift' && this.giftBoxMesh) {
      this.deliveryAnimTimer += delta;
      if (this.deliveryAnimTimer < 0.45) {
        const p = this.deliveryAnimTimer / 0.45;
        this.giftBoxMesh.position.set(
          STATION_X[6],
          THREE.MathUtils.lerp(3.4, 1.58, p * p),
          BELT_Z
        );
      } else {
        if (this.playerCakeMesh) this.playerCakeMesh.visible = false;
        const slideP = (this.deliveryAnimTimer - 0.45) / 1.1;
        this.giftBoxMesh.position.x = STATION_X[6] + slideP * 5.2;
        this.giftBoxMesh.position.y = 1.58 - Math.max(0, slideP - 0.5) * 0.5;
        this.giftBoxMesh.rotation.y = slideP * 0.5;
        if (slideP >= 1) {
          this.root.remove(this.giftBoxMesh);
          this.disposeGroup(this.giftBoxMesh);
          this.giftBoxMesh = null;
          this.deliveryMode = 'none';
          const fromRemote = this.remoteTriggeredDelivery;
          this.remoteTriggeredDelivery = false;
          if (fromRemote) {
            this.applyingRemoteSync = true;
            try {
              this.startNewOrder(false);
            } finally {
              this.applyingRemoteSync = false;
            }
          } else {
            this.startNewOrder(false);
          }
        }
      }
    } else if (this.deliveryMode === 'trash' && this.trashArcCake) {
      this.deliveryAnimTimer += delta;
      const p = Math.min(1, this.deliveryAnimTimer / 0.95);
      this.trashArcCake.position.x = THREE.MathUtils.lerp(STATION_X[6], 9.2, p);
      this.trashArcCake.position.z = THREE.MathUtils.lerp(BELT_Z, BELT_Z + 1.2, p);
      this.trashArcCake.position.y =
        THREE.MathUtils.lerp(1.65, 1.0, p) + Math.sin(p * Math.PI) * 1.9;
      this.trashArcCake.rotation.z = p * Math.PI * 1.4;
      this.trashArcCake.scale.setScalar(1 - p * 0.35);

      if (p >= 1) {
        this.root.remove(this.trashArcCake);
        this.disposeGroup(this.trashArcCake);
        this.trashArcCake = null;
        this.targetDustbinLidOpen = 0;
        this.deliveryMode = 'none';
        this.state.animatingDelivery = 'none';
        const fromRemote = this.remoteTriggeredDelivery;
        this.remoteTriggeredDelivery = false;
        if (fromRemote) {
          this.applyingRemoteSync = true;
          try {
            this.resetPlate();
          } finally {
            this.applyingRemoteSync = false;
          }
        } else {
          this.resetPlate();
        }
      }
    }

    // 10. Advanced countdown (only in Order Mode)
    if (!this.state.freeBake && this.state.orderTimeLeft !== null && this.deliveryMode === 'none') {
      const prevSec = Math.ceil(this.state.orderTimeLeft);
      this.state.orderTimeLeft = Math.max(0, this.state.orderTimeLeft - delta);
      const nextSec = Math.ceil(this.state.orderTimeLeft);
      if (nextSec !== prevSec) {
        if (nextSec === 0) {
          sound.error();
          this.state.mistakes += 1;
          this.state.feedback = 'Time up! Fresh bakery order!';
          this.state.feedbackType = 'error';
          this.startNewOrder(false);
        } else {
          this.onStateChange();
        }
      }
    }
  }

  public dispose() {
    this.speechBubble.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.disposeGroup(this.root);
  }
}
