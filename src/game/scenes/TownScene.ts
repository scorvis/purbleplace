import * as THREE from 'three';
import {
  buildAirfieldFacility,
  buildAirfieldWindsock,
  buildBakeryDeliveryVan,
  buildCoconutTree,
  buildDirectionalSignpost,
  buildFarmBarnAndSilo,
  buildFarmChick,
  buildFarmChicken,
  buildFarmCow,
  buildFarmCropPlot,
  buildFarmDuck,
  buildFarmEggNest,
  buildFarmHorse,
  buildFarmPond,
  buildFarmTractor,
  buildHospitalAmbulance,
  buildIceCreamTruck,
  buildLamppost,
  buildMailCart,
  buildMarketStall,
  buildOutdoorCafeSet,
  buildParkBench,
  buildParkSlide,
  buildParkSwingset,
  buildPlanterBox,
  buildPlaygroundRoundabout,
  buildPropellerPlane,
  buildPurbleCharacter,
  buildRailwaySignal,
  buildSocialGatheringHall,
  buildStreetHydrant,
  buildStylizedTree,
  buildTownBuildingBookShop,
  buildTownBuildingCakes,
  buildTownBuildingExchange,
  buildToyBeachBall,
  buildToyBlocksStack,
  buildTrainStation,
  buildVillageBus,
  buildVillageHospital,
  buildVillageHouse,
  buildVillageTrain,
  createSpeechBubbleController,
} from '../models';
import { sound } from '../sound';
import {
  createAirfieldApronTexture,
  createBakeryFacadeSignTexture,
  createCobblestoneTexture,
  createGrassTexture,
  createHouseNameplateTexture,
  createMenuBoardTexture,
  createRadialShadowTexture,
  createRoadTexture,
  createSoilLoamTexture,
  createStripedTexture,
  createTiledPlazaTexture,
  createVillageBuildingSignTexture,
} from '../textures';
import type {
  AvatarSpec,
  BuildingMode,
  FarmHudState,
  FarmItemId,
  FarmPlotHudInfo,
  VillageMapPoi,
} from '../types';

export interface BuildingTarget {
  mode: BuildingMode;
  group: THREE.Group;
  collider: THREE.Mesh;
  doorPivot: THREE.Object3D | null;
  doorstepWorld: THREE.Vector3;
  insideWorld: THREE.Vector3;
  targetScale: number;
  doorOpen: number;
  targetDoorOpen: number;
}

interface VillageWalker {
  name: string;
  accentHex: string;
  group: THREE.Group;
  waypoints: [number, number][];
  wpIdx: number;
  pauseTimer: number;
  walkPhase: number;
  speed: number;
}

interface RingVehicleRig {
  group: THREE.Group;
  radius: number;
  angle: number;
  speed: number;
}

interface PlaneRig {
  group: THREE.Group;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  alt: number;
  angle: number;
  speed: number;
}

interface SolidCircle {
  x: number;
  z: number;
  r: number;
}

interface SolidBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface FarmPlotRuntime {
  id: FarmItemId;
  label: string;
  x: number;
  z: number;
  stock: number;
  maxStock: number;
  growthProgress: number;
  growthSeconds: number;
  farmPrice: number;
  marketPrice: number;
  units: THREE.Object3D[];
  sprouts: THREE.Object3D[];
  collider: THREE.Mesh;
}

const _moveVec = new THREE.Vector3();

export const FARM_MARKET_PRICES: Record<FarmItemId, { label: string; farmPrice: number; marketPrice: number }> = {
  corn: { label: 'Sweet Corn', farmPrice: 4, marketPrice: 10 },
  wheat: { label: 'Golden Wheat', farmPrice: 3, marketPrice: 8 },
  carrots: { label: 'Fresh Carrots', farmPrice: 3, marketPrice: 9 },
  onions: { label: 'Garden Onions', farmPrice: 4, marketPrice: 10 },
  coconuts: { label: 'Island Coconuts', farmPrice: 6, marketPrice: 15 },
  eggs: { label: 'Farm Eggs', farmPrice: 3, marketPrice: 9 },
  pumpkins: { label: 'Harvest Pumpkins', farmPrice: 5, marketPrice: 13 },
  tomatoes: { label: 'Vine Tomatoes', farmPrice: 4, marketPrice: 10 },
};

export class TownScene {
  public readonly root = new THREE.Group();
  public readonly buildings: BuildingTarget[] = [];
  public readonly mapPois: VillageMapPoi[] = [];

  private plazaFloor!: THREE.Mesh;
  private meadowFloor!: THREE.Mesh;
  private clouds: THREE.Group[] = [];
  private walkers: VillageWalker[] = [];
  private ringVehicles: RingVehicleRig[] = [];
  private planes: PlaneRig[] = [];
  private mailCart: THREE.Group | null = null;
  private mailCartProgress = 0;
  private trainGroup: THREE.Group | null = null;
  private trainX = -78;
  private roundaboutSpinner: THREE.Object3D | null = null;
  private swingPivotA: THREE.Object3D | null = null;
  private swingPivotB: THREE.Object3D | null = null;
  private windsockPivot: THREE.Object3D | null = null;
  private toyBalls: { mesh: THREE.Group; baseY: number; phase: number }[] = [];
  private cows: { group: THREE.Group; phase: number }[] = [];
  private horses: { group: THREE.Group; phase: number }[] = [];
  private ducks: { group: THREE.Group; cx: number; cz: number; phase: number }[] = [];
  private chickens: { group: THREE.Group; homeX: number; homeZ: number; phase: number }[] = [];
  private farmPlots: FarmPlotRuntime[] = [];
  private hoveredFarmPlotId: FarmItemId | null = null;
  private farmNotice = '';
  private farmNoticeTimer = 0;
  private wasInFarmZone = false;

  private sfxRoadTimer = 2.0;
  private sfxTrainTimer = 2.5;
  private sfxPlaneTimer = 3.5;
  private sfxFarmTimer = 3.0;

  private outdoorBubble = createSpeechBubbleController(3.15, 1.2);
  private outdoorBubbleTimer = 0;
  private outdoorChatIdx = 0;
  private activeOutdoorSpeaker: VillageWalker | null = null;

  private solidCircles: SolidCircle[] = [];
  private solidBoxes: SolidBox[] = [];

  // Avatar & Walking State
  private avatarGroup: THREE.Group | null = null;
  private avatarHolder = new THREE.Group();
  private walkTarget: THREE.Vector3 | null = null;
  private pendingEnterAfterWalk: BuildingMode | null = null;
  private targetRing: THREE.Mesh;
  private walkPhase = 0;
  private keys = new Set<string>();

  public nearbyBuilding: BuildingMode | null = null;
  public enteringBuilding: BuildingMode | null = null;
  private enterTimer = 0;
  private onEnterRoom: (mode: BuildingMode) => void;
  private onProximityChange: () => void;

  private disposables: { dispose: () => void }[] = [];

