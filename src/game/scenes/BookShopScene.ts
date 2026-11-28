import * as THREE from 'three';
import {
  buildBistroChair,
  buildCashRegister,
  buildPottedBakeryPlant,
  buildPriceTagStand,
  buildPurbleCharacter,
  createHingedDoor,
  createSpeechBubbleController,
  seatPurbleCharacter,
} from '../models';
import { sound } from '../sound';
import {
  createBookCoverTexture,
  createPriceTagTexture,
  createRadialShadowTexture,
  createStripedTexture,
  createVillageBuildingSignTexture,
  createWoodGrainTexture,
} from '../textures';
import type { BookCatalogItem, BookShopHudState } from '../types';

interface SolidBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const BOOK_CATALOG: BookCatalogItem[] = [
  {
    id: 'bake-off',
    title: 'The Great Purble Bake-Off',
    author: 'Chef Pip',
    genre: 'Culinary',
    priceCoins: 14,
    sellCoins: 10,
    colorHex: '#be123c',
  },
  {
    id: 'trains-clouds',
    title: 'Trains & Clouds of Purble Valley',
    author: 'Barnaby Ink',
    genre: 'Travel',
    priceCoins: 18,
    sellCoins: 12,
    colorHex: '#1d4ed8',
  },
  {
    id: 'cozy-cupcakes',
    title: 'Field Guide to Cozy Cupcakes',
    author: 'Chef Coco',
    genre: 'Recipes',
    priceCoins: 16,
    sellCoins: 11,
    colorHex: '#047857',
  },
  {
    id: 'billie-stories',
    title: 'Stories from Billie’s Cottage',
    author: 'Billie',
    genre: 'Fiction',
    priceCoins: 12,
    sellCoins: 8,
    colorHex: '#b45309',
  },
  {
    id: 'farmer-almanac',
    title: 'Gardening with Farmer Joe',
    author: 'Farmer Joe',
    genre: 'Farming',
    priceCoins: 15,
    sellCoins: 10,
    colorHex: '#6d28d9',
  },
  {
    id: 'starlight-square',
    title: 'Starlight Over Village Square',
    author: 'Nora Vale',
    genre: 'Poetry',
    priceCoins: 20,
    sellCoins: 14,
    colorHex: '#0369a1',
  },
  {
    id: 'latte-art',
    title: 'Art of Velvety Lattes',
    author: 'Barista Milo',
    genre: 'Barista',
    priceCoins: 22,
    sellCoins: 15,
    colorHex: '#7c2d12',
  },
  {
    id: 'coin-ledger',
    title: 'Merchant Tales of Purble Mint',
    author: 'Teller Sterling',
    genre: 'History',
    priceCoins: 26,
    sellCoins: 19,
    colorHex: '#334155',
  },
];

interface BookNpc {
  name: string;
  accentHex: string;
  group: THREE.Group;
  reading: boolean;
  baseY: number;
  phase: number;
}

interface BookDisplayEntry {
  item: BookCatalogItem;
  bookMeshGroup: THREE.Group;
  worldPos: THREE.Vector3;
  baseTiltX: number;
}

export class BookShopScene {
  public readonly root = new THREE.Group();
  public state: BookShopHudState = {
    hoveredItem: null,
    booksBrowsed: 0,
    selectedBook: BOOK_CATALOG[0],
    nearbyBookId: null,
    nearBillingSpot: false,
    catalog: BOOK_CATALOG,
    feedback: 'Walk up to any book and press [P] (or click) to put it in your bag, then go to the Cash Register & press [E] to buy!',
  };

  private clickables: THREE.Object3D[] = [];
  private solidBoxes: SolidBox[] = [];
  private bookDisplays: BookDisplayEntry[] = [];
  private hoveredBookId: string | null = null;
  private billingRing!: THREE.Mesh;

  private exitDoorPivot: THREE.Object3D | null = null;
  private exitDoorOpen = 0;
  private targetExitDoorOpen = 0;
  private exitingToVillage = false;
  private exitTimer = 0;