  constructor(
    maxAnisotropy: number,
    initialAvatar: AvatarSpec,
    onEnterRoom: (mode: BuildingMode) => void,
    onProximityChange: () => void
  ) {
    this.onEnterRoom = onEnterRoom;
    this.onProximityChange = onProximityChange;

    const grassTex = createGrassTexture(maxAnisotropy);
    const cobbleTex = createCobblestoneTexture(maxAnisotropy);
    const warmTileTex = createTiledPlazaTexture(maxAnisotropy, '#ede2d0', '#d8c5a8', '#8d7b66', 6, 4);
    const hospitalTileTex = createTiledPlazaTexture(maxAnisotropy, '#e2e8f0', '#cbd5e1', '#64748b', 6, 3);
    const parkTileTex = createTiledPlazaTexture(maxAnisotropy, '#fef3c7', '#fde68a', '#b45309', 6, 3);
    const soilTex = createSoilLoamTexture(maxAnisotropy);
    const apronTex = createAirfieldApronTexture(maxAnisotropy);
    const roadTex = createRoadTexture(maxAnisotropy);
    const menuTex = createMenuBoardTexture(maxAnisotropy);
    const facadeSignTex = createBakeryFacadeSignTexture(maxAnisotropy);
    const bookShopSignTex = createVillageBuildingSignTexture(
      'PAGE & LEAF',
      'COZY VILLAGE BOOKSHOP',
      '#064e3b',
      '#fbbf24',
      '#fffbeb',
      '#a7f3d0',
      maxAnisotropy
    );
    const hospitalSignTex = createVillageBuildingSignTexture(
      'PURBLE HOSPITAL',
      '24H CLINIC & CARE CENTER',
      '#ffffff',
      '#0284c7',
      '#0f172a',
      '#e11d48',
      maxAnisotropy
    );
    const socialSignTex = createVillageBuildingSignTexture(
      'SOCIAL SQUARE',
      'FESTIVALS · MUSIC · TEA',
      '#78350f',
      '#facc15',
      '#fffbeb',
      '#fde68a',
      maxAnisotropy
    );
    const stationSignTex = createVillageBuildingSignTexture(
      'PURBLE STATION',
      'VALLEY EXPRESS RAILWAY',
      '#1e293b',
      '#f59e0b',
      '#fffbeb',
      '#93c5fd',
      maxAnisotropy
    );
    const exchangeSignTex = createVillageBuildingSignTexture(
      'CITY EXCHANGE',
      'FARM MARKET · COIN MINT · TRADE',
      '#0f172a',
      '#fbbf24',
      '#fffbeb',
      '#fde68a',
      maxAnisotropy
    );
    const cakesAwningTex = createStripedTexture(maxAnisotropy, '#ec4899', '#fff7ed', 8, 2);
    const bookAwningTex = createStripedTexture(maxAnisotropy, '#059669', '#fef3c7', 8, 2);
    const exchangeAwningTex = createStripedTexture(maxAnisotropy, '#1e293b', '#fbbf24', 8, 2);
    const shadowTex = createRadialShadowTexture();
    this.disposables.push(
      grassTex,
      cobbleTex,
      warmTileTex,
      hospitalTileTex,
      parkTileTex,
      soilTex,
      apronTex,
      roadTex,
      menuTex,
      facadeSignTex,
      bookShopSignTex,
      hospitalSignTex,
      socialSignTex,
      stationSignTex,
      exchangeSignTex,
      cakesAwningTex,
      bookAwningTex,
      exchangeAwningTex,
      shadowTex
    );

    const addTownShadow = (x: number, z: number, radius: number) => {
      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(radius * 2, radius * 2),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.7,
        })
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(x, 0.015, z);
      this.root.add(sh);
    };

    // Wide rolling outdoor meadow (varied lush grass)
    const meadow = new THREE.Mesh(
      new THREE.CircleGeometry(155, 64),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0.0 })
    );
    meadow.rotation.x = -Math.PI / 2;
    meadow.position.y = -0.04;
    meadow.receiveShadow = true;
    meadow.layers.set(1);
    meadow.userData.walkSurface = true;
    this.meadowFloor = meadow;
    this.root.add(meadow);

    // Distinct District Ground Textures (Tiled Courtyards, Farm Soil Loam, Airfield Apron)
    const addDistrictGround = (
      w: number,
      d: number,
      x: number,
      y: number,
      z: number,
      tex: THREE.Texture,
      roughness = 0.78
    ) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshStandardMaterial({ map: tex, roughness, metalness: 0.03 })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      this.root.add(mesh);
    };

    // Dark plowed loam soil field across Purble Valley Farm
    addDistrictGround(35, 29, -56.5, -0.018, 14.5, soilTex, 0.94);
    // Cool slate-tiled Hospital courtyard
    addDistrictGround(11.5, 10.5, 21.8, -0.014, -19.8, hospitalTileTex, 0.68);
    // Golden sandstone tiled Children's Park play deck
    addDistrictGround(13.8, 12.6, 21.0, -0.015, 20.6, parkTileTex, 0.72);
    // Concrete Airfield apron pad
    addDistrictGround(11.5, 9.5, -23.5, -0.012, -20.5, apronTex, 0.8);
    // Warm terracotta tiled Market Corner & Station Forecourt
    addDistrictGround(10.0, 9.8, -13.4, -0.012, 11.0, warmTileTex, 0.74);
    addDistrictGround(14.5, 6.2, 0, -0.012, -47.6, hospitalTileTex, 0.72);

    // Paved Village Road Network: Inner Ring, Outer Boulevard Ring, N-S Ave & E-W Blvd
    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.86, metalness: 0.02 });
    const innerRingRoad = new THREE.Mesh(new THREE.RingGeometry(21.4, 25.0, 72), roadMat);
    innerRingRoad.rotation.x = -Math.PI / 2;
    innerRingRoad.position.y = -0.006;
    innerRingRoad.receiveShadow = true;
    this.root.add(innerRingRoad);

    const outerRingRoad = new THREE.Mesh(new THREE.RingGeometry(35.6, 39.2, 72), roadMat);
    outerRingRoad.rotation.x = -Math.PI / 2;
    outerRingRoad.position.y = -0.007;
    outerRingRoad.receiveShadow = true;
    this.root.add(outerRingRoad);

    const northSouthAve = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 114), roadMat);
    northSouthAve.rotation.x = -Math.PI / 2;
    northSouthAve.position.set(0, -0.005, 0);
    northSouthAve.receiveShadow = true;
    this.root.add(northSouthAve);

    const eastWestBlvd = new THREE.Mesh(new THREE.PlaneGeometry(138, 3.6), roadMat);
    eastWestBlvd.rotation.x = -Math.PI / 2;
    eastWestBlvd.position.set(0, -0.004, 0);
    eastWestBlvd.receiveShadow = true;
    this.root.add(eastWestBlvd);

    // Dirt Farm Lane branching south-west from the West Boulevard to the Countryside Farm
    const farmLaneMat = new THREE.MeshStandardMaterial({ color: 0xb68d5c, roughness: 0.94 });
    const farmLane = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 28), farmLaneMat);
    farmLane.rotation.x = -Math.PI / 2;
    farmLane.position.set(-51.5, -0.003, 14.0);
    farmLane.receiveShadow = true;
    this.root.add(farmLane);

    // Crisp white pedestrian crosswalk stripes at the 4 plaza avenue entrances
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    const crosswalkSpots: [number, number, boolean][] = [
      [0, 15.8, false],
      [0, -15.8, false],
      [15.8, 0, true],
      [-15.8, 0, true],
    ];
    crosswalkSpots.forEach(([cx, cz, rotated]) => {
      for (let s = -2; s <= 2; s++) {
        const stripe = new THREE.Mesh(
          new THREE.PlaneGeometry(rotated ? 1.15 : 0.36, rotated ? 0.36 : 1.15),
          stripeMat
        );
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(cx + (rotated ? 0 : s * 0.62), 0.006, cz + (rotated ? s * 0.62 : 0));
        this.root.add(stripe);
      }
    });

    // Spacious Cobblestone Plaza + Outer Terracotta Tiled Promenade Ring
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(15.2, 15.6, 0.14, 56),
      new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.85, metalness: 0.02 })
    );
    plaza.position.y = 0.03;
    plaza.receiveShadow = true;
    plaza.layers.set(1);
    plaza.userData.walkSurface = true;
    this.plazaFloor = plaza;
    this.root.add(plaza);

    const outerTileRing = new THREE.Mesh(
      new THREE.RingGeometry(11.6, 15.05, 56),
      new THREE.MeshStandardMaterial({ map: warmTileTex, roughness: 0.72, metalness: 0.04 })
    );
    outerTileRing.rotation.x = -Math.PI / 2;
    outerTileRing.position.y = 0.104;
    outerTileRing.receiveShadow = true;
    this.root.add(outerTileRing);

    // 3D Avatar Choosing Welcome Dais at south entrance (z = 8.4)
    const daisGroup = new THREE.Group();
    daisGroup.position.set(0, 0.1, 8.4);
    const daisBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.85, 0.24, 28),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.08 })
    );
    daisBase.position.y = 0.12;
    daisBase.receiveShadow = true;
    daisBase.castShadow = true;
    daisGroup.add(daisBase);

    const daisTrim = new THREE.Mesh(
      new THREE.TorusGeometry(1.56, 0.06, 10, 32),
      new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 0.82 })
    );
    daisTrim.rotation.x = Math.PI / 2;
    daisTrim.position.y = 0.24;
    daisGroup.add(daisTrim);
    this.root.add(daisGroup);

    // Central cobblestone fountain centerpiece
    const fountainGroup = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.75 });
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x56cfe1,
      roughness: 0.12,
      metalness: 0.05,
      clearcoat: 0.8,
    });
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.8, 0.45, 24), stoneMat);
    rim.position.y = 0.32;
    rim.castShadow = true;
    rim.receiveShadow = true;
    fountainGroup.add(rim);

    const water = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.38, 24), waterMat);
    water.position.y = 0.38;
    fountainGroup.add(water);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.15, 16), stoneMat);
    spire.position.y = 0.82;
    spire.castShadow = true;
    fountainGroup.add(spire);

    const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.22, 0.28, 18), stoneMat);
    topBowl.position.y = 1.42;
    topBowl.castShadow = true;
    fountainGroup.add(topBowl);
    this.root.add(fountainGroup);
    this.solidCircles.push({ x: 0, z: 0, r: 2.0 });

    // -------------------------------------------------------------------------
    // Enterable Buildings: Comfy Cakes Bakery & Cozy Book Shop
    // -------------------------------------------------------------------------
    const buildingDefs: {
      mode: BuildingMode;
      label: string;
      kind: VillageMapPoi['kind'];
      pos: [number, number, number];
      rotY: number;
      builder: () => THREE.Group;
      accent: number;
      colorHex: string;
      localDoorstep: THREE.Vector3;
      localInside: THREE.Vector3;
      collisionR: number;
    }[] = [
      {
        mode: 'cakes',
        label: 'Comfy Cakes Bakery',
        kind: 'bakery',
        pos: [-9.0, 0.1, -2.8],
        rotY: 0.45,
        builder: () => buildTownBuildingCakes(cakesAwningTex, facadeSignTex),
        accent: 0xec4899,
        colorHex: '#ec4899',
        localDoorstep: new THREE.Vector3(0, 0, 3.65),
        localInside: new THREE.Vector3(0, 0, 1.55),
        collisionR: 2.85,
      },
      {
        mode: 'bookshop',
        label: 'Page & Leaf Book Shop',
        kind: 'bookshop',
        pos: [9.0, 0.1, -2.8],
        rotY: -0.45,
        builder: () => buildTownBuildingBookShop(bookAwningTex, bookShopSignTex),
        accent: 0x059669,
        colorHex: '#059669',
        localDoorstep: new THREE.Vector3(0, 0, 2.85),
        localInside: new THREE.Vector3(0, 0, 1.15),
        collisionR: 2.6,
      },
      {
        mode: 'exchange',
        label: 'Purble City Exchange',
        kind: 'exchange',
        pos: [10.6, 0.1, 7.8],
        rotY: -2.2,
        builder: () => buildTownBuildingExchange(exchangeAwningTex, exchangeSignTex),
        accent: 0xf59e0b,
        colorHex: '#d97706',
        localDoorstep: new THREE.Vector3(0, 0, 3.0),
        localInside: new THREE.Vector3(0, 0, 1.15),
        collisionR: 2.75,
      },
    ];

    buildingDefs.forEach((def) => {
      const bGroup = def.builder();
      bGroup.position.set(def.pos[0], def.pos[1], def.pos[2]);
      bGroup.rotation.y = def.rotY;
      bGroup.updateMatrixWorld(true);

      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(6.6, 6.6),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.48,
        })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = 0.02;
      bGroup.add(shadowPlane);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.85, 3.1, 36),
        new THREE.MeshBasicMaterial({
          color: def.accent,
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      ring.name = 'hoverRing';
      bGroup.add(ring);

      const collider = new THREE.Mesh(
        new THREE.BoxGeometry(5.0, 5.8, 5.0),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      collider.position.y = 2.8;
      collider.layers.set(1);
      collider.userData.buildingMode = def.mode;
      bGroup.add(collider);

      const doorstepWorld = def.localDoorstep.clone().applyMatrix4(bGroup.matrixWorld);
      doorstepWorld.y = 0.1;
      const insideWorld = def.localInside.clone().applyMatrix4(bGroup.matrixWorld);
      insideWorld.y = 0.1;

      this.root.add(bGroup);
      this.solidCircles.push({ x: def.pos[0], z: def.pos[2], r: def.collisionR });
      this.mapPois.push({
        id: def.mode,
        name: def.label,
        kind: def.kind,
        x: def.pos[0],
        z: def.pos[2],
        color: def.colorHex,
      });
      this.buildings.push({
        mode: def.mode,
        group: bGroup,
        collider,
        doorPivot: bGroup.getObjectByName('doorPivot') ?? null,
        doorstepWorld,
        insideWorld,
        targetScale: 1,
        doorOpen: 0,
        targetDoorOpen: 0,
      });
    });

    // Walk destination ring indicator on ground
    this.targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.42, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.position.y = 0.13;
    this.targetRing.visible = false;
    this.root.add(this.targetRing);

    // Avatar holder starts on the Welcome Dais
    this.avatarHolder.position.set(0, 0.34, 8.4);
    this.avatarHolder.rotation.y = 0;
    this.root.add(this.avatarHolder);
    this.setAvatar(initialAvatar);

    // -------------------------------------------------------------------------
    // Bakery Exterior Patio: 2 Outdoor Café Sets & Sidewalk Chalkboard
    // -------------------------------------------------------------------------
    const outdoorCafe1 = buildOutdoorCafeSet(0xec4899, 0xf472b6);
    outdoorCafe1.position.set(-12.4, 0.1, 1.3);
    outdoorCafe1.rotation.y = 0.35;
    this.root.add(outdoorCafe1);
    this.solidCircles.push({ x: -12.4, z: 1.3, r: 1.35 });

    const outdoorCafe2 = buildOutdoorCafeSet(0x38bdf8, 0x34d399);
    outdoorCafe2.position.set(-8.6, 0.1, 3.6);
    outdoorCafe2.rotation.y = -0.25;
    this.root.add(outdoorCafe2);
    this.solidCircles.push({ x: -8.6, z: 3.6, r: 1.35 });

    const boardGroup = new THREE.Group();
    boardGroup.position.set(-5.3, 0.1, 0.6);
    boardGroup.rotation.y = 0.55;
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x6f4328, roughness: 0.65 });
    const menuMat = new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.8 });
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.18, 0.08), frameMat);
    legA.position.set(0, 0.58, 0.14);
    legA.rotation.x = -0.18;
    boardGroup.add(legA);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.96), menuMat);
    face.position.set(0, 0.62, 0.19);
    face.rotation.x = -0.18;
    boardGroup.add(face);
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.18, 0.08), frameMat);
    legB.position.set(0, 0.58, -0.14);
    legB.rotation.x = 0.18;
    boardGroup.add(legB);
    this.root.add(boardGroup);
    this.solidCircles.push({ x: -5.3, z: 0.6, r: 0.55 });

    // -------------------------------------------------------------------------
    // Developed Village Landmarks: Social Gathering Square, Hospital, Train Station, Airfield, Park & Market
    // -------------------------------------------------------------------------
    // 1. Social Gathering Square (North Plaza)
    const socialHall = buildSocialGatheringHall(socialSignTex);
    socialHall.position.set(0, 0.04, -10.8);
    this.root.add(socialHall);
    this.solidCircles.push({ x: -1.75, z: -10.6, r: 1.4 });
    this.solidCircles.push({ x: 1.75, z: -10.6, r: 1.4 });
    this.mapPois.push({
      id: 'social',
      name: 'Social Gathering Square',
      kind: 'social',
      x: 0,
      z: -10.8,
      color: '#d97706',
    });

    // 2. Village Hospital (NE Developed Block, cleanly between Inner & Outer Ring Roads)
    const hospital = buildVillageHospital(hospitalSignTex);
    hospital.position.set(21.8, 0.04, -19.8);
    hospital.rotation.y = -0.78;
    this.root.add(hospital);
    addTownShadow(21.8, -19.8, 4.2);
    this.solidCircles.push({ x: 21.8, z: -19.8, r: 3.85 });
    this.mapPois.push({
      id: 'hospital',
      name: 'Purble Hospital',
      kind: 'hospital',
      x: 21.8,
      z: -19.8,
      color: '#e11d48',
    });

    const ambulance = buildHospitalAmbulance();
    ambulance.position.set(26.2, 0.02, -16.6);
    ambulance.rotation.y = -0.82;
    this.root.add(ambulance);
    addTownShadow(26.2, -16.6, 1.8);
    this.solidCircles.push({ x: 26.2, z: -16.6, r: 1.7 });

    // 3. Airfield Hangar, Control Tower, Runway & 2 Overhead Flights (NW Developed Block)
    const airfield = buildAirfieldFacility();
    airfield.position.set(-23.5, 0.02, -20.5);
    airfield.rotation.y = 0.65;
    this.root.add(airfield);
    addTownShadow(-23.5, -20.5, 4.2);
    this.solidCircles.push({ x: -23.5, z: -20.5, r: 4.2 });
    this.mapPois.push({
      id: 'airfield',
      name: 'Village Airfield',
      kind: 'airfield',
      x: -23.5,
      z: -20.5,
      color: '#0284c7',
    });

    const windsock = buildAirfieldWindsock();
    windsock.position.set(-16.2, 0.02, -22.0);
    this.windsockPivot = windsock.getObjectByName('windsockPivot') ?? null;
    this.root.add(windsock);
    this.solidCircles.push({ x: -16.2, z: -22.0, r: 0.45 });

    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(13.5, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
    );
    runway.rotation.x = -Math.PI / 2;
    runway.rotation.z = -0.65;
    runway.position.set(-21.2, -0.002, -16.8);
    this.root.add(runway);

    // 2 Flying Propeller Planes circling the Village Sky
    const plane1 = buildPropellerPlane(0xf43f5e);
    this.root.add(plane1);
    this.planes.push({ group: plane1, cx: 0, cz: 0, rx: 42, rz: 32, alt: 17.5, angle: 0.2, speed: 0.22 });

    const plane2 = buildPropellerPlane(0x38bdf8);
    this.root.add(plane2);
    this.planes.push({ group: plane2, cx: -10, cz: -8, rx: 32, rz: 24, alt: 21.5, angle: 3.4, speed: -0.18 });

    // 4. Scenic North Railway Track & Purble Central Train Station (z = -44.0)
    const railBed = new THREE.Mesh(
      new THREE.BoxGeometry(164, 0.14, 2.8),
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92 })
    );
    railBed.position.set(0, 0.04, -44.0);
    this.root.add(railBed);

    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.85 });
    for (const rz of [-44.65, -43.35]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(164, 0.1, 0.14), railMat);
      rail.position.set(0, 0.14, rz);
      this.root.add(rail);
    }

    const tieGeo = new THREE.BoxGeometry(0.32, 0.08, 2.2);
    const tieMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    const tieCount = 82;
    const tieInst = new THREE.InstancedMesh(tieGeo, tieMat, tieCount);
    const tieDummy = new THREE.Object3D();
    for (let i = 0; i < tieCount; i++) {
      tieDummy.position.set(-81 + i * 2.0, 0.1, -44.0);
      tieDummy.updateMatrix();
      tieInst.setMatrixAt(i, tieDummy.matrix);
    }
    tieInst.instanceMatrix.needsUpdate = true;
    this.root.add(tieInst);

    for (const rx of [-3.2, 3.2]) {
      const sig = buildRailwaySignal();
      sig.position.set(rx, 0.02, -41.6);
      if (rx > 0) sig.rotation.y = Math.PI;
      this.root.add(sig);
      this.solidCircles.push({ x: rx, z: -41.6, r: 0.45 });
    }

    const station = buildTrainStation(stationSignTex);
    station.position.set(0, 0.04, -47.6);
    this.root.add(station);
    addTownShadow(0, -47.6, 5.2);
    this.solidBoxes.push({ minX: -5.9, maxX: 5.9, minZ: -49.7, maxZ: -45.5 });
    this.mapPois.push({
      id: 'station',
      name: 'Train Station',
      kind: 'station',
      x: 0,
      z: -47.6,
      color: '#dc2626',
    });

    this.trainGroup = buildVillageTrain();
    this.trainGroup.position.set(this.trainX, 0.12, -44.0);
    this.root.add(this.trainGroup);

    // Plaza Directional Signposts, Flower Planters & Street Hydrants for richer City Detailing
    for (const [sx, sz, ry] of [
      [-2.8, 3.4, 0.2],
      [14.2, -3.4, -0.4],
    ] as const) {
      const sign = buildDirectionalSignpost();
      sign.position.set(sx, 0.1, sz);
      sign.rotation.y = ry;
      this.root.add(sign);
      addTownShadow(sx, sz, 0.65);
      this.solidCircles.push({ x: sx, z: sz, r: 0.45 });
    }

    for (const [px, pz, ry, col] of [
      [-6.8, -5.6, 0.4, 0xec4899],
      [6.8, -5.6, -0.4, 0x10b981],
      [8.2, 10.2, -2.2, 0xf59e0b],
      [-5.6, -12.6, 0.2, 0xf43f5e],
      [5.6, -12.6, -0.2, 0x38bdf8],
    ] as const) {
      const planter = buildPlanterBox(col);
      planter.position.set(px, 0.1, pz);
      planter.rotation.y = ry;
      this.root.add(planter);
      this.solidCircles.push({ x: px, z: pz, r: 0.72 });
    }

    for (const [hx, hz] of [
      [2.6, 17.8],
      [-17.8, 2.6],
      [17.8, -2.6],
    ] as const) {
      const hyd = buildStreetHydrant();
      hyd.position.set(hx, 0.02, hz);
      this.root.add(hyd);
      this.solidCircles.push({ x: hx, z: hz, r: 0.4 });
    }

    // 5. Village Market Corner (3 Stalls in SW Inner Plaza Grass, inside r = 20)
    const stallSpecs: [number, number, number, number, 'fruit' | 'flowers' | 'toys'][] = [
      [-13.8, 11.4, 0.68, 0xf43f5e, 'fruit'],
      [-16.2, 7.6, 1.05, 0xa855f7, 'flowers'],
      [-10.6, 14.2, 0.34, 0x0284c7, 'toys'],
    ];
    stallSpecs.forEach(([sx, sz, ry, col, goods]) => {
      const stall = buildMarketStall(col, goods);
      stall.position.set(sx, 0.02, sz);
      stall.rotation.y = ry;
      this.root.add(stall);
      addTownShadow(sx, sz, 1.8);
      this.solidCircles.push({ x: sx, z: sz, r: 1.5 });
    });
    this.mapPois.push({
      id: 'market',
      name: 'Village Market',
      kind: 'market',
      x: -13.6,
      z: 11.2,
      color: '#a855f7',
    });

    // 6. Big Children's Park & Playground (SE Developed Block, between Inner & Outer Rings)
    const roundabout = buildPlaygroundRoundabout();
    roundabout.position.set(20.2, 0.02, 19.6);
    this.roundaboutSpinner = roundabout.getObjectByName('spinnerDeck') ?? null;
    this.root.add(roundabout);
    addTownShadow(20.2, 19.6, 2.1);
    this.solidCircles.push({ x: 20.2, z: 19.6, r: 1.9 });

    const swingset = buildParkSwingset();
    swingset.position.set(24.5, 0.02, 18.8);
    swingset.rotation.y = -0.5;
    this.swingPivotA = swingset.getObjectByName('swingPivotA') ?? null;
    this.swingPivotB = swingset.getObjectByName('swingPivotB') ?? null;
    this.root.add(swingset);
    addTownShadow(24.5, 18.8, 2.0);
    this.solidCircles.push({ x: 24.5, z: 18.8, r: 1.75 });

    const slide = buildParkSlide();
    slide.position.set(17.6, 0.02, 23.0);
    slide.rotation.y = 0.6;
    this.root.add(slide);
    addTownShadow(17.6, 23.0, 1.7);
    this.solidCircles.push({ x: 17.6, z: 23.0, r: 1.45 });

    const benchConfigs: [number, number, number][] = [
      [17.4, 17.6, -0.75],
      [23.8, 23.8, -2.3],
      [-4.6, 6.2, 0.42],
      [4.6, 6.2, -0.42],
      [-3.4, -7.2, 0.2],
      [3.4, -7.2, -0.2],
    ];
    benchConfigs.forEach(([bx, bz, ry]) => {
      const bench = buildParkBench();
      bench.position.set(bx, 0.04, bz);
      bench.rotation.y = ry;
      this.root.add(bench);
      addTownShadow(bx, bz, 1.15);
      this.solidCircles.push({ x: bx, z: bz, r: 0.95 });
    });
    this.mapPois.push({
      id: 'park',
      name: "Children's Park",
      kind: 'park',
      x: 21.0,
      z: 20.6,
      color: '#16a34a',
    });

    // -------------------------------------------------------------------------
    // Extended Countryside Farming Area (Clear, No Hill Overlap, Live Growing Crops & Animals)
    // -------------------------------------------------------------------------
    const barn = buildFarmBarnAndSilo();
    barn.position.set(-55.5, 0.02, 14.8);
    barn.rotation.y = 0.42;
    this.root.add(barn);
    addTownShadow(-55.5, 14.8, 4.4);
    this.solidCircles.push({ x: -55.5, z: 14.8, r: 4.4 });
    this.mapPois.push({
      id: 'farm',
      name: 'Purble Valley Farm',
      kind: 'farm',
      x: -55.5,
      z: 14.8,
      color: '#b45309',
    });

    const farmerHousePlate = createHouseNameplateTexture("Farmer Joe's House", maxAnisotropy);
    this.disposables.push(farmerHousePlate);
    const farmhouse = buildVillageHouse(0xfef3c7, 0x991b1b, farmerHousePlate);
    farmhouse.position.set(-46.5, 0.02, 26.2);
    farmhouse.rotation.y = 2.1;
    this.root.add(farmhouse);
    addTownShadow(-46.5, 26.2, 2.6);
    this.solidCircles.push({ x: -46.5, z: 26.2, r: 2.35 });
    this.mapPois.push({
      id: 'farmhouse',
      name: "Farmer Joe's House",
      kind: 'house',
      x: -46.5,
      z: 26.2,
      color: '#ca8a04',
    });

    const registerPlotStation = (
      id: FarmItemId,
      x: number,
      z: number,
      w: number,
      h: number,
      d: number,
      maxStock: number,
      growthSeconds: number,
      initialStock: number,
      units: THREE.Object3D[],
      sprouts: THREE.Object3D[] = []
    ) => {
      const meta = FARM_MARKET_PRICES[id];
      const collider = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      collider.position.set(x, h / 2, z);
      collider.layers.set(1);
      collider.userData.farmPlotId = id;
      collider.userData.hoverLabel = `${meta.label} · Click or Press F`;
      this.root.add(collider);
      units.forEach((u, idx) => {
        u.visible = idx < initialStock;
      });
      this.farmPlots.push({
        id,
        label: meta.label,
        x,
        z,
        stock: initialStock,
        maxStock,
        growthProgress: initialStock < maxStock ? 0.35 : 0,
        growthSeconds,
        farmPrice: meta.farmPrice,
        marketPrice: meta.marketPrice,
        units,
        sprouts,
        collider,
      });
    };

    const collectUnits = (obj: THREE.Object3D): THREE.Object3D[] => {
      const list: THREE.Object3D[] = [];
      obj.traverse((ch) => {
        if (ch.name === 'cropUnit') list.push(ch);
      });
      return list;
    };

    const cropConfigs: {
      id: FarmItemId;
      kind: 'corn' | 'wheat' | 'carrots' | 'onions' | 'pumpkins' | 'tomatoes';
      x: number;
      z: number;
      maxStock: number;
      growthSeconds: number;
      initialStock: number;
    }[] = [
      { id: 'corn', kind: 'corn', x: -45.8, z: 5.8, maxStock: 6, growthSeconds: 11, initialStock: 4 },
      { id: 'onions', kind: 'onions', x: -45.8, z: 10.4, maxStock: 6, growthSeconds: 12, initialStock: 0 },
      { id: 'wheat', kind: 'wheat', x: -56.6, z: 5.8, maxStock: 8, growthSeconds: 9, initialStock: 6 },
      { id: 'carrots', kind: 'carrots', x: -62.4, z: 5.8, maxStock: 7, growthSeconds: 10, initialStock: 5 },
      { id: 'pumpkins', kind: 'pumpkins', x: -54.5, z: 23.2, maxStock: 4, growthSeconds: 14, initialStock: 3 },
      { id: 'tomatoes', kind: 'tomatoes', x: -60.6, z: 23.2, maxStock: 6, growthSeconds: 11, initialStock: 4 },
    ];
    cropConfigs.forEach((cfg) => {
      const plot = buildFarmCropPlot(cfg.kind, cfg.maxStock);
      plot.position.set(cfg.x, 0.02, cfg.z);
      this.root.add(plot);
      addTownShadow(cfg.x, cfg.z, 2.5);
      this.solidBoxes.push({
        minX: cfg.x - 2.35,
        maxX: cfg.x + 2.35,
        minZ: cfg.z - 1.75,
        maxZ: cfg.z + 1.75,
      });
      const units = collectUnits(plot);
      const sprout = plot.getObjectByName('growSprout');
      registerPlotStation(
        cfg.id,
        cfg.x,
        cfg.z,
        4.6,
        2.0,
        3.4,
        cfg.maxStock,
        cfg.growthSeconds,
        cfg.initialStock,
        units,
        sprout ? [sprout] : []
      );
    });

    // Coconut Palm Grove (3 Coconut Trees forming the live Coconut station)
    const cocoUnits: THREE.Object3D[] = [];
    [
      [-68.2, 5.6, 0.2],
      [-70.6, 8.2, -0.4],
      [-67.4, 9.8, 0.6],
    ].forEach(([tx, tz, ry]) => {
      const palm = buildCoconutTree();
      palm.position.set(tx, 0.02, tz);
      palm.rotation.y = ry;
      this.root.add(palm);
      addTownShadow(tx, tz, 1.4);
      this.solidCircles.push({ x: tx, z: tz, r: 0.75 });
      cocoUnits.push(...collectUnits(palm));
    });
    registerPlotStation('coconuts', -68.6, 7.8, 4.4, 4.6, 4.8, 5, 13, 3, cocoUnits);

    // Chicken Coop & Live Replenishing Egg Nest
    const eggNest = buildFarmEggNest();
    eggNest.position.set(-45.6, 0.02, 20.0);
    eggNest.rotation.y = -0.35;
    this.root.add(eggNest);
    addTownShadow(-45.6, 20.0, 1.6);
    this.solidCircles.push({ x: -45.6, z: 20.0, r: 1.5 });
    registerPlotStation('eggs', -45.6, 20.0, 2.8, 2.2, 2.8, 8, 9, 5, collectUnits(eggNest));

    const tractor = buildFarmTractor();
    tractor.position.set(-51.6, 0.02, 18.8);
    tractor.rotation.y = -0.55;
    this.root.add(tractor);
    addTownShadow(-51.6, 18.8, 1.5);
    this.solidCircles.push({ x: -51.6, z: 18.8, r: 1.45 });

    // Grazing Spotted Cows in clear west pasture
    [
      [-64.5, 12.6, 0.6],
      [-66.4, 16.4, -0.4],
    ].forEach(([cx, cz, ry], idx) => {
      const cow = buildFarmCow();
      cow.position.set(cx, 0.02, cz);
      cow.rotation.y = ry;
      this.root.add(cow);
      addTownShadow(cx, cz, 1.1);
      this.solidCircles.push({ x: cx, z: cz, r: 0.95 });
      this.cows.push({ group: cow, phase: idx * 1.9 });
    });

    // Fenced Horse Paddock (North of West Boulevard) with 2 Horses
    const paddockFenceMat = new THREE.MeshStandardMaterial({ color: 0x854d27, roughness: 0.72 });
    for (const [fx, fz, fw, fd] of [
      [-62.5, -10.8, 8.8, 0.14],
      [-62.5, -4.4, 8.8, 0.14],
      [-66.9, -7.6, 0.14, 6.4],
      [-58.1, -7.6, 0.14, 6.4],
    ]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.95, fd), paddockFenceMat);
      rail.position.set(fx, 0.48, fz);
      this.root.add(rail);
    }
    this.solidBoxes.push({ minX: -67.1, maxX: -57.9, minZ: -11.0, maxZ: -4.2 });
    [
      [-64.2, -7.8, 0.65, 0x8b4513],
      [-60.6, -7.0, -0.85, 0x451a03],
    ].forEach(([hx, hz, ry, col], idx) => {
      const horse = buildFarmHorse(col);
      horse.position.set(hx, 0.02, hz);
      horse.rotation.y = ry;
      this.root.add(horse);
      addTownShadow(hx, hz, 1.15);
      this.horses.push({ group: horse, phase: idx * 1.7 });
    });

    // Farm Duck Pond & 2 Swimming/Waddling Ducks
    const pond = buildFarmPond();
    pond.position.set(-67.2, 0.02, 22.8);
    this.root.add(pond);
    this.solidCircles.push({ x: -67.2, z: 22.8, r: 2.55 });
    for (let d = 0; d < 2; d++) {
      const duck = buildFarmDuck();
      duck.position.set(-67.2 + (d === 0 ? -0.9 : 0.9), 0.1, 22.8);
      this.root.add(duck);
      this.ducks.push({ group: duck, cx: -67.2, cz: 22.8, phase: d * Math.PI });
    }

    // Pecking Farm Chickens & Tiny Chicks near the Coop
    [
      [-48.4, 16.5, 0xffffff, false],
      [-49.8, 17.6, 0xfef08a, false],
      [-47.4, 18.2, 0xfdba74, false],
      [-49.4, 15.6, 0xffffff, false],
      [-46.8, 16.8, 0xfef08a, false],
      [-48.2, 17.2, 0xfde047, true],
      [-48.9, 18.1, 0xfde047, true],
      [-47.5, 17.5, 0xfde047, true],
    ].forEach(([hx, hz, col, isChick], idx) => {
      const bird = isChick ? buildFarmChick() : buildFarmChicken(col as number);
      bird.position.set(hx as number, 0.02, hz as number);
      this.root.add(bird);
      this.chickens.push({ group: bird, homeX: hx as number, homeZ: hz as number, phase: idx * 1.4 });
    });

    // -------------------------------------------------------------------------
    // 16 Named Village Houses with 3D Door Nameplates & Ground Shadows
    // -------------------------------------------------------------------------
    const namedHouses: {
      id: string;
      name: string;
      x: number;
      z: number;
      ry: number;
      wall: number;
      roof: number;
    }[] = [
      { id: 'billie', name: "Billie's House", x: -28.5, z: -7.8, ry: 1.45, wall: 0xfecdd3, roof: 0x7c3aed },
      { id: 'milo', name: "Milo's Cottage", x: -28.5, z: 8.2, ry: 1.65, wall: 0xfde68a, roof: 0x059669 },
      { id: 'luna', name: "Luna's Villa", x: -20.8, z: 20.6, ry: 2.32, wall: 0xfef08a, roof: 0x0284c7 },
      { id: 'pip', name: "Pip's Bungalow", x: -8.6, z: 28.8, ry: Math.PI - 0.12, wall: 0xfbcfe8, roof: 0x0284c7 },
      { id: 'otto', name: "Chef Otto's", x: 8.6, z: 28.8, ry: Math.PI + 0.12, wall: 0xfef9c3, roof: 0xe11d48 },
      { id: 'clara', name: "Clara's Home", x: 28.5, z: 8.4, ry: -1.65, wall: 0xbbf7d0, roof: 0x2563eb },
      { id: 'hazel', name: "Dr. Hazel's", x: 28.5, z: -8.2, ry: -1.48, wall: 0xc7d2fe, roof: 0xe11d48 },
      { id: 'plum', name: "Mayor Plum's", x: 8.8, z: -28.8, ry: -0.12, wall: 0xdbeafe, roof: 0x059669 },
      { id: 'barnaby', name: "Barnaby's Loft", x: -8.8, z: -28.8, ry: 0.12, wall: 0xfed7aa, roof: 0x9333ea },
      { id: 'rose', name: "Grandma Rose's", x: -28.0, z: 32.0, ry: 2.4, wall: 0xe9d5ff, roof: 0xec4899 },
      { id: 'theo', name: "Theo's House", x: -12.5, z: 42.5, ry: Math.PI - 0.15, wall: 0xbae6fd, roof: 0xe11d48 },
      { id: 'olive', name: "Olive's House", x: 12.5, z: 42.5, ry: Math.PI + 0.15, wall: 0xa7f3d0, roof: 0xd97706 },
      { id: 'sunny', name: "Sunny's Home", x: 30.5, z: 31.0, ry: -2.35, wall: 0xfef08a, roof: 0x7c3aed },
      { id: 'baxter', name: "Baxter's House", x: 43.5, z: 10.5, ry: -1.55, wall: 0xc7d2fe, roof: 0x0284c7 },
      { id: 'tilly', name: "Tilly's Cottage", x: 43.5, z: -10.5, ry: -1.55, wall: 0xfecdd3, roof: 0x059669 },
      { id: 'nori', name: "Nori's House", x: -43.5, z: -10.5, ry: 1.55, wall: 0xdbeafe, roof: 0xd97706 },
    ];
    namedHouses.forEach((h) => {
      const plateTex = createHouseNameplateTexture(h.name, maxAnisotropy);
      this.disposables.push(plateTex);
      const house = buildVillageHouse(h.wall, h.roof, plateTex);
      house.position.set(h.x, 0, h.z);
      house.rotation.y = h.ry;
      this.root.add(house);
      addTownShadow(h.x, h.z, 2.6);
      this.solidCircles.push({ x: h.x, z: h.z, r: 2.4 });
      this.mapPois.push({
        id: `house-${h.id}`,
        name: h.name,
        kind: 'house',
        x: h.x,
        z: h.z,
        color: '#6366f1',
      });
    });

    // -------------------------------------------------------------------------
    // 6 Road Vehicles (Guaranteed strictly on paved Ring Roads & Boulevard!)
    // -------------------------------------------------------------------------
    const vanColors = [0xf472b6, 0x34d399, 0x38bdf8];
    vanColors.forEach((col, i) => {
      const van = buildBakeryDeliveryVan(col);
      this.root.add(van);
      this.ringVehicles.push({
        group: van,
        radius: 23.2,
        angle: (i * Math.PI * 2) / vanColors.length,
        speed: 0.2,
      });
    });

    const villageBus = buildVillageBus();
    this.root.add(villageBus);
    this.ringVehicles.push({
      group: villageBus,
      radius: 37.4,
      angle: 0.4,
      speed: -0.14,
    });

    const iceCreamTruck = buildIceCreamTruck();
    this.root.add(iceCreamTruck);
    this.ringVehicles.push({
      group: iceCreamTruck,
      radius: 37.4,
      angle: Math.PI + 0.4,
      speed: -0.14,
    });

    this.mailCart = buildMailCart();
    this.mailCart.position.set(-54, 0.02, 0.9);
    this.mailCart.rotation.y = Math.PI / 2;
    this.root.add(this.mailCart);

    // Toys in the Village Square & Children's Park
    const beachBall1 = buildToyBeachBall();
    beachBall1.position.set(4.5, 0.1, 4.6);
    this.root.add(beachBall1);
    this.toyBalls.push({ mesh: beachBall1, baseY: 0.1, phase: 0 });

    const beachBall2 = buildToyBeachBall();
    beachBall2.position.set(19.5, 0.04, 22.8);
    this.root.add(beachBall2);
    this.toyBalls.push({ mesh: beachBall2, baseY: 0.04, phase: 1.5 });

    const blocks1 = buildToyBlocksStack();
    blocks1.position.set(5.9, 0.1, 5.5);
    this.root.add(blocks1);

    const blocks2 = buildToyBlocksStack();
    blocks2.position.set(22.2, 0.04, 21.8);
    this.root.add(blocks2);

    // -------------------------------------------------------------------------
    // 18 Animated Townspeople, Park Children, Social Guests, Doctor, Farmers & Readers!
    // -------------------------------------------------------------------------
    const addWalker = (
      name: string,
      accentHex: string,
      spec: { hat: number; eyes: number; nose: number; mouth: number; outfit: number },
      scale: number,
      skinColor: number,
      waypoints: [number, number][],
      speed: number,
      isChef = false
    ) => {
      const char = buildPurbleCharacter(
        spec,
        ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
        scale,
        skinColor,
        true,
        isChef
      );
      char.position.set(waypoints[0][0], 0.1, waypoints[0][1]);
      this.root.add(char);
      this.walkers.push({
        name,
        accentHex,
        group: char,
        waypoints,
        wpIdx: 1 % waypoints.length,
        pauseTimer: Math.random() * 1.5,
        walkPhase: Math.random() * Math.PI,
        speed,
      });
    };

    addWalker('Clara', '#db2777', { hat: 0, eyes: 2, nose: 0, mouth: 0, outfit: 1 }, 0.72, 0xf43f5e, [[-10.4, 2.2], [-6.6, 1.4], [-9.2, 5.4], [-6.4, 4.6]], 1.35);
    addWalker('Chef Otto', '#7c3aed', { hat: 2, eyes: 1, nose: 1, mouth: 0, outfit: 0 }, 0.75, 0x7c3aed, [[-6.0, 1.6], [-4.2, 2.4], [-6.4, 3.2], [-5.2, 1.8]], 1.2, true);
    addWalker('Paige', '#059669', { hat: 0, eyes: 0, nose: 0, mouth: 0, outfit: 1 }, 0.72, 0x10b981, [[6.4, 1.8], [11.2, 2.2], [7.8, 4.2]], 1.25);
    addWalker('Mayor Plum', '#0284c7', { hat: 2, eyes: 0, nose: 3, mouth: 3, outfit: 2 }, 0.76, 0x2563eb, [[0, -6.2], [-4.4, -11.4], [0, -15.4], [4.4, -11.4]], 1.45);
    addWalker('Sunny', '#059669', { hat: 1, eyes: 4, nose: 4, mouth: 1, outfit: 1 }, 0.72, 0x10b981, [[-3.2, -4.0], [3.2, -4.0], [3.6, 3.6], [-3.2, 3.6]], 1.5);
    addWalker('Dr. Hazel', '#e11d48', { hat: 0, eyes: 0, nose: 2, mouth: 0, outfit: 3 }, 0.74, 0xf472b6, [[17.5, -17.2], [23.8, -14.8], [19.2, -14.5]], 1.3);
    addWalker('Vendor Rosa', '#e11d48', { hat: 3, eyes: 2, nose: 0, mouth: 0, outfit: 1 }, 0.72, 0xf472b6, [[-11.8, 10.6], [-14.2, 8.2], [-9.2, 12.6], [-11.8, 10.6]], 1.25);
    addWalker('Postman Pete', '#0284c7', { hat: 1, eyes: 0, nose: 2, mouth: 0, outfit: 2 }, 0.74, 0x38bdf8, [[-24.0, -3.2], [-4.2, -3.2], [12.5, -3.2], [24.0, -3.2]], 1.75);
    addWalker('Maestro Leo', '#ea580c', { hat: 2, eyes: 4, nose: 3, mouth: 3, outfit: 4 }, 0.74, 0xf97316, [[-4.2, -13.4], [4.2, -13.4], [5.2, -8.8], [-5.2, -8.8]], 1.38);

    // Park Kids & Parent
    addWalker('Gardener Flora', '#16a34a', { hat: 0, eyes: 1, nose: 0, mouth: 0, outfit: 1 }, 0.72, 0x34d399, [[15.8, 18.8], [22.4, 16.4], [25.6, 22.6], [19.0, 25.0]], 1.3);
    addWalker('Pipkin', '#d97706', { hat: 1, eyes: 3, nose: 0, mouth: 0, outfit: 0 }, 0.46, 0xf59e0b, [[3.6, 4.2], [6.8, 4.4], [5.4, 6.8], [2.8, 5.4]], 1.85);
    addWalker('Berry', '#ec4899', { hat: 0, eyes: 2, nose: 1, mouth: 2, outfit: 1 }, 0.44, 0xec4899, [[17.4, 20.4], [22.6, 17.6], [23.0, 21.8], [19.4, 24.4]], 1.85);
    addWalker('Tilly', '#2563eb', { hat: 0, eyes: 4, nose: 4, mouth: 2, outfit: 0 }, 0.46, 0x60a5fa, [[21.8, 22.4], [26.2, 20.6], [24.4, 16.4], [18.8, 18.0]], 1.9);
    addWalker('Bean', '#10b981', { hat: 1, eyes: 2, nose: 0, mouth: 0, outfit: 2 }, 0.45, 0x34d399, [[15.2, 21.6], [18.4, 16.2], [22.2, 24.6], [16.6, 25.2]], 1.95);
    addWalker('Mimi', '#a855f7', { hat: 3, eyes: 1, nose: 1, mouth: 0, outfit: 1 }, 0.44, 0xa855f7, [[-2.0, 15.2], [2.0, 15.2], [2.4, 20.2], [-2.0, 20.2]], 1.7);

    // Countryside Farmers
    addWalker('Farmer Joe', '#b45309', { hat: 1, eyes: 0, nose: 3, mouth: 3, outfit: 2 }, 0.78, 0xf59e0b, [[-51.8, 10.6], [-51.8, 19.4], [-58.5, 19.4], [-47.5, 16.4]], 1.35);
    addWalker('Farmer Mae', '#db2777', { hat: 0, eyes: 2, nose: 0, mouth: 0, outfit: 1 }, 0.74, 0xf43f5e, [[-45.0, 19.8], [-51.5, 15.2], [-59.0, 10.5], [-47.8, 9.8]], 1.3);

    // Social Gathering Attendees
    addWalker('Baxter', '#0d9488', { hat: 1, eyes: 0, nose: 1, mouth: 1, outfit: 2 }, 0.74, 0x14b8a6, [[-3.8, -10.8], [-3.8, -7.8], [3.8, -7.8], [3.8, -10.8]], 1.35);

    this.outdoorBubble.sprite.position.set(-8.2, 2.2, 2.2);
    this.root.add(this.outdoorBubble.sprite);

    // Natural perimeter: Rolling hills & tree groves (west hills pushed out to x = -96 so Farm is unobstructed)
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x7bc968, roughness: 0.9 });
    const hillConfigs = [
      [-64, -56, 15.0, 5.2],
      [64, -56, 16.0, 5.5],
      [0, -68, 18.0, 6.0],
      [-96, 14, 15.0, 5.0],
      [-90, -28, 15.0, 5.0],
      [68, 8, 13.5, 4.4],
      [0, 66, 16.0, 5.0],
    ];
    hillConfigs.forEach(([hx, hz, hr, hh]) => {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(hr, 24, 16), hillMat);
      hill.scale.set(1.2, hh / hr, 1.0);
      hill.position.set(hx, -0.4, hz);
      hill.receiveShadow = true;
      this.root.add(hill);
    });

    const treePositions: [number, number, number, number][] = [
      [-14.2, -7.8, 1.15, 0xffb7d5],
      [-14.6, 4.6, 0.95, 0xfff0a5],
      [14.2, -7.8, 1.18, 0xc7d2fe],
      [14.2, 4.6, 0.98, 0xfff0a5],
      [-28.5, -14.2, 1.3, 0xffb7d5],
      [29.5, -14.2, 1.25, 0xc7d2fe],
      [-28.5, 14.2, 1.25, 0xfff0a5],
      [29.5, 14.2, 1.22, 0xffb7d5],
      [-15.2, -28.5, 1.25, 0xc7d2fe],
      [15.2, -28.5, 1.22, 0xffb7d5],
      [-15.2, 28.5, 1.2, 0xfff0a5],
      [15.2, 28.5, 1.22, 0xffb7d5],
      [-43.0, 20.5, 1.3, 0xfff0a5],
      [-64.5, 4.5, 1.25, 0xffb7d5],
      [26.5, 27.0, 1.18, 0xffb7d5],
      [14.8, 25.2, 1.15, 0xc7d2fe],
    ];
    treePositions.forEach(([tx, tz, ts, tint]) => {
      const tree = buildStylizedTree(ts, tint);
      tree.position.set(tx, -0.02, tz);
      this.root.add(tree);
      this.solidCircles.push({ x: tx, z: tz, r: 0.72 * ts });
    });

    const lampAngles = [-2.55, -1.75, -0.82, 0.82, 1.75, 2.55];
    lampAngles.forEach((a) => {
      const lx = Math.sin(a) * 14.0;
      const lz = Math.cos(a) * 14.0;
      const lamp = buildLamppost();
      lamp.position.set(lx, 0.08, lz);
      this.root.add(lamp);
      this.solidCircles.push({ x: lx, z: lz, r: 0.45 });
    });

    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const cloudPositions = [
      [-32, 18, -32],
      [8, 20, -42],
      [34, 17, -28],
      [-14, 19, -52],
      [28, 18, 32],
    ];
    cloudPositions.forEach(([cx, cy, cz], idx) => {
      const cGroup = new THREE.Group();
      const puffs = [
        [0, 0, 0, 1.6],
        [-1.3, -0.15, 0.1, 1.1],
        [1.35, -0.1, -0.1, 1.15],
        [0.45, 0.52, 0.15, 1.0],
      ];
      puffs.forEach(([px, py, pz, pr]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(pr, 12, 12), cloudMat);
        m.position.set(px, py, pz);
        cGroup.add(m);
      });
      cGroup.position.set(cx, cy, cz);
      cGroup.userData.baseX = cx;
      cGroup.userData.speed = 0.25 + idx * 0.08;
      cGroup.userData.phase = idx * 1.4;
      this.clouds.push(cGroup);
      this.root.add(cGroup);
    });
  }

  public resolveCollision(x: number, z: number, radius = 0.6): [number, number] {
    let rx = x;
    let rz = z;

    const outerR = Math.hypot(rx, rz);
    if (outerR > 76.0) {
      rx *= 76.0 / outerR;
      rz *= 76.0 / outerR;
    }

    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.solidCircles) {
        const dx = rx - c.x;
        const dz = rz - c.z;
        const d = Math.hypot(dx, dz);
        const minD = c.r + radius;
        if (d < minD) {
          if (d < 0.001) {
            rx = c.x + minD;
          } else {
            rx = c.x + (dx / d) * minD;
            rz = c.z + (dz / d) * minD;
          }
        }
      }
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

  public setAvatar(spec: AvatarSpec) {
    if (this.avatarGroup) {
      this.avatarHolder.remove(this.avatarGroup);
      this.disposeGroup(this.avatarGroup);
    }
    this.avatarGroup = buildPurbleCharacter(
      { hat: spec.hat, eyes: spec.eyes, nose: spec.nose, mouth: spec.mouth, outfit: spec.outfit },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.72,
      spec.skinColor,
      true
    );
    this.avatarHolder.add(this.avatarGroup);
  }

  public placeAvatarOnDais() {
    this.walkTarget = null;
    this.pendingEnterAfterWalk = null;
    this.enteringBuilding = null;
    this.targetRing.visible = false;
    this.avatarHolder.position.set(0, 0.34, 8.4);
    this.avatarHolder.rotation.y = 0;
  }

  public placeAvatarInPlaza(fromBuilding?: BuildingMode) {
    this.walkTarget = null;
    this.pendingEnterAfterWalk = null;
    this.enteringBuilding = null;
    this.targetRing.visible = false;
    for (const b of this.buildings) {
      b.targetDoorOpen = 0;
    }
    if (fromBuilding) {
      const b = this.buildings.find((item) => item.mode === fromBuilding);
      if (b) {
        this.avatarHolder.position.copy(b.doorstepWorld);
        this.avatarHolder.rotation.y = 0;
        this.updateProximity();
        return;
      }
    }
    this.avatarHolder.position.set(0, 0.1, 4.8);
    this.avatarHolder.rotation.y = Math.PI;
    this.updateProximity();
  }

  public setKey(code: string, down: boolean) {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  public walkToPoint(point: THREE.Vector3) {
    if (this.enteringBuilding) return;
    const [rx, rz] = this.resolveCollision(point.x, point.z, 0.65);
    const clamped = new THREE.Vector3(rx, 0.1, rz);
    this.walkTarget = clamped;
    this.pendingEnterAfterWalk = null;
    this.targetRing.position.set(clamped.x, 0.13, clamped.z);
    this.targetRing.visible = true;
  }

  public walkToBuilding(mode: BuildingMode, autoEnter = false) {
    if (this.enteringBuilding) return;
    const b = this.buildings.find((item) => item.mode === mode);
    if (!b) return;
    this.walkTarget = b.doorstepWorld.clone();
    this.pendingEnterAfterWalk = autoEnter ? mode : null;
    this.targetRing.position.set(this.walkTarget.x, 0.13, this.walkTarget.z);
    this.targetRing.visible = true;
    sound.click();
  }

  public triggerEnterBuilding(mode: BuildingMode) {
    if (this.enteringBuilding) return;
    const b = this.buildings.find((item) => item.mode === mode);
    if (!b) return;
    this.enteringBuilding = mode;
    this.enterTimer = 0;
    this.walkTarget = b.insideWorld.clone();
    this.pendingEnterAfterWalk = null;
    this.targetRing.visible = false;
    b.targetDoorOpen = 1;
    sound.whoosh();
    this.onProximityChange();
  }

  public setAvatarVisible(visible: boolean) {
    this.avatarHolder.visible = visible;
  }

  public isAutoWalking(): boolean {
    return this.walkTarget !== null || this.enteringBuilding !== null;
  }

  public setFirstPersonPlayerPos(x: number, z: number) {
    this.avatarHolder.position.set(x, 0.1, z);
    this.updateProximity();
  }

  public getAvatarWorldPosition(out: THREE.Vector3) {
    out.copy(this.avatarHolder.position);
  }

  public getClickables(): THREE.Object3D[] {
    return [
      ...this.buildings.map((b) => b.collider),
      ...this.farmPlots.map((p) => p.collider),
      this.plazaFloor,
      this.meadowFloor,
    ];
  }

  public setHoveredFarmPlot(id: FarmItemId | null) {
    this.hoveredFarmPlotId = id;
  }

  public getFarmHudState(px: number, pz: number): FarmHudState {
    const inFarmZone = px < -38 && pz > -18 && pz < 36;
    const plotsInfo: FarmPlotHudInfo[] = this.farmPlots.map((p) => {
      const growthPct = p.stock >= p.maxStock ? 100 : Math.round(p.growthProgress * 100);
      return {
        id: p.id,
        name: p.label,
        stock: p.stock,
        maxStock: p.maxStock,
        growthPct,
        farmPrice: p.farmPrice,
        marketPrice: p.marketPrice,
        statusLabel:
          p.stock > 0
            ? `${p.stock} available (${p.farmPrice}c farm / ${p.marketPrice}c city)`
            : `Still growing (${growthPct}%)`,
      };
    });

    let focused: FarmPlotHudInfo | null = null;
    if (this.hoveredFarmPlotId) {
      focused = plotsInfo.find((p) => p.id === this.hoveredFarmPlotId) ?? null;
    }
    if (!focused && inFarmZone) {
      let bestDist = 9.5;
      for (const p of this.farmPlots) {
        const d = Math.hypot(px - p.x, pz - p.z);
        if (d < bestDist) {
          bestDist = d;
          focused = plotsInfo.find((i) => i.id === p.id) ?? null;
        }
      }
    }

    const farmerMessage = this.farmNoticeTimer > 0 && this.farmNotice
      ? this.farmNotice
      : inFarmZone
      ? focused
        ? `Farmer Joe: "${focused.name} — ${focused.stock > 0 ? `${focused.stock} ready @ ${focused.farmPrice} Coins (City Market pays ${focused.marketPrice}!)` : `Still growing (${focused.growthPct}%)...`}"`
        : 'Farmer Joe: "Howdy neighbor! Walk up to Corn, Wheat, Carrots, Onions, Coconuts or Eggs & click / press F to buy cheap!"'
      : null;

    return {
      inFarmZone,
      farmerMessage,
      focusedPlot: focused,
      plots: plotsInfo,
    };
  }

  public harvestPlot(
    plotId: FarmItemId,
    playerCoins: number
  ): { ok: boolean; itemId: FarmItemId; label: string; cost: number; message: string } {
    const plot = this.farmPlots.find((p) => p.id === plotId);
    if (!plot) {
      return { ok: false, itemId: plotId, label: plotId, cost: 0, message: 'Plot not found.' };
    }
    if (plot.stock <= 0) {
      const msg = `${plot.label} is still growing (${Math.round(plot.growthProgress * 100)}%)! Check back in a moment.`;
      this.farmNotice = msg;
      this.farmNoticeTimer = 3.2;
      sound.error();
      return { ok: false, itemId: plot.id, label: plot.label, cost: 0, message: msg };
    }
    if (playerCoins < plot.farmPrice) {
      const msg = `Need ${plot.farmPrice} Coins for ${plot.label}! Bake cakes or sell produce at City Exchange.`;
      this.farmNotice = msg;
      this.farmNoticeTimer = 3.5;
      sound.error();
      return { ok: false, itemId: plot.id, label: plot.label, cost: 0, message: msg };
    }
    plot.stock -= 1;
    const msg = `Bought 1 ${plot.label} for ${plot.farmPrice} Coins! Added to your basket (City Exchange pays ${plot.marketPrice} Coins!).`;
    this.farmNotice = msg;
    this.farmNoticeTimer = 3.6;
    sound.pop();
    sound.coinEarn();
    return { ok: true, itemId: plot.id, label: plot.label, cost: plot.farmPrice, message: msg };
  }

  public updateAmbientAudio(px: number, pz: number, delta: number) {
    // 1. Road vehicles nearby
    this.sfxRoadTimer -= delta;
    if (this.sfxRoadTimer <= 0) {
      let minRoadDist = 999;
      for (const v of this.ringVehicles) {
        const d = Math.hypot(px - v.group.position.x, pz - v.group.position.z);
        if (d < minRoadDist) minRoadDist = d;
      }
      if (this.mailCart) {
        const d = Math.hypot(px - this.mailCart.position.x, pz - this.mailCart.position.z);
        if (d < minRoadDist) minRoadDist = d;
      }
      if (minRoadDist < 15) {
        sound.vehiclePass(Math.max(0.2, 1 - minRoadDist / 15));
        this.sfxRoadTimer = 2.6 + Math.random() * 1.8;
      } else {
        this.sfxRoadTimer = 0.7;
      }
    }

    // 2. Train chug & whistle
    this.sfxTrainTimer -= delta;
    if (this.sfxTrainTimer <= 0 && this.trainGroup) {
      const td = Math.hypot(px - this.trainGroup.position.x, pz - this.trainGroup.position.z);
      if (td < 38) {
        const vol = Math.max(0.2, 1 - td / 38);
        sound.trainChugAndWhistle(vol, Math.abs(this.trainGroup.position.x - px) < 16);
        this.sfxTrainTimer = 2.4;
      } else {
        this.sfxTrainTimer = 0.8;
      }
    }

    // 3. Overhead planes
    this.sfxPlaneTimer -= delta;
    if (this.sfxPlaneTimer <= 0) {
      let minPlaneDist = 999;
      for (const pl of this.planes) {
        const d = Math.hypot(px - pl.group.position.x, pz - pl.group.position.z);
        if (d < minPlaneDist) minPlaneDist = d;
      }
      if (minPlaneDist < 26) {
        sound.planeFlyover(Math.max(0.22, 1 - minPlaneDist / 26));
        this.sfxPlaneTimer = 4.2 + Math.random() * 2.2;
      } else {
        this.sfxPlaneTimer = 1.0;
      }
    }

    // 4. Farm animals
    this.sfxFarmTimer -= delta;
    if (this.sfxFarmTimer <= 0) {
      if (px < -35 && pz > -18 && pz < 35) {
        const kinds: ('cow' | 'chicken' | 'duck' | 'horse')[] = ['cow', 'chicken', 'duck', 'horse'];
        const chosen = kinds[Math.floor(Math.random() * kinds.length)];
        sound.farmAnimal(chosen, 0.75);
        this.sfxFarmTimer = 3.2 + Math.random() * 2.6;
      } else {
        this.sfxFarmTimer = 1.2;
      }
    }
  }

  public setHovered(mode: BuildingMode | null) {
    for (const b of this.buildings) {
      const active = b.mode === mode;
      b.targetScale = active ? 1.04 : 1.0;
      const ring = b.group.getObjectByName('hoverRing') as THREE.Mesh | undefined;
      if (ring) {
        (ring.material as THREE.MeshBasicMaterial).opacity = active ? 0.72 : 0.0;
      }
    }
  }

  private updateProximity() {
    let closest: BuildingMode | null = null;
    let bestDist = 2.9;
    for (const b of this.buildings) {
      const d = Math.hypot(
        this.avatarHolder.position.x - b.doorstepWorld.x,
        this.avatarHolder.position.z - b.doorstepWorld.z
      );
      b.targetDoorOpen = d < 3.65 || this.enteringBuilding === b.mode ? 1 : 0;
      if (d < bestDist) {
        bestDist = d;
        closest = b.mode;
      }
    }
    if (closest !== this.nearbyBuilding) {
      this.nearbyBuilding = closest;
      this.onProximityChange();
    }
  }

  public update(delta: number, elapsed: number, isAvatarMode: boolean) {
    // 1. Building hover & hinged door flip animation
    for (const b of this.buildings) {
      const s = THREE.MathUtils.damp(b.group.scale.x, b.targetScale, 10, delta);
      b.group.scale.setScalar(s);

      b.doorOpen = THREE.MathUtils.damp(b.doorOpen, b.targetDoorOpen, 9, delta);
      if (b.doorPivot) {
        b.doorPivot.rotation.y = -b.doorOpen * Math.PI * 0.68;
      }
    }

    // 2. Clouds drift
    for (const c of this.clouds) {
      const baseX = c.userData.baseX as number;
      const speed = c.userData.speed as number;
      const phase = c.userData.phase as number;
      c.position.x = baseX + Math.sin(elapsed * speed * 0.35 + phase) * 2.8;
    }

    // 2a. Delivery vans, Village Bus & Ice Cream Truck along paved ring roads
    for (const v of this.ringVehicles) {
      v.angle += v.speed * delta;
      const vx = Math.cos(v.angle) * v.radius;
      const vz = Math.sin(v.angle) * v.radius;
      v.group.position.set(vx, 0.02, vz);
      v.group.rotation.y = v.speed >= 0 ? -v.angle : -v.angle + Math.PI;
    }

    // Mail Cart cruising along East-West Boulevard (east on z=+0.9, west on z=-0.9)
    if (this.mailCart) {
      this.mailCartProgress = (this.mailCartProgress + delta * 0.045) % 1;
      const p = this.mailCartProgress;
      if (p < 0.5) {
        const t = p / 0.5;
        this.mailCart.position.set(THREE.MathUtils.lerp(-54, 54, t), 0.02, 0.9);
        this.mailCart.rotation.y = Math.PI / 2;
      } else {
        const t = (p - 0.5) / 0.5;
        this.mailCart.position.set(THREE.MathUtils.lerp(54, -54, t), 0.02, -0.9);
        this.mailCart.rotation.y = -Math.PI / 2;
      }
    }

    // Scenic Valley Express Train along the North Railway (z = -44.0)
    if (this.trainGroup) {
      this.trainX += delta * 11.5;
      if (this.trainX > 82) this.trainX = -82;
      this.trainGroup.position.x = this.trainX;
    }

    // Flights circling overhead in the village sky
    for (const pl of this.planes) {
      pl.angle += pl.speed * delta;
      const px = pl.cx + Math.cos(pl.angle) * pl.rx;
      const pz = pl.cz + Math.sin(pl.angle) * pl.rz;
      const nextX = pl.cx + Math.cos(pl.angle + Math.sign(pl.speed) * 0.05) * pl.rx;
      const nextZ = pl.cz + Math.sin(pl.angle + Math.sign(pl.speed) * 0.05) * pl.rz;
      pl.group.position.set(px, pl.alt + Math.sin(elapsed * 1.4 + pl.angle) * 0.7, pz);
      pl.group.lookAt(nextX, pl.group.position.y, nextZ);
      pl.group.rotation.z = pl.speed > 0 ? 0.18 : -0.18;
      const prop = pl.group.getObjectByName('propeller');
      if (prop) prop.rotation.z += delta * 26;
    }

    // Playground roundabout spin, swings oscillation, windsock & bouncing toys
    if (this.roundaboutSpinner) {
      this.roundaboutSpinner.rotation.y = elapsed * 0.75;
    }
    if (this.swingPivotA) {
      this.swingPivotA.rotation.x = Math.sin(elapsed * 2.1) * 0.36;
    }
    if (this.swingPivotB) {
      this.swingPivotB.rotation.x = Math.sin(elapsed * 2.1 + 1.2) * 0.32;
    }
    if (this.windsockPivot) {
      this.windsockPivot.rotation.y = Math.sin(elapsed * 1.8) * 0.22;
      this.windsockPivot.rotation.z = Math.sin(elapsed * 3.4) * 0.08;
    }
    for (const tb of this.toyBalls) {
      tb.mesh.position.y = tb.baseY + Math.abs(Math.sin(elapsed * 2.8 + tb.phase)) * 0.35;
      tb.mesh.rotation.y = elapsed * 0.8;
    }

    // Live crop & egg growth / replenishment — ONLY quantity changes, never item scale!
    if (this.farmNoticeTimer > 0) this.farmNoticeTimer = Math.max(0, this.farmNoticeTimer - delta);
    for (const p of this.farmPlots) {
      if (p.stock < p.maxStock) {
        p.growthProgress += delta / p.growthSeconds;
        if (p.growthProgress >= 1) {
          p.stock += 1;
          p.growthProgress = 0;
        }
      } else {
        p.growthProgress = 0;
      }
      for (let i = 0; i < p.units.length; i++) {
        p.units[i].visible = i < p.stock;
      }
      for (const sp of p.sprouts) {
        sp.visible = p.stock === 0 && p.growthProgress > 0.12;
      }
    }

    // Farm cows, horses, ducks & chickens
    for (const cow of this.cows) {
      const head = cow.group.getObjectByName('cowHead');
      if (head) head.rotation.x = 0.25 + Math.sin(elapsed * 1.5 + cow.phase) * 0.22;
    }
    for (const horse of this.horses) {
      const head = horse.group.getObjectByName('horseHead');
      if (head) head.rotation.x = Math.sin(elapsed * 1.7 + horse.phase) * 0.16;
    }
    for (const duck of this.ducks) {
      const ang = elapsed * 0.55 + duck.phase;
      duck.group.position.x = duck.cx + Math.cos(ang) * 1.15;
      duck.group.position.z = duck.cz + Math.sin(ang) * 1.15;
      duck.group.rotation.y = -ang;
    }
    for (const hen of this.chickens) {
      const body = hen.group.getObjectByName('chickenBody');
      if (body) body.rotation.x = Math.max(0, Math.sin(elapsed * 4.5 + hen.phase)) * 0.48;
      hen.group.position.x = hen.homeX + Math.sin(elapsed * 0.6 + hen.phase) * 0.55;
      hen.group.position.z = hen.homeZ + Math.cos(elapsed * 0.5 + hen.phase) * 0.55;
      hen.group.rotation.y = Math.cos(elapsed * 0.6 + hen.phase) * 1.4;
    }

    // 2c. Walking townspeople, park children, farmers & staff with strict solid collision avoidance
    for (const w of this.walkers) {
      const wp = w.waypoints[w.wpIdx];
      const dx = wp[0] - w.group.position.x;
      const dz = wp[1] - w.group.position.z;
      const dist = Math.hypot(dx, dz);

      const leftLeg = w.group.getObjectByName('leftLeg');
      const rightLeg = w.group.getObjectByName('rightLeg');
      const leftArm = w.group.getObjectByName('leftArm');
      const rightArm = w.group.getObjectByName('rightArm');

      if (w.pauseTimer > 0) {
        w.pauseTimer -= delta;
        if (leftLeg) leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 10, delta);
        if (rightLeg) rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 10, delta);
        if (leftArm) leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 0, 10, delta);
        if (rightArm) rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, 0, 10, delta);
      } else if (dist > 0.16) {
        const step = Math.min(dist, w.speed * delta);
        const prevX = w.group.position.x;
        const prevZ = w.group.position.z;
        let candX = prevX + (dx / dist) * step;
        let candZ = prevZ + (dz / dist) * step;

        for (const other of this.walkers) {
          if (other === w) continue;
          const ox = candX - other.group.position.x;
          const oz = candZ - other.group.position.z;
          const od = Math.hypot(ox, oz);
          if (od > 0.001 && od < 1.0) {
            const push = (1.0 - od) * 0.5;
            candX += (ox / od) * push;
            candZ += (oz / od) * push;
          }
        }

        const [rx, rz] = this.resolveCollision(candX, candZ, 0.55);
        w.group.position.x = rx;
        w.group.position.z = rz;

        const moved = Math.hypot(rx - prevX, rz - prevZ);
        if (moved < step * 0.22) {
          w.wpIdx = (w.wpIdx + 1) % w.waypoints.length;
          w.pauseTimer = 0.5;
        }

        const yaw = Math.atan2(dx, dz);
        w.group.rotation.y = lerpAngle(w.group.rotation.y, yaw, 8 * delta);

        w.walkPhase += delta * 12;
        const swing = Math.sin(w.walkPhase) * 0.55;
        if (leftLeg) leftLeg.rotation.x = swing;
        if (rightLeg) rightLeg.rotation.x = -swing;
        if (leftArm) leftArm.rotation.x = -swing * 0.65;
        if (rightArm) rightArm.rotation.x = swing * 0.65;
      } else {
        w.wpIdx = (w.wpIdx + 1) % w.waypoints.length;
        w.pauseTimer = 1.4 + Math.random() * 2.2;
      }
      w.group.position.y = 0.1 + Math.sin(elapsed * 2.4 + w.walkPhase) * 0.02;
    }

    // 2d. Lively Village Conversations Speech Bubbles (Farmer speaks immediately when player enters Farm!)
    const inFarmNow = this.avatarHolder.position.x < -38 && this.avatarHolder.position.z > -18 && this.avatarHolder.position.z < 36;
    if (inFarmNow && !this.wasInFarmZone) {
      const joe = this.walkers.find((wk) => wk.name === 'Farmer Joe');
      if (joe) {
        this.activeOutdoorSpeaker = joe;
        this.outdoorBubble.show(
          'Farmer Joe',
          'Howdy! Look at Corn, Wheat, Carrots, Onions, Coconuts or Eggs & press F to harvest cheap!',
          joe.accentHex
        );
        this.outdoorBubbleTimer = 6.2;
        sound.speechBlip(joe.name.charCodeAt(0));
      }
    }
    this.wasInFarmZone = inFarmNow;

    this.outdoorBubbleTimer -= delta;
    if (this.outdoorBubbleTimer <= 0) {
      const outdoorLines: { who: string; text: string }[] = [
        { who: 'Clara', text: 'Grab a patio table! Fresh berry cream cakes are coming out of the oven!' },
        { who: 'Paige', text: 'Pick books in Page & Leaf with [P] into your bag, then confirm & pay at the register!' },
        { who: 'Mayor Plum', text: 'Step up to City Exchange teller desk and press [E] to count your coins & sell all!' },
        { who: 'Farmer Joe', text: 'Every crop & egg here stays full-sized — pick as many as you want, new ones sprout!' },
        { who: 'Berry', text: 'Look! The swings are swaying, the red train is rolling, and planes are flying overhead!' },
        { who: 'Dr. Hazel', text: 'Our shiny red-cross ambulance is parked by Purble Hospital — stay healthy!' },
        { who: 'Postman Pete', text: 'Checking the village signposts past Billie’s House and Market Corner!' },
        { who: 'Gardener Flora', text: 'Fresh flower planters and sandstone tiles around Social Square look lovely today!' },
      ];
      const line = outdoorLines[this.outdoorChatIdx % outdoorLines.length];
      this.outdoorChatIdx += 1;
      const speakerObj = this.walkers.find((wk) => wk.name === line.who) ?? this.walkers[0];
      if (speakerObj) {
        this.activeOutdoorSpeaker = speakerObj;
        this.outdoorBubble.show(line.who, line.text, speakerObj.accentHex);
        this.outdoorBubbleTimer = 5.0;
      }
    }
    if (this.activeOutdoorSpeaker && this.outdoorBubbleTimer > 0) {
      this.outdoorBubble.sprite.position.set(
        this.activeOutdoorSpeaker.group.position.x,
        this.activeOutdoorSpeaker.group.position.y + 2.25,
        this.activeOutdoorSpeaker.group.position.z
      );
      const fade = this.outdoorBubbleTimer < 0.7 ? Math.max(0, this.outdoorBubbleTimer / 0.7) : 1;
      this.outdoorBubble.setOpacity(fade);
    }

    // 3. Avatar mode: turntable spin on dais
    if (isAvatarMode) {
      this.avatarHolder.rotation.y = Math.sin(elapsed * 0.9) * 0.45;
      return;
    }

    // 4. Entering doorway sequence
    if (this.enteringBuilding) {
      this.enterTimer += delta;
      if (this.walkTarget) {
        this.moveAvatarToward(this.walkTarget, delta, 4.2, true);
      }
      if (this.enterTimer >= 0.72) {
        const targetRoom = this.enteringBuilding;
        this.enteringBuilding = null;
        this.onEnterRoom(targetRoom);
      }
      return;
    }

    // 5. Keyboard WASD / Arrow walking
    let kx = 0;
    let kz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kz += 1;

    let moving = false;
    if (kx !== 0 || kz !== 0) {
      this.walkTarget = null;
      this.pendingEnterAfterWalk = null;
      this.targetRing.visible = false;
      _moveVec.set(kx, 0, kz).normalize();
      const speed = 5.8;
      const candX = this.avatarHolder.position.x + _moveVec.x * speed * delta;
      const candZ = this.avatarHolder.position.z + _moveVec.z * speed * delta;
      const [rx, rz] = this.resolveCollision(candX, candZ, 0.65);
      this.avatarHolder.position.x = rx;
      this.avatarHolder.position.z = rz;

      const targetYaw = Math.atan2(_moveVec.x, _moveVec.z);
      this.avatarHolder.rotation.y = lerpAngle(this.avatarHolder.rotation.y, targetYaw, 12 * delta);
      moving = true;
    } else if (this.walkTarget) {
      moving = this.moveAvatarToward(this.walkTarget, delta, 5.8, false);
      if (!moving) {
        const autoEnter = this.pendingEnterAfterWalk;
        this.walkTarget = null;
        this.pendingEnterAfterWalk = null;
        this.targetRing.visible = false;
        if (autoEnter) {
          this.triggerEnterBuilding(autoEnter);
        }
      }
    }

    const distDais = Math.hypot(this.avatarHolder.position.x, this.avatarHolder.position.z - 8.4);
    this.avatarHolder.position.y = distDais < 1.45 ? 0.34 : 0.1;

    if (this.avatarGroup) {
      const leftLeg = this.avatarGroup.getObjectByName('leftLeg');
      const rightLeg = this.avatarGroup.getObjectByName('rightLeg');
      const leftArm = this.avatarGroup.getObjectByName('leftArm');
      const rightArm = this.avatarGroup.getObjectByName('rightArm');
      if (moving) {
        this.walkPhase += delta * 14;
        const swing = Math.sin(this.walkPhase) * 0.55;
        if (leftLeg) leftLeg.rotation.x = swing;
        if (rightLeg) rightLeg.rotation.x = -swing;
        if (leftArm) leftArm.rotation.x = -swing * 0.7;
        if (rightArm) rightArm.rotation.x = swing * 0.7;
      } else {
        if (leftLeg) leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 12, delta);
        if (rightLeg) rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 12, delta);
        if (leftArm) leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 0, 12, delta);
        if (rightArm) rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, 0, 12, delta);
      }
    }

    this.updateProximity();
  }

  private moveAvatarToward(target: THREE.Vector3, delta: number, speed: number, ignoreCollision: boolean): boolean {
    const dx = target.x - this.avatarHolder.position.x;
    const dz = target.z - this.avatarHolder.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.14) return false;

    const step = Math.min(dist, speed * delta);
    const candX = this.avatarHolder.position.x + (dx / dist) * step;
    const candZ = this.avatarHolder.position.z + (dz / dist) * step;
    if (ignoreCollision) {
      this.avatarHolder.position.x = candX;
      this.avatarHolder.position.z = candZ;
    } else {
      const [rx, rz] = this.resolveCollision(candX, candZ, 0.65);
      const moved = Math.hypot(rx - this.avatarHolder.position.x, rz - this.avatarHolder.position.z);
      this.avatarHolder.position.x = rx;
      this.avatarHolder.position.z = rz;
      if (moved < step * 0.2) return false;
    }

    const targetYaw = Math.atan2(dx, dz);
    this.avatarHolder.rotation.y = lerpAngle(this.avatarHolder.rotation.y, targetYaw, 12 * delta);
    return true;
  }

  private disposeGroup(g: THREE.Group) {
    g.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material.dispose();
      }
    });
  }

  public dispose() {
    this.outdoorBubble.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.disposeGroup(this.root);
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}