  private npcs: BookNpc[] = [];
  private speechBubble = createSpeechBubbleController(3.1, 1.18);
  private bubbleTimer = 5.5;
  private ambientBubbleTimer = 7.5;
  private soundAmbienceTimer = 3.8;
  private ambientCursor = 0;
  private bookCounter = 0;

  private onStateChange: () => void;
  private onExitToVillage: () => void;
  private onPickBook: (book: BookCatalogItem) => { ok: boolean; picked: boolean; message: string };
  private onCheckoutBag: () => { ok: boolean; message: string };
  private onReturnBook: (book: BookCatalogItem) => { ok: boolean; message: string };
  private disposables: { dispose: () => void }[] = [];

  constructor(
    maxAnisotropy: number,
    onStateChange: () => void,
    onExitToVillage: () => void,
    onPickBook: (book: BookCatalogItem) => { ok: boolean; picked: boolean; message: string },
    onCheckoutBag: () => { ok: boolean; message: string },
    onReturnBook: (book: BookCatalogItem) => { ok: boolean; message: string }
  ) {
    this.onStateChange = onStateChange;
    this.onExitToVillage = onExitToVillage;
    this.onPickBook = onPickBook;
    this.onCheckoutBag = onCheckoutBag;
    this.onReturnBook = onReturnBook;

    const woodTex = createWoodGrainTexture(maxAnisotropy, '#7c4a2d');
    const floorTex = createWoodGrainTexture(maxAnisotropy, '#a4714c');
    const wallTex = createStripedTexture(maxAnisotropy, '#d1fae5', '#ecfdf5', 14, 4);
    const signTex = createVillageBuildingSignTexture(
      'PAGE & LEAF BOOKS',
      'PRESS [P] TO PICK BOOKS · [E] AT REGISTER TO BUY',
      '#064e3b',
      '#fbbf24',
      '#fffbeb',
      '#a7f3d0',
      maxAnisotropy
    );
    const billingSignTex = createVillageBuildingSignTexture(
      'BILLING SPOT [E]',
      'CONFIRM & BUY YOUR BOOK BAG',
      '#065f46',
      '#fbbf24',
      '#fffbeb',
      '#fde68a',
      maxAnisotropy
    );
    const shadowTex = createRadialShadowTexture();
    this.disposables.push(woodTex, floorTex, wallTex, signTex, billingSignTex, shadowTex);

    const addShadow = (x: number, z: number, r = 0.65) => {
      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(r * 2, r * 2),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.76,
        })
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(x, 0.015, z);
      this.root.add(sh);
    };

    // Warm Timber Floor (18 × 16)
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 16),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);

    // Woven Reading Rug in center
    const rug = new THREE.Mesh(
      new THREE.CircleGeometry(3.5, 32),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.92 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.012, 0.2);
    rug.receiveShadow = true;
    this.root.add(rug);

    // Walls & Ceiling
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85 });
    const trimMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.65 });
    const walls: [number, number, number, number, number, number][] = [
      [0, 3.8, -7.9, 18, 7.6, 0],
      [0, 3.8, 7.9, 18, 7.6, Math.PI],
      [-8.9, 3.8, 0, 16, 7.6, Math.PI / 2],
      [8.9, 3.8, 0, 16, 7.6, -Math.PI / 2],
    ];
    walls.forEach(([wx, wy, wz, ww, wh, ry]) => {
      const grp = new THREE.Group();
      grp.position.set(wx, wy, wz);
      grp.rotation.y = ry;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.3), wallMat);
      upper.receiveShadow = true;
      grp.add(upper);
      const wainscot = new THREE.Mesh(new THREE.BoxGeometry(ww, 1.4, 0.36), trimMat);
      wainscot.position.y = -wh / 2 + 0.7;
      grp.add(wainscot);
      this.root.add(grp);
    });

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 16),
      new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.9 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 7.6;
    this.root.add(ceiling);

    // Signboard on back wall
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 1.55),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.46 })
    );
    sign.position.set(0, 5.4, -7.7);
    this.root.add(sign);

    // Tall Timber Bookshelves packed with colorful 3D books!
    const bookColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xa855f7, 0xec4899, 0x0284c7];
    const buildBookshelf = (bx: number, bz: number, rotY: number) => {
      const shelf = new THREE.Group();
      shelf.position.set(bx, 0, bz);
      shelf.rotation.y = rotY;

      const back = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.6, 0.14), trimMat);
      back.position.set(0, 1.8, -0.26);
      back.castShadow = true;
      shelf.add(back);

      for (const sx of [-1.62, 1.62]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.6, 0.62), trimMat);
        side.position.set(sx, 1.8, 0);
        side.castShadow = true;
        shelf.add(side);
      }
      for (const sy of [0.18, 1.05, 1.92, 2.79, 3.55]) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.62), trimMat);
        plank.position.set(0, sy, 0);
        shelf.add(plank);
        if (sy < 3.4) {
          for (let k = 0; k < 12; k++) {
            const bkH = 0.44 + ((k * 3) % 4) * 0.06;
            const bk = new THREE.Mesh(
              new THREE.BoxGeometry(0.18, bkH, 0.4),
              new THREE.MeshStandardMaterial({
                color: bookColors[(k + Math.round(sy * 3)) % bookColors.length],
                roughness: 0.55,
              })
            );
            bk.position.set(-1.3 + k * 0.235, sy + 0.06 + bkH / 2, 0.04);
            shelf.add(bk);
          }
        }
      }
      this.root.add(shelf);
    };

    buildBookshelf(-4.2, -7.2, 0);
    buildBookshelf(0, -7.2, 0);
    buildBookshelf(4.2, -7.2, 0);
    buildBookshelf(-8.2, -3.2, Math.PI / 2);
    buildBookshelf(-8.2, 1.4, Math.PI / 2);

    this.solidBoxes.push(
      { minX: -6.2, maxX: 6.2, minZ: -7.8, maxZ: -6.5 },
      { minX: -8.8, maxX: -7.5, minZ: -5.2, maxZ: 3.4 }
    );

    // Centerpiece Round Display Table with 6 Illustrated Books + Nearby 3D Price Tags
    const tableGroup = new THREE.Group();
    tableGroup.position.set(0, 0, -0.4);
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 1.92, 0.14, 28), trimMat);
    tableTop.position.y = 1.08;
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    tableGroup.add(tableTop);
    const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.46, 1.05, 14), trimMat);
    tableLeg.position.y = 0.525;
    tableGroup.add(tableLeg);
    this.root.add(tableGroup);
    addShadow(0, -0.4, 2.05);
    this.solidBoxes.push({ minX: -2.0, maxX: 2.0, minZ: -2.4, maxZ: 1.6 });

    const pageMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.85 });

    const placeInteractiveBook = (
      item: BookCatalogItem,
      x: number,
      y: number,
      z: number,
      ry: number,
      tiltX: number,
      tagOffsetLocal: [number, number, number]
    ) => {
      const coverTex = createBookCoverTexture(
        item.title,
        item.author,
        item.priceCoins,
        item.colorHex,
        '#fbbf24',
        maxAnisotropy,
        item.id
      );
      const tagTex = createPriceTagTexture(item.title, item.priceCoins, item.colorHex, maxAnisotropy);
      this.disposables.push(coverTex, tagTex);

      const holder = new THREE.Group();
      holder.position.set(x, y, z);
      holder.rotation.y = ry;

      // Book mesh tilted slightly upward so the cover artwork & title are super readable!
      const bookGrp = new THREE.Group();
      bookGrp.rotation.x = tiltX;

      const pages = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.095, 0.66), pageMat);
      pages.castShadow = true;
      bookGrp.add(pages);

      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.028, 0.68),
        new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.36 })
      );
      cover.position.y = 0.052;
      cover.castShadow = true;
      cover.layers.enable(1);
      cover.userData.bookId = item.id;
      cover.userData.hoverLabel = `Pick "${item.title}" (${item.priceCoins}c) [P / Click]`;
      bookGrp.add(cover);

      holder.add(bookGrp);

      // Physical 3D Price Tag Easel right beside the book
      const priceStand = buildPriceTagStand(tagTex);
      priceStand.position.set(...tagOffsetLocal);
      holder.add(priceStand);

      this.root.add(holder);
      this.clickables.push(cover);
      this.bookDisplays.push({
        item,
        bookMeshGroup: bookGrp,
        worldPos: new THREE.Vector3(x, y, z),
        baseTiltX: tiltX,
      });
    };

    BOOK_CATALOG.slice(0, 6).forEach((item, i) => {
      const a = (i / 6) * Math.PI * 2;
      const bx = Math.cos(a) * 1.18;
      const bz = -0.4 + Math.sin(a) * 1.18;
      placeInteractiveBook(item, bx, 1.24, bz, -a + Math.PI / 2, 0.22, [0, -0.08, 0.46]);
    });

    // Side New-Releases Display Stand (for remaining 2 books + nearby price tags)
    const stand = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.08, 1.05), trimMat);
    stand.position.set(-4.3, 0.54, -2.5);
    stand.castShadow = true;
    stand.receiveShadow = true;
    this.root.add(stand);
    addShadow(-4.3, -2.5, 1.35);
    this.solidBoxes.push({ minX: -5.55, maxX: -3.05, minZ: -3.15, maxZ: -1.85 });

    BOOK_CATALOG.slice(6).forEach((item, idx) => {
      placeInteractiveBook(item, -4.8 + idx * 1.0, 1.24, -2.45, 0, 0.35, [0, -0.15, 0.44]);
    });

    // Checkout Counter & Billing Spot (Right Side)
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.25, 4.0), trimMat);
    counter.position.set(5.8, 0.625, -0.8);
    counter.castShadow = true;
    counter.receiveShadow = true;
    this.root.add(counter);
    addShadow(5.8, -0.8, 2.2);
    this.solidBoxes.push({ minX: 4.8, maxX: 6.8, minZ: -2.9, maxZ: 1.3 });

    const reg = buildCashRegister();
    reg.position.set(5.8, 1.25, -1.6);
    reg.rotation.y = -Math.PI / 2;
    this.root.add(reg);

    // Billing Spot Sign & Glowing Emerald Floor Ring
    const billingSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 0.5),
      new THREE.MeshStandardMaterial({ map: billingSignTex, roughness: 0.4 })
    );
    billingSign.position.set(5.2, 2.35, -1.6);
    billingSign.rotation.y = -Math.PI / 2;
    this.root.add(billingSign);

    this.billingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.88, 28),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.billingRing.rotation.x = -Math.PI / 2;
    this.billingRing.position.set(4.15, 0.02, -1.6);
    this.root.add(this.billingRing);

    // Clickable Billing / Checkout Register Hitbox
    const regHit = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 1.25, 1.3),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    regHit.position.set(5.8, 1.75, -1.6);
    regHit.layers.set(1);
    regHit.userData.bookAction = 'checkout';
    regHit.userData.hoverLabel = 'Confirm & Buy Books in Your Bag [E / Click]';
    this.root.add(regHit);
    this.clickables.push(regHit);

    const librarian = buildPurbleCharacter(
      { hat: 0, eyes: 0, nose: 0, mouth: 0, outfit: 1 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.86,
      0x10b981,
      true,
      false
    );
    librarian.position.set(7.2, 0, -0.8);
    librarian.rotation.y = -Math.PI / 2;
    this.root.add(librarian);
    addShadow(7.2, -0.8, 0.68);
    this.solidBoxes.push({ minX: 6.5, maxX: 7.9, minZ: -1.5, maxZ: -0.1 });
    this.npcs.push({
      name: 'Librarian Paige',
      accentHex: '#059669',
      group: librarian,
      reading: false,
      baseY: 0,
      phase: 0,
    });

    // Helper: Open Book Prop held by reading patrons
    const makeOpenBook = (coverCol: number) => {
      const ob = new THREE.Group();
      const leftPage = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.34), pageMat);
      leftPage.position.set(-0.11, 0, 0);
      leftPage.rotation.z = 0.25;
      const rightPage = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.34), pageMat);
      rightPage.position.set(0.11, 0, 0);
      rightPage.rotation.z = -0.25;
      const spine = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.025, 0.36),
        new THREE.MeshStandardMaterial({ color: coverCol, roughness: 0.45 })
      );
      spine.position.y = -0.025;
      ob.add(leftPage, rightPage, spine);
      return ob;
    };

    // Cozy Reading Nook (Front-Left) with 2 Seated Readers actually holding open books!
    const readerSpecs = [
      {
        name: 'Reader Pip',
        accentHex: '#db2777',
        cx: -5.6,
        cz: 4.4,
        ry: 0.6,
        chairCol: 0xf472b6,
        skin: 0xec4899,
        spec: { hat: 0, eyes: 2, nose: 0, mouth: 0, outfit: 1 },
        bookCol: 0xbe123c,
      },
      {
        name: 'Reader Nora',
        accentHex: '#0284c7',
        cx: -3.2,
        cz: 5.2,
        ry: -0.5,
        chairCol: 0x38bdf8,
        skin: 0x3b82f6,
        spec: { hat: 3, eyes: 0, nose: 2, mouth: 1, outfit: 2 },
        bookCol: 0x1d4ed8,
      },
    ];

    readerSpecs.forEach((r, idx) => {
      const chair = buildBistroChair(r.chairCol);
      chair.position.set(r.cx, 0, r.cz);
      chair.rotation.y = r.ry;
      this.root.add(chair);
      addShadow(r.cx, r.cz, 0.68);
      this.solidBoxes.push({
        minX: r.cx - 0.72,
        maxX: r.cx + 0.72,
        minZ: r.cz - 0.72,
        maxZ: r.cz + 0.72,
      });

      const reader = buildPurbleCharacter(
        r.spec,
        ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
        0.78,
        r.skin,
        true,
        false
      );
      seatPurbleCharacter(reader);
      reader.position.set(r.cx, 0.54, r.cz);
      reader.rotation.y = r.ry;
      const openBook = makeOpenBook(r.bookCol);
      openBook.position.set(0, 1.05, 0.55);
      openBook.rotation.x = -0.5;
      reader.add(openBook);
      this.root.add(reader);

      this.npcs.push({
        name: r.name,
        accentHex: r.accentHex,
        group: reader,
        reading: true,
        baseY: 0.54,
        phase: idx * 1.4,
      });
    });

    // Browsing Patron Gus standing near left shelves holding a book
    const browser = buildPurbleCharacter(
      { hat: 1, eyes: 4, nose: 3, mouth: 3, outfit: 0 },
      ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
      0.84,
      0xf59e0b,
      true,
      false
    );
    browser.position.set(-6.4, 0, -1.0);
    browser.rotation.y = -Math.PI / 2;
    const gusBook = makeOpenBook(0x047857);
    gusBook.position.set(0, 1.15, 0.54);
    gusBook.rotation.x = -0.38;
    browser.add(gusBook);
    this.root.add(browser);
    addShadow(-6.4, -1.0, 0.65);
    this.solidBoxes.push({ minX: -7.0, maxX: -5.8, minZ: -1.6, maxZ: -0.4 });
    this.npcs.push({
      name: 'Browser Gus',
      accentHex: '#d97706',
      group: browser,
      reading: true,
      baseY: 0,
      phase: 2.2,
    });

    this.speechBubble.sprite.position.set(7.2, 2.55, -0.8);
    this.speechBubble.show(
      'Librarian Paige',
      'Pick any book with [P] into your bag, then step to the Cash Register & press [E] to buy!',
      '#059669'
    );
    this.root.add(this.speechBubble.sprite);

    // Potted Plants
    for (const [px, pz] of [
      [7.4, 6.2],
      [-7.4, 6.2],
      [7.2, -6.8],
    ] as const) {
      const plant = buildPottedBakeryPlant(1.1);
      plant.position.set(px, 0, pz);
      this.root.add(plant);
      addShadow(px, pz, 0.65);
      this.solidBoxes.push({ minX: px - 0.65, maxX: px + 0.65, minZ: pz - 0.65, maxZ: pz + 0.65 });
    }

    // Exit Door back to Village (z = +7.75)
    const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.8, 0.3), trimMat);
    exitFrame.position.set(0, 1.9, 7.75);
    this.root.add(exitFrame);

    const exitDoor = createHingedDoor(2.0, 3.5, 0x6b3e26, 0xfbbf24, [0, 0.02, 7.66], true);
    exitDoor.rotation.y = Math.PI;
    this.exitDoorPivot = exitDoor.getObjectByName('doorPivot') ?? null;
    this.root.add(exitDoor);

    const doorCol = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 3.7, 0.9),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    doorCol.position.set(0, 1.85, 7.55);
    doorCol.layers.set(1);
    doorCol.userData.bookAction = 'exitDoor';
    doorCol.userData.hoverLabel = 'Click Door to Exit to Village';
    this.root.add(doorCol);
    this.clickables.push(doorCol);
  }

  private showSpeakerBubble(speakerName: string, text: string) {
    const npc = this.npcs.find((n) => n.name === speakerName) ?? this.npcs[0];
    if (!npc) return;
    this.bubbleTimer = 5.4;
    this.speechBubble.sprite.position.set(
      npc.group.position.x,
      npc.group.position.y + 2.55,
      npc.group.position.z
    );
    this.speechBubble.show(npc.name, text, npc.accentHex);
    sound.speechBlip(npc.name.charCodeAt(0));
  }

  public syncBagDisplay(bagIds: string[], ownedIds: string[]) {
    for (const d of this.bookDisplays) {
      const hidden = bagIds.includes(d.item.id) || ownedIds.includes(d.item.id);
      d.bookMeshGroup.visible = !hidden;
    }
  }

  public updateProximity(px: number, pz: number) {
    let closestId: string | null = null;
    let closestDist = 3.2;
    for (const d of this.bookDisplays) {
      if (!d.bookMeshGroup.visible) continue;
      const dist = Math.hypot(px - d.worldPos.x, pz - d.worldPos.z);
      if (dist < closestDist) {
        closestDist = dist;
        closestId = d.item.id;
      }
    }
    const nearBilling = Math.hypot(px - 4.4, pz - -1.6) < 2.9;

    if (closestId !== this.state.nearbyBookId || nearBilling !== this.state.nearBillingSpot) {
      this.state.nearbyBookId = closestId;
      this.state.nearBillingSpot = nearBilling;
      if (closestId) {
        const found = BOOK_CATALOG.find((b) => b.id === closestId);
        if (found) this.state.selectedBook = found;
      }
      this.onStateChange();
    }
  }

  public pickBookById(bookId: string): boolean {
    const book = BOOK_CATALOG.find((b) => b.id === bookId);
    if (!book) return false;
    this.bookCounter += 1;
    this.state.booksBrowsed = this.bookCounter;
    this.state.selectedBook = book;
    const res = this.onPickBook(book);
    this.state.feedback = res.message;
    this.showSpeakerBubble('Librarian Paige', res.message);
    this.onStateChange();
    return res.ok;
  }

  public pickNearbyOrHoveredBook(): boolean {
    const targetId = this.hoveredBookId ?? this.state.nearbyBookId;
    if (!targetId) {
      this.state.feedback = 'Walk closer to any book on the display table or stand, then press [P] to pick it!';
      this.onStateChange();
      return false;
    }
    return this.pickBookById(targetId);
  }

  public confirmCheckoutBag(): boolean {
    const res = this.onCheckoutBag();
    this.state.feedback = res.message;
    this.showSpeakerBubble('Librarian Paige', res.message);
    this.onStateChange();
    return res.ok;
  }

  public returnBookById(bookId: string): boolean {
    const book = BOOK_CATALOG.find((b) => b.id === bookId);
    if (!book) return false;
    const res = this.onReturnBook(book);
    this.state.feedback = res.message;
    this.showSpeakerBubble('Librarian Paige', res.message);
    this.onStateChange();
    return res.ok;
  }

  public resolveCollision(x: number, z: number, radius = 0.6): [number, number] {
    let rx = THREE.MathUtils.clamp(x, -8.1, 8.1);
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
    this.hoveredBookId = (obj?.userData.bookId as string | undefined) ?? null;
    if (label !== this.state.hoveredItem) {
      this.state.hoveredItem = label;
      this.onStateChange();
    }
  }

  public handleMeshClick(obj: THREE.Object3D) {
    if (obj.userData.bookAction === 'exitDoor') {
      if (!this.exitingToVillage) {
        this.exitingToVillage = true;
        this.exitTimer = 0;
        this.targetExitDoorOpen = 1;
        sound.whoosh();
      }
      return;
    }
    if (obj.userData.bookAction === 'checkout') {
      this.confirmCheckoutBag();
      return;
    }
    const bookId = obj.userData.bookId as string | undefined;
    if (bookId) {
      this.pickBookById(bookId);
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

    if (this.billingRing) {
      const mat = this.billingRing.material as THREE.MeshBasicMaterial;
      mat.opacity = this.state.nearBillingSpot ? 0.92 : 0.48 + Math.sin(elapsed * 3.0) * 0.16;
      const pulse = this.state.nearBillingSpot ? 1.06 + Math.sin(elapsed * 6.0) * 0.06 : 1.0;
      this.billingRing.scale.setScalar(pulse);
    }

    for (const d of this.bookDisplays) {
      if (!d.bookMeshGroup.visible) continue;
      const focused = d.item.id === this.hoveredBookId || d.item.id === this.state.nearbyBookId;
      const targetY = focused ? 0.085 + Math.sin(elapsed * 4.2) * 0.025 : 0;
      const targetScale = focused ? 1.12 : 1.0;
      d.bookMeshGroup.position.y = THREE.MathUtils.damp(d.bookMeshGroup.position.y, targetY, 12, delta);
      const s = THREE.MathUtils.damp(d.bookMeshGroup.scale.x, targetScale, 12, delta);
      d.bookMeshGroup.scale.setScalar(s);
      d.bookMeshGroup.rotation.x = THREE.MathUtils.damp(
        d.bookMeshGroup.rotation.x,
        focused ? d.baseTiltX + 0.12 : d.baseTiltX,
        10,
        delta
      );
    }

    for (const npc of this.npcs) {
      npc.group.position.y = npc.baseY + Math.sin(elapsed * 2.1 + npc.phase) * 0.022;
      if (npc.reading) {
        const rightArm = npc.group.getObjectByName('rightArm');
        const leftArm = npc.group.getObjectByName('leftArm');
        if (rightArm) rightArm.rotation.x = -0.68 + Math.sin(elapsed * 1.6 + npc.phase) * 0.14;
        if (leftArm) leftArm.rotation.x = -0.42 + Math.cos(elapsed * 1.2 + npc.phase) * 0.06;
      } else {
        npc.group.rotation.y = -Math.PI / 2 + Math.sin(elapsed * 0.9 + npc.phase) * 0.08;
      }
    }

    this.soundAmbienceTimer -= delta;
    if (this.soundAmbienceTimer <= 0) {
      this.soundAmbienceTimer = 4.5 + Math.random() * 3.5;
      sound.bookshopAmbience(0.75);
    }

    this.ambientBubbleTimer -= delta;
    if (this.ambientBubbleTimer <= 0) {
      this.ambientBubbleTimer = 8.0 + Math.random() * 4.5;
      const chatter: [string, string][] = [
        ['Reader Pip', 'This Bake-Off mystery chapter has me craving strawberry icing!'],
        ['Reader Nora', 'I love how quiet and cozy the reading armchairs are here.'],
        ['Browser Gus', 'Farmer Joe’s gardening almanac explains corn & coconut seasons!'],
        ['Librarian Paige', 'Press [P] near any book to place it in your bag, then [E] at my register!'],
      ];
      const [sp, msg] = chatter[this.ambientCursor % chatter.length];
      this.ambientCursor += 1;
      this.showSpeakerBubble(sp, msg);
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
