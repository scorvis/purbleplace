import * as THREE from 'three';
import {
  createCakeCardTexture,
  createCakePatternTexture,
  createCakeWritingTexture,
  createHeadlightBeamTexture,
  createSoftGlowTexture,
} from './textures';
import type {
  AvatarSpec,
  BasketInventory,
  BookCatalogItem,
  CakeBatter,
  CakeCardType,
  CakeIcing,
  CakePattern,
  CakeShape,
  CakeSpec,
  CakeTopper,
  CakeTopping,
  FarmItemId,
  ShopCharacterSpec,
} from './types';

function enableShadows(group: THREE.Object3D, cast = true, receive = true) {
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

let cachedBeamTex: THREE.CanvasTexture | null = null;
function getBeamTex(): THREE.CanvasTexture {
  if (!cachedBeamTex) cachedBeamTex = createHeadlightBeamTexture();
  return cachedBeamTex;
}

let cachedGlowTex: THREE.CanvasTexture | null = null;
function getGlowTex(): THREE.CanvasTexture {
  if (!cachedGlowTex) cachedGlowTex = createSoftGlowTexture(1.0);
  return cachedGlowTex;
}

function createVehicleHeadlightRig(
  origins: [number, number, number][],
  dir: 'posZ' | 'posX' = 'posZ',
  beamLength = 6.4,
  beamWidth = 1.65,
  tint = 0xfff5cc
): THREE.Group {
  const rig = new THREE.Group();
  rig.name = 'headlightRig';
  rig.visible = false;

  const beamTex = getBeamTex();
  const glowTex = getGlowTex();

  const coneGeo = new THREE.ConeGeometry(beamWidth * 0.55, beamLength, 16, 1, true);
  coneGeo.translate(0, -beamLength * 0.5, 0);
  if (dir === 'posZ') {
    coneGeo.rotateX(-Math.PI / 2);
  } else {
    coneGeo.rotateZ(Math.PI / 2);
  }

  const coneMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: tint,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const groundSplashGeo = new THREE.PlaneGeometry(beamWidth * 1.45, beamLength * 0.95);
  const groundSplashMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: tint,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const flareMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: tint,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (const [ox, oy, oz] of origins) {
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(ox, oy, oz);
    cone.rotation.x = dir === 'posZ' ? 0.08 : 0;
    cone.rotation.z = dir === 'posX' ? -0.08 : 0;
    cone.userData.headlightBeamMesh = true;
    cone.userData.baseOpacity = 0.24;
    rig.add(cone);

    const splash = new THREE.Mesh(groundSplashGeo, groundSplashMat);
    splash.rotation.x = -Math.PI / 2;
    if (dir === 'posZ') {
      splash.rotation.z = Math.PI;
      splash.position.set(ox, 0.04, oz + beamLength * 0.48);
    } else {
      splash.rotation.z = -Math.PI / 2;
      splash.position.set(ox + beamLength * 0.48, 0.04, oz);
    }
    splash.userData.headlightBeamMesh = true;
    splash.userData.baseOpacity = 0.36;
    rig.add(splash);

    const flare = new THREE.Sprite(flareMat);
    flare.position.set(ox + (dir === 'posX' ? 0.08 : 0), oy, oz + (dir === 'posZ' ? 0.08 : 0));
    flare.scale.set(0.68, 0.68, 1);
    flare.userData.headlightFlare = true;
    rig.add(flare);
  }

  return rig;
}

export function buildSerialLightStrand(
  start: THREE.Vector3,
  end: THREE.Vector3,
  sag = 0.65,
  bulbCount = 11,
  palette: number[] = [0xffd166, 0xff6b9d, 0x6ee7b7, 0x7dd3fc, 0xfde047]
): THREE.Group {
  const g = new THREE.Group();
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  mid.y -= sag;

  const curve = new THREE.CatmullRomCurve3([start.clone(), mid, end.clone()]);
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.024, 6, false), wireMat);
  g.add(wire);

  const bulbGeo = new THREE.SphereGeometry(0.085, 10, 10);
  const socketGeo = new THREE.CylinderGeometry(0.032, 0.04, 0.06, 8);
  const glowTex = getGlowTex();

  for (let i = 1; i < bulbCount - 1; i++) {
    const t = i / (bulbCount - 1);
    const pt = curve.getPoint(t);
    const bulbHex = palette[i % palette.length];

    const socket = new THREE.Mesh(socketGeo, wireMat);
    socket.position.set(pt.x, pt.y - 0.035, pt.z);
    g.add(socket);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: bulbHex,
      emissiveIntensity: 0.05,
      roughness: 0.22,
      metalness: 0.05,
    });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(pt.x, pt.y - 0.11, pt.z);
    bulb.userData.serialBulb = true;
    bulb.userData.bulbColor = bulbHex;
    bulb.userData.bulbPhase = i * 0.72 + start.x * 0.17;
    g.add(bulb);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: bulbHex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.set(pt.x, pt.y - 0.11, pt.z);
    halo.scale.set(0.68, 0.68, 1);
    halo.userData.serialHalo = true;
    halo.userData.bulbPhase = i * 0.72 + start.x * 0.17;
    g.add(halo);
  }

  return g;
}

export const AVATAR_SKIN_COLORS: { name: string; hex: number }[] = [
  { name: 'Royal Plum', hex: 0x7c3aed },
  { name: 'Sky Berry', hex: 0x2563eb },
  { name: 'Mint Puff', hex: 0x10b981 },
  { name: 'Coral Rose', hex: 0xf43f5e },
  { name: 'Honey Gold', hex: 0xf59e0b },
];

export const AVATAR_PRESETS: AvatarSpec[] = [
  { name: 'Pip', skinColor: 0x7c3aed, hat: 2, eyes: 2, nose: 0, mouth: 0, outfit: 0 },
  { name: 'Bramble', skinColor: 0x10b981, hat: 1, eyes: 0, nose: 1, mouth: 1, outfit: 1 },
  { name: 'Mochi', skinColor: 0xf43f5e, hat: 0, eyes: 3, nose: 4, mouth: 0, outfit: 3 },
  { name: 'Barnaby', skinColor: 0x2563eb, hat: 4, eyes: 4, nose: 2, mouth: 3, outfit: 2 },
];

// -----------------------------------------------------------------------------
// 1. Stylized Tree (6-part composite, grounded at y = 0)
// -----------------------------------------------------------------------------
export function buildStylizedTree(scale = 1, blossomTint = 0xffb7d5): THREE.Group {
  const group = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x6e4730, roughness: 0.9, metalness: 0.0 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x4ca657, roughness: 0.65, metalness: 0.02 });
  const lightFoliageMat = new THREE.MeshStandardMaterial({ color: 0x6ac266, roughness: 0.6, metalness: 0.02 });
  const blossomMat = new THREE.MeshStandardMaterial({ color: blossomTint, roughness: 0.35, metalness: 0.05 });

  const root = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 0.35, 10), barkMat);
  root.position.y = 0.175;
  group.add(root);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.5, 10), barkMat);
  trunk.position.y = 0.95;
  group.add(trunk);

  const canopy1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), foliageMat);
  canopy1.position.set(0, 2.0, 0);
  canopy1.scale.set(1.1, 0.85, 1.1);
  group.add(canopy1);

  const canopy2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 1), lightFoliageMat);
  canopy2.position.set(0.2, 2.7, -0.1);
  group.add(canopy2);

  const canopy3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), foliageMat);
  canopy3.position.set(-0.48, 2.25, 0.3);
  group.add(canopy3);

  const blossomOffsets = [
    [0.52, 2.15, 0.55],
    [-0.55, 2.3, -0.35],
    [0.18, 2.95, 0.42],
  ];
  blossomOffsets.forEach(([bx, by, bz]) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), blossomMat);
    b.position.set(bx, by, bz);
    group.add(b);
  });

  group.scale.setScalar(scale);
  enableShadows(group, true, true);
  return group;
}

// -----------------------------------------------------------------------------
// 2. Village Lamppost (5-part composite, grounded at y = 0)
// -----------------------------------------------------------------------------
export function buildLamppost(): THREE.Group {
  const group = new THREE.Group();

  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a313d, roughness: 0.42, metalness: 0.78 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.22, metalness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    emissive: 0xffc857,
    emissiveIntensity: 0.05,
    roughness: 0.14,
    metalness: 0.05,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.4, 8), ironMat);
  plinth.position.y = 0.2;
  group.add(plinth);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 2.4, 10), ironMat);
  post.position.y = 1.6;
  group.add(post);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 8, 16), brassMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 2.78;
  group.add(collar);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.42, 6), glassMat);
  lantern.name = 'lampGlass';
  lantern.position.y = 3.04;
  group.add(lantern);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.29, 0.26, 6), ironMat);
  cap.position.y = 3.38;
  group.add(cap);

  enableShadows(group, true, false);
  return group;
}

// -----------------------------------------------------------------------------
// 3. Town Buildings with Hinged Flipping Doors (grounded at y = 0)
// -----------------------------------------------------------------------------
export function createHingedDoor(
  width: number,
  height: number,
  doorColor: number,
  knobColor: number,
  pos: [number, number, number],
  hasGlassWindow = false
): THREE.Group {
  const frameGroup = new THREE.Group();
  frameGroup.position.set(pos[0], pos[1], pos[2]);

  const interiorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.94, height * 0.96),
    new THREE.MeshBasicMaterial({ color: 0xffedd5 })
  );
  interiorGlow.position.set(0, height / 2, -0.02);
  frameGroup.add(interiorGlow);

  const doorPivot = new THREE.Group();
  doorPivot.name = 'doorPivot';
  doorPivot.position.set(-width / 2, 0, 0.02);

  const doorPanel = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.14),
    new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.62, metalness: 0.06 })
  );
  doorPanel.position.set(width / 2, height / 2, 0);
  doorPivot.add(doorPanel);

  if (hasGlassWindow) {
    const winGlass = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.62, height * 0.44, 0.16),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0xfef3c7,
        emissiveIntensity: 0.35,
        roughness: 0.12,
        transparent: true,
        opacity: 0.78,
      })
    );
    winGlass.position.set(width / 2, height * 0.64, 0);
    doorPivot.add(winGlass);
  }

  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 10, 10),
    new THREE.MeshStandardMaterial({ color: knobColor, roughness: 0.22, metalness: 0.85 })
  );
  knob.position.set(width - 0.16, height * 0.48, 0.1);
  doorPivot.add(knob);

  frameGroup.add(doorPivot);
  return frameGroup;
}

export function buildTownBuildingCakes(
  awningTex: THREE.Texture,
  signTex?: THREE.Texture
): THREE.Group {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe7dfd5, roughness: 0.78 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xfbe5c8, roughness: 0.68, metalness: 0.02 });
  const icingRoofMat = new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.3, metalness: 0.06 });
  const creamTrimMat = new THREE.MeshStandardMaterial({ color: 0xfffaf3, roughness: 0.4, metalness: 0.03 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x6f381f, roughness: 0.62, metalness: 0.06 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.24, metalness: 0.85 });
  const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.56, metalness: 0.0 });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfde047,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });

  // Grand Stone Terraced Plinth + Entry Steps
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.78, 0.3, 28), stoneMat);
  plinth.position.y = 0.15;
  group.add(plinth);

  const step1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.9), stoneMat);
  step1.position.set(0, 0.07, 2.65);
  group.add(step1);

  const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.55), creamTrimMat);
  step2.position.set(0, 0.21, 2.42);
  group.add(step2);

  // Lower Bakery Rotunda + Wainscot Collar
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(2.28, 2.38, 2.15, 28), baseMat);
  tier1.position.y = 1.38;
  group.add(tier1);

  const wainscot = new THREE.Mesh(
    new THREE.CylinderGeometry(2.38, 2.44, 0.52, 28),
    new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.55 })
  );
  wainscot.position.y = 0.56;
  group.add(wainscot);

  // Fluted Decorative Cream Columns around Storefront
  for (const ang of [-0.95, -0.34, 0.34, 0.95]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.1, 12), creamTrimMat);
    col.position.set(Math.sin(ang) * 2.34, 1.36, Math.cos(ang) * 2.34);
    group.add(col);
  }

  // Piped Cream Beads & Thick Pink Frosting Eave on Tier 1
  const frosting1 = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.48, 0.42, 28), icingRoofMat);
  frosting1.position.y = 2.52;
  group.add(frosting1);

  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const dollop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), creamTrimMat);
    dollop.position.set(Math.cos(a) * 2.36, 2.74, Math.sin(a) * 2.36);
    group.add(dollop);
  }

  // Upper Tier + Whipped Swag + Giant Glossy Cherry Finial
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.7, 1.32, 24), baseMat);
  tier2.position.y = 3.34;
  group.add(tier2);

  const frosting2 = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.76, 0.38, 24), icingRoofMat);
  frosting2.position.y = 4.06;
  group.add(frosting2);

  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const topSwirl = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 10), creamTrimMat);
    topSwirl.position.set(Math.cos(a) * 1.18, 4.38, Math.sin(a) * 1.18);
    group.add(topSwirl);
  }

  const cherry = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 18, 18),
    new THREE.MeshPhysicalMaterial({ color: 0xd92638, roughness: 0.16, clearcoat: 0.85 })
  );
  cherry.position.y = 4.65;
  group.add(cherry);

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 5.02, 0),
    new THREE.Vector3(0.16, 5.38, 0.05),
    new THREE.Vector3(0.35, 5.52, 0),
  ]);
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(stemCurve, 12, 0.048, 8, false),
    new THREE.MeshStandardMaterial({ color: 0x3f8f46, roughness: 0.55 })
  );
  group.add(stem);

  // Brick Chimney with Animated Steam Puffs
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1.2, 0.5),
    new THREE.MeshStandardMaterial({ color: 0xb4533c, roughness: 0.82 })
  );
  chimney.position.set(1.08, 4.45, -0.55);
  group.add(chimney);
  for (let s = 0; s < 3; s++) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.16 + s * 0.06, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, transparent: true, opacity: 0.82 })
    );
    puff.name = `bakerySmokePuff_${s}`;
    puff.userData.baseX = 1.08 + s * 0.12;
    puff.userData.baseY = 5.25 + s * 0.34;
    puff.userData.phase = s * 1.15;
    puff.position.set(1.08 + s * 0.12, 5.25 + s * 0.34, -0.55);
    group.add(puff);
  }

  // Grand Hinged Glass Entrance Door + Welcome Carpet + Striped Awning + Signboard
  const door = createHingedDoor(1.06, 1.62, 0x7c3f23, 0xe6b447, [0, 0.3, 2.34], true);
  group.add(door);

  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.05, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xbe185d, roughness: 0.85 })
  );
  mat.position.set(0, 0.03, 3.12);
  group.add(mat);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.16, 0.95), awningMat);
  awning.position.set(0, 2.15, 2.68);
  awning.rotation.x = 0.28;
  group.add(awning);

  if (signTex) {
    const signFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.66, 0.9, 0.12),
      creamTrimMat
    );
    signFrame.position.set(0, 3.36, 2.02);
    group.add(signFrame);
    for (const bx of [-0.95, 0.95]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.48), goldMat);
      strut.position.set(bx, 3.36, 1.82);
      group.add(strut);
    }
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.78, 0.12),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 })
    );
    signBoard.position.set(0, 3.36, 2.1);
    group.add(signBoard);
  }

  // Warm Glowing Brass Sconce Lanterns Flanking Entrance
  for (const lx of [-0.82, 0.82]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.24), goldMat);
    bracket.position.set(lx, 1.68, 2.38);
    group.add(bracket);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), lanternGlowMat);
    bulb.position.set(lx, 1.82, 2.46);
    bulb.userData.nightGlow = true;
    bulb.userData.dayEmissive = 0.2;
    bulb.userData.nightEmissive = 2.6;
    group.add(bulb);
  }

  // Side Storefront Bay Display Windows with Miniature Cakes & Donuts Inside + Side Awnings + Flower Boxes
  for (const sx of [-1.45, 1.45]) {
    const angle = sx > 0 ? 0.58 : -0.58;
    const winGroup = new THREE.Group();
    winGroup.position.set(sx, 1.32, 1.84);
    winGroup.rotation.y = angle;

    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.98, 0.22), doorMat);
    winGroup.add(winFrame);

    const interiorBack = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.82),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
    );
    interiorBack.position.z = 0.02;
    winGroup.add(interiorBack);

    const miniShowcaseCake = buildCakeMesh(
      { shape: 'round', batter: 'vanilla', tiers: 2, icing: sx < 0 ? 'pink' : 'mint', topping: 'sprinkles', topper: 'cherry' },
      false
    );
    miniShowcaseCake.scale.setScalar(0.24);
    miniShowcaseCake.position.set(0, -0.25, 0.09);
    winGroup.add(miniShowcaseCake);

    const winGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.82, 0.24),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0xffe4b5,
        emissiveIntensity: 0.22,
        roughness: 0.1,
        transparent: true,
        opacity: 0.45,
      })
    );
    winGlass.userData.nightWindow = true;
    winGlass.userData.dayEmissive = 0.15;
    winGlass.userData.nightEmissive = 1.45;
    winGroup.add(winGlass);

    const sideAwning = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 0.48), awningMat);
    sideAwning.position.set(0, 0.56, 0.22);
    sideAwning.rotation.x = 0.32;
    winGroup.add(sideAwning);

    const fBox = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.3), doorMat);
    fBox.position.set(0, -0.58, 0.18);
    winGroup.add(fBox);

    for (let f = -1; f <= 1; f++) {
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 8, 8),
        new THREE.MeshStandardMaterial({ color: f === 0 ? 0xfacc15 : 0xf43f5e, roughness: 0.5 })
      );
      fl.position.set(f * 0.22, -0.42, 0.22);
      winGroup.add(fl);
    }

    group.add(winGroup);
  }

  enableShadows(group, true, true);
  return group;
}

export function buildTownBuildingShop(awningTex: THREE.Texture): THREE.Group {
  const group = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x6c4299, roughness: 0.72, metalness: 0.04 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3e245c, roughness: 0.55, metalness: 0.1 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2e7d6b, roughness: 0.5, metalness: 0.12 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b447, roughness: 0.22, metalness: 0.85 });
  const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.6 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 3.8), trimMat);
  plinth.position.y = 0.14;
  group.add(plinth);

  const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.55, 3.4), wallMat);
  body.position.y = 1.55;
  group.add(body);

  for (const sx of [-1.85, 1.85]) {
    for (const sz of [-1.65, 1.65]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.6, 0.24), trimMat);
      post.position.set(sx, 1.55, sz);
      group.add(post);
    }
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.05, 1.65, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 3.62;
  group.add(roof);

  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 20), trimMat);
  hatBrim.position.y = 4.52;
  group.add(hatBrim);

  const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.52, 0.78, 20), trimMat);
  hatCrown.position.y = 4.95;
  group.add(hatCrown);

  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.16, 20), goldMat);
  hatBand.position.y = 4.66;
  group.add(hatBand);

  const archFrame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.75, 0.18), trimMat);
  archFrame.position.set(0, 1.15, 1.72);
  group.add(archFrame);

  const door = createHingedDoor(1.0, 1.5, 0xc93b5b, 0xe6b447, [0, 0.28, 1.82]);
  group.add(door);

  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.05, 0.8),
    new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.85 })
  );
  mat.position.set(0, 0.03, 2.48);
  group.add(mat);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.15, 0.72), awningMat);
  awning.position.set(0, 2.25, 2.02);
  awning.rotation.x = 0.24;
  group.add(awning);

  enableShadows(group, true, true);
  return group;
}

export function buildTownBuildingPairs(): THREE.Group {
  const group = new THREE.Group();

  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.78, metalness: 0.0 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xc94a3d, roughness: 0.58, metalness: 0.05 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4328, roughness: 0.68, metalness: 0.02 });
  const cloverMat = new THREE.MeshStandardMaterial({ color: 0x3ea355, roughness: 0.42, metalness: 0.05 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdff5ff,
    emissive: 0x9bd7f5,
    emissiveIntensity: 0.28,
    roughness: 0.15,
    metalness: 0.15,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.26, 3.6), woodMat);
  base.position.y = 0.13;
  group.add(base);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(3.7, 2.35, 3.2), plasterMat);
  walls.position.y = 1.44;
  group.add(walls);

  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.2, 0);
  roofShape.lineTo(0, 1.65);
  roofShape.lineTo(2.2, 0);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 3.6,
    bevelEnabled: true,
    bevelSize: 0.06,
    bevelThickness: 0.06,
    bevelSegments: 2,
  });
  roofGeo.center();
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 3.35;
  group.add(roof);

  const door = createHingedDoor(0.92, 1.45, 0x6f4328, 0xfbbf24, [0, 0.26, 1.66]);
  group.add(door);

  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.05, 0.8),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 })
  );
  mat.position.set(0, 0.03, 2.32);
  group.add(mat);

  const crestGroup = new THREE.Group();
  crestGroup.position.set(0, 2.25, 1.72);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const leaf = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 14), cloverMat);
    leaf.rotation.x = Math.PI / 2;
    leaf.position.set(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0);
    crestGroup.add(leaf);
  }
  group.add(crestGroup);

  for (const sx of [-1.15, 1.15]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.72, 0.14), glassMat);
    win.position.set(sx, 1.38, 1.61);
    group.add(win);

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.28), woodMat);
    box.position.set(sx, 0.92, 1.68);
    group.add(box);
  }

  enableShadows(group, true, true);
  return group;
}

// -----------------------------------------------------------------------------
// 4. Composite 3D Cake, Option Props, Gift Box, Dustbin & Bakery Decoratives
// -----------------------------------------------------------------------------
const BATTER_COLORS: Record<CakeBatter, number> = {
  vanilla: 0xfef08a,     // Rich sunny sponge yellow
  chocolate: 0x4b2615,   // Deep dark cocoa sponge
  strawberry: 0xfb7185,  // Bright berry pink sponge
  redvelvet: 0xb91c1c,   // Rich crimson red velvet
  matcha: 0x84cc16,      // Vibrant Uji matcha green
};

const ICING_COLORS: Record<CakeIcing, number> = {
  pink: 0xec4899,        // Vibrant berry cream
  mint: 0x10b981,        // Crisp emerald mint cream
  chocolate: 0x2e1509,   // Glossy dark ganache cream
  lemon: 0xfacc15,       // Bright lemon glaze
  blueberry: 0x3b82f6,   // Vivid blueberry cream
  lavender: 0xa855f7,    // Soft violet lavender cream
  caramel: 0xd97706,     // Warm salted caramel glaze
  creamwhite: 0xfff8f0,  // Classic Chantilly vanilla cream
};

const ICING_HEX_STRINGS: Record<CakeIcing, string> = {
  pink: '#ec4899',
  mint: '#10b981',
  chocolate: '#2e1509',
  lemon: '#facc15',
  blueberry: '#3b82f6',
  lavender: '#a855f7',
  caramel: '#d97706',
  creamwhite: '#fff8f0',
};

export function createCakeLayerGeo(shape: CakeShape, radius: number, height: number): THREE.BufferGeometry {
  if (shape === 'round') {
    return new THREE.CylinderGeometry(radius, radius * 1.03, height, 28);
  }
  if (shape === 'hexagon') {
    return new THREE.CylinderGeometry(radius * 1.04, radius * 1.06, height, 6);
  }
  if (shape === 'star') {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = (i % 2 === 0 ? 1.1 : 0.56) * radius;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: height,
      bevelEnabled: true,
      bevelSize: 0.025,
      bevelThickness: 0.025,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    geo.center();
    return geo;
  }
  if (shape === 'square') {
    // Crisp Rectangular Box Pan (1.22 x 0.82 aspect so Rectangle vs Round is unmistakable)
    const s = new THREE.Shape();
    const rx = radius * 1.06;
    const rz = radius * 0.72;
    const cr = 0.06;
    s.moveTo(-rx + cr, -rz);
    s.lineTo(rx - cr, -rz);
    s.quadraticCurveTo(rx, -rz, rx, -rz + cr);
    s.lineTo(rx, rz - cr);
    s.quadraticCurveTo(rx, rz, rx - cr, rz);
    s.lineTo(-rx + cr, rz);
    s.quadraticCurveTo(-rx, rz, -rx, rz - cr);
    s.lineTo(-rx, -rz + cr);
    s.quadraticCurveTo(-rx, -rz, -rx + cr, -rz);

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: height,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    geo.center();
    return geo;
  }
  const h = new THREE.Shape();
  const sc = radius * 0.062;
  h.moveTo(0, -14 * sc);
  h.bezierCurveTo(-18 * sc, -2 * sc, -18 * sc, 14 * sc, -7 * sc, 14 * sc);
  h.bezierCurveTo(-2 * sc, 14 * sc, 0, 9 * sc, 0, 7 * sc);
  h.bezierCurveTo(0, 9 * sc, 2 * sc, 14 * sc, 7 * sc, 14 * sc);
  h.bezierCurveTo(18 * sc, 14 * sc, 18 * sc, -2 * sc, 0, -14 * sc);
  const geo = new THREE.ExtrudeGeometry(h, {
    depth: height,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function makeIcingMaterial(icing: CakeIcing, pattern: CakePattern = 'solid'): THREE.MeshPhysicalMaterial {
  if (pattern === 'stripes' || pattern === 'polkadots' || pattern === 'checker') {
    const tex = createCakePatternTexture(ICING_HEX_STRINGS[icing], pattern);
    tex.userData.autoDispose = true;
    return new THREE.MeshPhysicalMaterial({
      map: tex,
      roughness: 0.2,
      metalness: 0.02,
      clearcoat: 0.78,
      clearcoatRoughness: 0.16,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color: ICING_COLORS[icing],
    roughness: 0.18,
    metalness: 0.02,
    clearcoat: 0.82,
    clearcoatRoughness: 0.14,
  });
}

function addDripGlaze(group: THREE.Group, shape: CakeShape, radius: number, topY: number, icing: CakeIcing) {
  const dripColor = icing === 'chocolate' ? 0xfbbf24 : 0x2e1509;
  const dripMat = new THREE.MeshPhysicalMaterial({ color: dripColor, roughness: 0.14, clearcoat: 0.9 });
  const count = 12;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const rx = shape === 'square' ? radius * 0.98 : radius * 0.92;
    const rz = shape === 'square' ? radius * 0.68 : radius * 0.92;
    const h = 0.14 + (i % 3) * 0.06;
    const drip = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, h, 4, 8), dripMat);
    drip.position.set(Math.cos(a) * rx, topY - h * 0.45, Math.sin(a) * rz);
    group.add(drip);
  }
}

export function buildCakeMesh(spec: Partial<CakeSpec>, includePlate = true): THREE.Group {
  const group = new THREE.Group();

  if (includePlate) {
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.18, metalness: 0.08 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 0.8 });
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 0.95, 0.1, 28), plateMat);
    plate.position.y = 0.05;
    group.add(plate);

    const plateRim = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.03, 8, 28), rimMat);
    plateRim.rotation.x = Math.PI / 2;
    plateRim.position.y = 0.095;
    group.add(plateRim);
  }

  if (!spec.shape) {
    enableShadows(group, true, true);
    return group;
  }

  const shape = spec.shape;
  const tiers = spec.tiers ?? 1;
  const pattern = spec.pattern ?? 'solid';
  let currentY = includePlate ? 0.1 : 0;

  const panMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.82 });
  const panGeo = createCakeLayerGeo(shape, 0.88, 0.15);
  const pan = new THREE.Mesh(panGeo, panMat);
  pan.position.y = currentY + 0.075;
  group.add(pan);
  currentY += 0.15;

  const tierRadii = tiers === 3 ? [0.84, 0.62, 0.42] : tiers === 2 ? [0.82, 0.56] : [0.82];
  const tierHeights = tiers === 3 ? [0.36, 0.3, 0.24] : tiers === 2 ? [0.42, 0.34] : [0.44];

  if (spec.batter) {
    const batterMat = new THREE.MeshStandardMaterial({
      color: BATTER_COLORS[spec.batter],
      roughness: 0.82,
      metalness: 0.0,
    });
    const icingMat = spec.icing ? makeIcingMaterial(spec.icing, pattern) : null;

    tierRadii.forEach((tr, idx) => {
      const th = tierHeights[idx];
      const tierGeo = createCakeLayerGeo(shape, tr, th);
      const tierMesh = new THREE.Mesh(tierGeo, batterMat);
      tierMesh.position.y = currentY + th / 2;
      group.add(tierMesh);
      currentY += th;

      if (icingMat && spec.icing) {
        const ih = idx === 0 ? 0.16 : 0.13;
        const icingMesh = new THREE.Mesh(createCakeLayerGeo(shape, tr + 0.045, ih), icingMat);
        icingMesh.position.y = currentY + ih * 0.35;
        group.add(icingMesh);

        if (idx === 0) {
          const puffCount = 12;
          for (let i = 0; i < puffCount; i++) {
            const a = (i / puffCount) * Math.PI * 2;
            const rx = shape === 'square' ? tr * 0.98 : tr * 0.95;
            const rz = shape === 'square' ? tr * 0.68 : tr * 0.95;
            const puff = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), icingMat);
            puff.position.set(Math.cos(a) * rx, currentY + ih * 0.85, Math.sin(a) * rz);
            group.add(puff);
          }
        }
        if (pattern === 'drip') {
          addDripGlaze(group, shape, tr + 0.04, currentY + ih * 0.4, spec.icing);
        }
        currentY += ih * 0.85;
      }
    });
  }

  const topRadius = tiers === 3 ? 0.34 : tiers === 2 ? 0.44 : 0.66;
  if (spec.topping && spec.topping !== 'none') {
    addCakeTopping(group, spec.topping, currentY, topRadius);
  }
  if (spec.topper && spec.topper !== 'none') {
    addCakeTopper(group, spec.topper, currentY);
  }

  // Piped Writing Plaque on Front-Top of Cake
  if (spec.cakeText && spec.cakeText.trim().length > 0) {
    const writingTex = createCakeWritingTexture(spec.cakeText);
    writingTex.userData.autoDispose = true;
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.045, 0.24),
      new THREE.MeshStandardMaterial({ map: writingTex, roughness: 0.35 })
    );
    plaque.position.set(0, currentY + 0.035, topRadius * 0.56);
    plaque.rotation.x = 0.22;
    group.add(plaque);
  }

  // Inserted Upright Greeting Card on Cake Pick!
  if (spec.cakeCard && spec.cakeCard !== 'none') {
    const cardTex = createCakeCardTexture(spec.cakeCard, spec.cakeText ?? '');
    cardTex.userData.autoDispose = true;
    const pickMat = new THREE.MeshStandardMaterial({ color: 0xe6b447, roughness: 0.3, metalness: 0.7 });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), pickMat);
    stick.position.set(-topRadius * 0.38, currentY + 0.21, -topRadius * 0.24);
    group.add(stick);

    const cardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.4, 0.035),
      new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.42 })
    );
    cardMesh.position.set(-topRadius * 0.38, currentY + 0.46, -topRadius * 0.24);
    cardMesh.rotation.y = 0.22;
    group.add(cardMesh);
  }

  enableShadows(group, true, true);
  return group;
}

function addCakeTopping(group: THREE.Group, topping: CakeTopping, y: number, radius: number) {
  if (topping === 'sprinkles') {
    const colors = [0xff1e56, 0x2563eb, 0xfacc15, 0x10b981, 0xffffff];
    const geo = new THREE.CapsuleGeometry(0.032, 0.085, 4, 6);
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2 + (i % 3) * 0.2;
      const dist = (0.28 + ((i * 37) % 10) * 0.065) * radius;
      const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.3 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(Math.cos(angle) * dist, y + 0.03, Math.sin(angle) * dist);
      m.rotation.set(Math.PI / 2, angle, 0.4);
      group.add(m);
    }
  } else if (topping === 'chips') {
    const mat = new THREE.MeshStandardMaterial({ color: 0x2b1409, roughness: 0.35 });
    const geo = new THREE.ConeGeometry(0.065, 0.11, 8);
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const dist = (0.38 + (i % 2) * 0.32) * radius;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(Math.cos(angle) * dist, y + 0.05, Math.sin(angle) * dist);
      group.add(m);
    }
  } else if (topping === 'swirl') {
    const mat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.25 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dollop = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), mat);
      dollop.position.set(Math.cos(a) * radius * 0.68, y + 0.05, Math.sin(a) * radius * 0.68);
      dollop.scale.set(1, 0.8, 1);
      group.add(dollop);
    }
  } else if (topping === 'berries') {
    const redMat = new THREE.MeshPhysicalMaterial({ color: 0xe11d48, roughness: 0.2, clearcoat: 0.7 });
    const blueMat = new THREE.MeshPhysicalMaterial({ color: 0x2563eb, roughness: 0.2, clearcoat: 0.7 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const berry = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 10, 10),
        i % 2 === 0 ? redMat : blueMat
      );
      berry.position.set(Math.cos(a) * radius * 0.68, y + 0.06, Math.sin(a) * radius * 0.68);
      group.add(berry);
    }
  } else if (topping === 'macarons') {
    const macColors = [0xf472b6, 0x34d399, 0xfde047, 0xc084fc];
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.3 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const shellMat = new THREE.MeshStandardMaterial({ color: macColors[i % macColors.length], roughness: 0.35 });
      const mac = new THREE.Group();
      mac.position.set(Math.cos(a) * radius * 0.66, y + 0.07, Math.sin(a) * radius * 0.66);
      mac.rotation.y = a;
      mac.rotation.x = 0.25;
      const topShell = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.1, 0.04, 12), shellMat);
      topShell.position.y = 0.035;
      const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 12), creamMat);
      const botShell = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.095, 0.04, 12), shellMat);
      botShell.position.y = -0.035;
      mac.add(topShell, fill, botShell);
      group.add(mac);
    }
  } else if (topping === 'oreos') {
    const cookieMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.65 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const oreo = new THREE.Group();
      oreo.position.set(Math.cos(a) * radius * 0.64, y + 0.07, Math.sin(a) * radius * 0.64);
      oreo.rotation.y = a;
      oreo.rotation.x = 0.65;
      const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.028, 12), cookieMat);
      c1.position.y = 0.028;
      const cr = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.024, 12), creamMat);
      const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.028, 12), cookieMat);
      c2.position.y = -0.028;
      oreo.add(c1, cr, c2);
      group.add(oreo);
    }
  }
}

function addCakeTopper(group: THREE.Group, topper: CakeTopper, y: number) {
  if (topper === 'cherry') {
    const cherry = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 16, 16),
      new THREE.MeshPhysicalMaterial({ color: 0xd91c34, roughness: 0.16, clearcoat: 0.85 })
    );
    cherry.position.y = y + 0.15;
    group.add(cherry);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.24, 6),
      new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.6 })
    );
    stem.position.set(0.05, y + 0.32, 0);
    stem.rotation.z = -0.35;
    group.add(stem);
  } else if (topper === 'candle') {
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.44, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.4 })
    );
    candle.position.y = y + 0.22;
    group.add(candle);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.058, 0.16, 10),
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xff9f1c,
        emissiveIntensity: 1.3,
        roughness: 0.2,
      })
    );
    flame.name = 'candleFlame';
    flame.position.y = y + 0.52;
    group.add(flame);
  } else if (topper === 'star') {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.21 : 0.09;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    const starGeo = new THREE.ExtrudeGeometry(s, {
      depth: 0.06,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.015,
    });
    starGeo.center();
    const star = new THREE.Mesh(
      starGeo,
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.6 })
    );
    star.position.y = y + 0.23;
    group.add(star);
  } else if (topper === 'crown') {
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.85 });
    const gemMat = new THREE.MeshPhysicalMaterial({ color: 0xe11d48, roughness: 0.12, clearcoat: 0.9 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.18, 6), goldMat);
    band.position.y = y + 0.1;
    group.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.13, 6), goldMat);
      tip.position.set(Math.cos(a) * 0.17, y + 0.22, Math.sin(a) * 0.17);
      group.add(tip);
    }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), gemMat);
    gem.position.y = y + 0.18;
    group.add(gem);
  } else if (topper === 'flower') {
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.35 });
    const centerMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), petalMat);
      petal.scale.set(1.2, 0.55, 0.85);
      petal.position.set(Math.cos(a) * 0.13, y + 0.1, Math.sin(a) * 0.13);
      group.add(petal);
    }
    const center = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), centerMat);
    center.position.y = y + 0.12;
    group.add(center);
  } else if (topper === 'bow') {
    const bowMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.28, metalness: 0.12 });
    for (const sx of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.042, 8, 16), bowMat);
      loop.position.set(sx * 0.13, y + 0.14, 0);
      loop.rotation.y = sx * 0.45;
      group.add(loop);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), bowMat);
    knot.position.y = y + 0.14;
    group.add(knot);
  }
}

export type CakeOptionCategory =
  | 'shape'
  | 'batter'
  | 'tiers'
  | 'icing'
  | 'pattern'
  | 'topping'
  | 'topper'
  | 'card';

export function buildCakeOptionProp(category: CakeOptionCategory, value: string): THREE.Group {
  const g = new THREE.Group();

  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.22, metalness: 0.85 });

  // Steps 1 & 2 (Shape pan & Batter fill): keep the clean original design
  if (category === 'shape' || category === 'batter') {
    const coaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.42, 0.06, 20),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })
    );
    coaster.position.y = 0.03;
    g.add(coaster);

    if (category === 'shape') {
      const panMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.72 });
      const geo = createCakeLayerGeo(value as CakeShape, 0.3, 0.14);
      const mesh = new THREE.Mesh(geo, panMat);
      mesh.position.y = 0.14;
      g.add(mesh);
    } else {
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.18, 0.22, 18),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.25 })
      );
      bowl.position.y = 0.18;
      g.add(bowl);

      const fill = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.26, 0.07, 16),
        new THREE.MeshStandardMaterial({
          color: BATTER_COLORS[value as CakeBatter],
          roughness: 0.45,
        })
      );
      fill.position.y = 0.28;
      g.add(fill);
    }

    enableShadows(g, true, true);
    return g;
  }

  // Steps 3, 4, 5, 6: fancy high-contrast 3-layer pedestal (porcelain base + velvet dark insert + gold bezel rim)
  const darkSlateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.18 });
  const creamPorcelainMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.28, metalness: 0.05 });

  const coasterBase = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.48, 0.08, 22), creamPorcelainMat);
  coasterBase.position.y = 0.04;
  g.add(coasterBase);

  const velvetPad = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.39, 0.03, 22), darkSlateMat);
  velvetPad.position.y = 0.09;
  g.add(velvetPad);

  const goldBezel = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.026, 8, 24), goldMat);
  goldBezel.rotation.x = Math.PI / 2;
  goldBezel.position.y = 0.095;
  g.add(goldBezel);

  if (category === 'tiers') {
    const count = value === '3' ? 3 : value === '2' ? 2 : 1;
    const standStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.12, 12), goldMat);
    standStem.position.y = 0.16;
    g.add(standStem);

    const spongeMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.52 });
    const frostRimMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.32 });

    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.29, 0.13, 18), spongeMat);
    b1.position.y = 0.27;
    g.add(b1);
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.024, 6, 18), frostRimMat);
    r1.rotation.x = Math.PI / 2;
    r1.position.y = 0.33;
    g.add(r1);

    if (count >= 2) {
      const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.12, 18), spongeMat);
      b2.position.y = 0.4;
      g.add(b2);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 6, 16), frostRimMat);
      r2.rotation.x = Math.PI / 2;
      r2.position.y = 0.46;
      g.add(r2);
    }
    if (count === 3) {
      const b3 = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.11, 18), spongeMat);
      b3.position.y = 0.52;
      g.add(b3);
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), goldMat);
      pearl.position.y = 0.6;
      g.add(pearl);
    }
  } else if (category === 'icing') {
    const tub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.21, 0.24, 18),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22 })
    );
    tub.position.y = 0.22;
    g.add(tub);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.25, 0.05, 18), goldMat);
    band.position.y = 0.31;
    g.add(band);

    const icingColor = ICING_COLORS[value as CakeIcing];
    const swirlMat = new THREE.MeshPhysicalMaterial({
      color: icingColor,
      roughness: 0.16,
      clearcoat: 0.85,
    });
    const swirlBase = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.075, 10, 18), swirlMat);
    swirlBase.rotation.x = Math.PI / 2;
    swirlBase.position.y = 0.38;
    g.add(swirlBase);

    const swirlPeak = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.28, 16), swirlMat);
    swirlPeak.position.y = 0.52;
    g.add(swirlPeak);
  } else if (category === 'pattern') {
    const pat = value as CakePattern;
    const mat = makeIcingMaterial('pink', pat);
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.31, 0.28, 20), mat);
    dome.position.y = 0.24;
    g.add(dome);

    const border = new THREE.Mesh(
      new THREE.TorusGeometry(0.29, 0.032, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
    );
    border.rotation.x = Math.PI / 2;
    border.position.y = 0.38;
    g.add(border);

    if (pat === 'drip') {
      addDripGlaze(g, 'round', 0.3, 0.34, 'pink');
    }
  } else if (category === 'topping') {
    if (value === 'none') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.038, 10, 18), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.14;
      g.add(ring);
    } else if (value === 'sprinkles') {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.36, 16),
        new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, roughness: 0.12, clearcoat: 0.8 })
      );
      jar.position.y = 0.28;
      g.add(jar);
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.21, 0.09, 16),
        new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.28 })
      );
      cap.position.y = 0.48;
      g.add(cap);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), goldMat);
      finial.position.y = 0.56;
      g.add(finial);
      addCakeTopping(g, 'sprinkles', 0.52, 0.22);
    } else {
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.18, 0.13, 16), goldMat);
      dish.position.y = 0.16;
      g.add(dish);
      addCakeTopping(g, value as CakeTopping, 0.22, 0.25);
    }
  } else if (category === 'topper') {
    if (value === 'none') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.038, 10, 18), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.14;
      g.add(ring);
    } else {
      const miniStand = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.08, 14), goldMat);
      miniStand.position.y = 0.13;
      g.add(miniStand);
      addCakeTopper(g, value as CakeTopper, 0.17);
    }
  } else if (category === 'card') {
    if (value === 'none') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.038, 10, 18), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.14;
      g.add(ring);
    } else {
      const cardTex = createCakeCardTexture(value as Exclude<CakeCardType, 'none'>, 'Purble');
      cardTex.userData.autoDispose = true;
      const holderBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.08, 12), goldMat);
      holderBase.position.y = 0.13;
      g.add(holderBase);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8), goldMat);
      stick.position.y = 0.25;
      g.add(stick);
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.3, 0.03),
        new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.4 })
      );
      card.position.y = 0.44;
      g.add(card);
    }
  }

  enableShadows(g, true, true);
  return g;
}

export function buildGiftWrappedCake(ribbonColor = 0xec4899): THREE.Group {
  const g = new THREE.Group();

  const boxMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.45, metalness: 0.04 });
  const ribbonMat = new THREE.MeshStandardMaterial({ color: ribbonColor, roughness: 0.28, metalness: 0.12 });

  const box = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.35, 1.75), boxMat);
  box.position.y = 0.675;
  g.add(box);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.26, 1.86), boxMat);
  lid.position.y = 1.35;
  g.add(lid);

  const ribX = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.48, 0.22), ribbonMat);
  ribX.position.y = 0.76;
  g.add(ribX);

  const ribZ = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.48, 1.9), ribbonMat);
  ribZ.position.y = 0.76;
  g.add(ribZ);

  for (let i = 0; i < 4; i++) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16), ribbonMat);
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    loop.position.set(Math.cos(a) * 0.2, 1.56, Math.sin(a) * 0.2);
    loop.rotation.y = -a;
    loop.rotation.x = 0.5;
    g.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), ribbonMat);
  knot.position.y = 1.56;
  g.add(knot);

  enableShadows(g, true, true);
  return g;
}

export function buildBakeryDustbin(): THREE.Group {
  const g = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.32, metalness: 0.68 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.4 });
  const pedalMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.2 });

  const binBody = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.62, 1.45, 20), bodyMat);
  binBody.position.y = 0.725;
  g.add(binBody);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.05, 8, 20), trimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.45;
  g.add(rim);

  const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.24), pedalMat);
  pedal.position.set(0, 0.06, 0.72);
  g.add(pedal);

  const lidPivot = new THREE.Group();
  lidPivot.name = 'dustbinLid';
  lidPivot.position.set(0, 1.47, -0.75);

  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.79, 0.18, 20), bodyMat);
  lid.position.set(0, 0.08, 0.75);
  lidPivot.add(lid);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.1), trimMat);
  handle.position.set(0, 0.2, 0.75);
  lidPivot.add(handle);

  g.add(lidPivot);
  enableShadows(g, true, true);
  return g;
}

// -----------------------------------------------------------------------------
// 5. Sculpted Composite 3D Purble Character (Lathe organic silhouette + expressive face)
// -----------------------------------------------------------------------------
export const SHOP_TRAIT_NAMES: Record<keyof ShopCharacterSpec, string[]> = {
  hat: ['Crimson Beret', 'Emerald Cap', 'Cobalt Top Hat', 'Sunny Crown', 'Violet Wizard'],
  eyes: ['Ruby Specs', 'Mint Wink', 'Sapphire Round', 'Amber Star', 'Plum Monocle'],
  nose: ['Coral Button', 'Lime Bulb', 'Sky Triangle', 'Gold Snout', 'Berry Drop'],
  mouth: ['Rose Smile', 'Clover Grin', 'Azure Whistle', 'Honey Mustache', 'Grape Smirk'],
  outfit: ['Ruby Bowtie', 'Mint Scarf', 'Navy Vest', 'Gold Collar', 'Violet Cape'],
};

const VARIANT_COLORS = [0xe11d48, 0x10b981, 0x2563eb, 0xf59e0b, 0x7c3aed];

// Organic pear-shaped Purble body silhouette via LatheGeometry (clean symmetrical lower front curve)
const PURBLE_BODY_POINTS: THREE.Vector2[] = [
  new THREE.Vector2(0.0, 0.0),
  new THREE.Vector2(0.34, 0.018),
  new THREE.Vector2(0.5, 0.14),
  new THREE.Vector2(0.56, 0.36),
  new THREE.Vector2(0.55, 0.62),
  new THREE.Vector2(0.47, 0.84),
  new THREE.Vector2(0.43, 0.96),
  new THREE.Vector2(0.54, 1.18),
  new THREE.Vector2(0.58, 1.43),
  new THREE.Vector2(0.5, 1.69),
  new THREE.Vector2(0.31, 1.85),
  new THREE.Vector2(0.0, 1.9),
];

export function buildPurbleCharacter(
  spec: ShopCharacterSpec,
  activeSlots: (keyof ShopCharacterSpec)[],
  scale = 1,
  skinHex = 0x7c3aed,
  withLimbs = false,
  isChef = false
): THREE.Group {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    roughness: 0.48,
    metalness: 0.03,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: isChef ? 0xffffff : 0xfaf5ff,
    roughness: 0.65,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x2e1f18,
    roughness: 0.35,
    metalness: 0.15,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.45,
  });

  const yOffset = withLimbs ? 0.34 : 0.12;

  if (!withLimbs) {
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.72, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.45, metalness: 0.15 })
    );
    plinth.position.y = 0.07;
    group.add(plinth);
  } else {
    for (const [name, sx] of [
      ['leftLeg', -0.22],
      ['rightLeg', 0.22],
    ] as const) {
      const legPivot = new THREE.Group();
      legPivot.name = name;
      legPivot.position.set(sx, 0.44, 0);

      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.24, 6, 10), skinMat);
      leg.position.y = -0.11;
      legPivot.add(leg);

      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 12), gloveMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.25;
      legPivot.add(cuff);

      const boot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), bootMat);
      boot.scale.set(0.95, 0.65, 1.45);
      boot.position.set(0, -0.34, 0.06);
      legPivot.add(boot);

      group.add(legPivot);
    }

    for (const [name, sx] of [
      ['leftArm', -0.56],
      ['rightArm', 0.56],
    ] as const) {
      const armPivot = new THREE.Group();
      armPivot.name = name;
      armPivot.position.set(sx, 0.92 + yOffset, 0);

      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.3, 6, 10), skinMat);
      arm.position.set(0, -0.15, 0);
      arm.rotation.z = sx > 0 ? -0.28 : 0.28;
      armPivot.add(arm);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 12), gloveMat);
      hand.position.set(sx > 0 ? 0.09 : -0.09, -0.34, 0.04);
      armPivot.add(hand);

      group.add(armPivot);
    }
  }

  // Sculpted organic pear-shaped Purble body + head
  const bodyGeo = new THREE.LatheGeometry(PURBLE_BODY_POINTS, 28);
  const bodyMesh = new THREE.Mesh(bodyGeo, skinMat);
  bodyMesh.position.y = yOffset;
  group.add(bodyMesh);

  // Clean sculpted chest/belly bib kept strictly above the bottom curvature for smooth, consistent front profile
  const bellyPatch = new THREE.Mesh(new THREE.SphereGeometry(0.38, 22, 18), bellyMat);
  bellyPatch.scale.set(0.84, 0.78, 0.32);
  bellyPatch.position.set(0, 0.56 + yOffset, 0.49);
  group.add(bellyPatch);

  // Cute rounded side ears / cheek puffs
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), skinMat);
    ear.scale.set(0.75, 1.0, 0.6);
    ear.position.set(sx * 0.56, 1.44 + yOffset, -0.02);
    group.add(ear);

    const cheek = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.7 })
    );
    cheek.scale.set(1.1, 0.65, 0.45);
    cheek.position.set(sx * 0.34, 1.27 + yOffset, 0.46);
    group.add(cheek);
  }

  // Outfit accessory (bowties, scarves, vests, collars)
  const outfitColor = isChef
    ? 0xe11d48
    : VARIANT_COLORS[spec.outfit % VARIANT_COLORS.length];
  const outfitMat = new THREE.MeshStandardMaterial({
    color: outfitColor,
    roughness: 0.42,
    metalness: 0.12,
  });
  const goldBtnMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.22,
    metalness: 0.85,
  });

  if (activeSlots.includes('outfit')) {
    if (isChef || spec.outfit === 0) {
      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 4), outfitMat);
        wing.rotation.z = sx * (Math.PI / 2);
        wing.position.set(sx * 0.12, 0.94 + yOffset, 0.48);
        group.add(wing);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), outfitMat);
      knot.position.set(0, 0.94 + yOffset, 0.5);
      group.add(knot);
    } else if (spec.outfit === 1) {
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.095, 10, 22), outfitMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 0.96 + yOffset;
      group.add(scarf);
    } else {
      for (const by of [0.66, 0.48]) {
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 12), goldBtnMat);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(0, by + yOffset, 0.61);
        group.add(btn);
      }
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.065, 8, 22), outfitMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.95 + yOffset;
      group.add(collar);
    }
  }

  // Expressive Eyes with catchlight specular dots & brows
  const eyeColor = VARIANT_COLORS[spec.eyes % VARIANT_COLORS.length];
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15 });
  const irisMat = new THREE.MeshStandardMaterial({ color: eyeColor, roughness: 0.18, metalness: 0.1 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.6 });

  for (const sx of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 16), whiteMat);
    sclera.position.set(sx * 0.21, 1.47 + yOffset, 0.47);
    group.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 14), irisMat);
    iris.position.set(sx * 0.21, 1.47 + yOffset, 0.54);
    group.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), pupilMat);
    pupil.position.set(sx * 0.21, 1.47 + yOffset, 0.59);
    group.add(pupil);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), whiteMat);
    catchlight.position.set(sx * 0.21 + 0.03, 1.5 + yOffset, 0.62);
    group.add(catchlight);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.12, 4, 8), browMat);
    brow.rotation.z = Math.PI / 2 + sx * -0.15;
    brow.position.set(sx * 0.21, 1.63 + yOffset, 0.5);
    group.add(brow);

    if (spec.eyes === 0 || (spec.eyes === 4 && sx === 1)) {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.024, 8, 18), goldBtnMat);
      frame.position.set(sx * 0.21, 1.47 + yOffset, 0.55);
      group.add(frame);
    }
  }

  // Nose
  const noseColor = VARIANT_COLORS[spec.nose % VARIANT_COLORS.length];
  const noseMat = new THREE.MeshStandardMaterial({ color: noseColor, roughness: 0.3 });
  if (spec.nose === 2) {
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.22, 12), noseMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.32 + yOffset, 0.61);
    group.add(nose);
  } else if (spec.nose === 3) {
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.22, 12), noseMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.32 + yOffset, 0.61);
    group.add(nose);
  } else {
    const r = spec.nose === 1 ? 0.125 : 0.092;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 14), noseMat);
    nose.position.set(0, 1.32 + yOffset, 0.58);
    group.add(nose);
  }

  // Mouth
  const mouthColor = VARIANT_COLORS[spec.mouth % VARIANT_COLORS.length];
  const mouthMat = new THREE.MeshStandardMaterial({ color: mouthColor, roughness: 0.35 });
  if (spec.mouth === 2) {
    const oMouth = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.03, 8, 16), mouthMat);
    oMouth.position.set(0, 1.15 + yOffset, 0.53);
    group.add(oMouth);
  } else if (spec.mouth === 3) {
    for (const sx of [-1, 1]) {
      const stache = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.14, 4, 8), mouthMat);
      stache.rotation.z = sx * 1.2;
      stache.position.set(sx * 0.11, 1.17 + yOffset, 0.54);
      group.add(stache);
    }
  } else {
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.036, 8, 16, Math.PI), mouthMat);
    smile.rotation.z = Math.PI;
    smile.position.set(0, 1.19 + yOffset, 0.53);
    group.add(smile);
  }

  // Hat (or Chef Toque when isChef)
  if (isChef) {
    const chefWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.4, 0.28, 20), chefWhite);
    band.position.y = 1.92 + yOffset;
    group.add(band);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.48, 18, 14), chefWhite);
    puff.scale.set(1.05, 0.78, 1.05);
    puff.position.y = 2.22 + yOffset;
    group.add(puff);
  } else {
    const hatColor = VARIANT_COLORS[spec.hat % VARIANT_COLORS.length];
    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.42, metalness: 0.1 });

    if (spec.hat === 0) {
      const beret = new THREE.Mesh(new THREE.SphereGeometry(0.48, 20, 14), hatMat);
      beret.scale.set(1.15, 0.38, 1.15);
      beret.position.set(0.06, 1.88 + yOffset, 0);
      beret.rotation.z = -0.18;
      group.add(beret);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), hatMat);
      stem.position.set(0.08, 2.08 + yOffset, 0);
      group.add(stem);
    } else if (spec.hat === 1) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        hatMat
      );
      dome.position.y = 1.76 + yOffset;
      group.add(dome);
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 0.06, 16, 1, false, -0.8, 1.6),
        hatMat
      );
      visor.position.set(0, 1.78 + yOffset, 0.16);
      group.add(visor);
    } else if (spec.hat === 2) {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.07, 22), hatMat);
      brim.position.y = 1.86 + yOffset;
      group.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.37, 0.56, 22), hatMat);
      crown.position.y = 2.16 + yOffset;
      group.add(crown);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 22), goldBtnMat);
      band.position.y = 1.95 + yOffset;
      group.add(band);
    } else if (spec.hat === 3) {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 0.34, 6), goldBtnMat);
      crown.position.y = 1.96 + yOffset;
      group.add(crown);
    } else {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.06, 22), hatMat);
      brim.position.y = 1.85 + yOffset;
      group.add(brim);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 22), hatMat);
      cone.position.y = 2.28 + yOffset;
      group.add(cone);
    }
  }

  group.scale.setScalar(scale);
  enableShadows(group, true, true);
  return group;
}

// -----------------------------------------------------------------------------
// 6. First-Person Baker Hands & Held Ingredient Props (for Camera View)
// -----------------------------------------------------------------------------
export interface FirstPersonHandsRig {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  rightHoldAnchor: THREE.Group;
  sleeveMats: THREE.MeshStandardMaterial[];
}

export function buildFirstPersonHands(sleeveColor = 0x7c3aed): FirstPersonHandsRig {
  const root = new THREE.Group();
  const sleeveMats: THREE.MeshStandardMaterial[] = [];

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: sleeveColor,
    roughness: 0.5,
    metalness: 0.04,
  });
  sleeveMats.push(sleeveMat);

  const cuffMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 });

  const makeArm = (side: -1 | 1): { arm: THREE.Group; holdAnchor: THREE.Group } => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.44, -0.34, -0.58);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.24, 6, 12), sleeveMat);
    forearm.rotation.x = Math.PI / 2 - 0.35;
    forearm.rotation.z = side * 0.22;
    forearm.position.set(side * 0.04, -0.06, 0.14);
    arm.add(forearm);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.018, 8, 16), cuffMat);
    cuff.rotation.x = -0.35;
    cuff.position.set(0, -0.01, 0.01);
    arm.add(cuff);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), gloveMat);
    palm.scale.set(1.05, 0.72, 1.18);
    palm.position.set(0, 0.01, -0.07);
    arm.add(palm);

    // Thumb + 4 rounded fingers
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.045, 4, 8), gloveMat);
    thumb.position.set(-side * 0.058, 0.025, -0.07);
    thumb.rotation.z = side * 0.7;
    thumb.rotation.x = 0.6;
    arm.add(thumb);

    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.045, 4, 8), gloveMat);
      const offset = (i - 1.5) * 0.026;
      f.position.set(offset, 0.015, -0.145);
      f.rotation.x = Math.PI / 2 - 0.35;
      arm.add(f);
    }

    const holdAnchor = new THREE.Group();
    holdAnchor.position.set(-side * 0.02, 0.06, -0.15);
    arm.add(holdAnchor);

    return { arm, holdAnchor };
  };

  const left = makeArm(-1);
  const right = makeArm(1);
  root.add(left.arm);
  root.add(right.arm);

  return {
    root,
    leftArm: left.arm,
    rightArm: right.arm,
    rightHoldAnchor: right.holdAnchor,
    sleeveMats,
  };
}

export function buildHeldIngredientProp(
  category: CakeOptionCategory,
  value: string
): THREE.Group {
  const g = new THREE.Group();

  if (category === 'icing' || category === 'pattern') {
    const icingColor = ICING_COLORS[value as CakeIcing] ?? 0xec4899;
    const bagMat = new THREE.MeshPhysicalMaterial({
      color: icingColor,
      roughness: 0.2,
      clearcoat: 0.75,
    });
    const bag = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.24, 14), bagMat);
    bag.rotation.x = Math.PI * 0.78;
    bag.position.set(0, 0.02, -0.02);
    g.add(bag);

    const nozzle = new THREE.Mesh(
      new THREE.ConeGeometry(0.026, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 })
    );
    nozzle.rotation.x = Math.PI * 0.78;
    nozzle.position.set(0, -0.05, -0.12);
    g.add(nozzle);
  } else if (category === 'batter') {
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.07, 0.09, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
    );
    g.add(bowl);
    const fill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.03, 14),
      new THREE.MeshStandardMaterial({ color: BATTER_COLORS[value as CakeBatter] ?? 0xfef08a, roughness: 0.45 })
    );
    fill.position.y = 0.04;
    g.add(fill);
  } else if (category === 'topping') {
    if (value === 'none') return g;
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.14, 14),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.15, metalness: 0.1 })
    );
    g.add(jar);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.072, 0.035, 14),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.3 })
    );
    cap.position.y = 0.085;
    g.add(cap);
  } else if (category === 'shape') {
    const panMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.22, metalness: 0.85 });
    const mesh = new THREE.Mesh(createCakeLayerGeo(value as CakeShape, 0.12, 0.05), panMat);
    g.add(mesh);
  } else if (category === 'tiers') {
    const cake = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.07, 14),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.65 })
    );
    g.add(cake);
  } else if (category === 'card' && value !== 'none') {
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.1, 0.015),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 })
    );
    g.add(card);
  } else if (category === 'topper' && value !== 'none') {
    addCakeTopper(g, value as CakeTopper, -0.04);
    g.scale.setScalar(0.55);
  }

  return g;
}

// -----------------------------------------------------------------------------
// 7. Rich Bakery Shop Furniture & Decoratives (grounded at y = 0)
// -----------------------------------------------------------------------------
export function buildBistroChair(cushionColor = 0xf472b6): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.7 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: cushionColor, roughness: 0.72 });

  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.09, 18), cushionMat);
  seat.position.y = 0.72;
  g.add(seat);

  for (const [lx, lz] of [
    [-0.26, -0.26],
    [0.26, -0.26],
    [-0.26, 0.26],
    [0.26, 0.26],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.72, 8), metalMat);
    leg.position.set(lx, 0.36, lz);
    g.add(leg);
  }

  for (const bx of [-0.28, 0.28]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.76, 8), metalMat);
    post.position.set(bx, 1.1, -0.32);
    g.add(post);
  }
  const backRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 8, 16, Math.PI), metalMat);
  backRing.position.set(0, 1.32, -0.32);
  g.add(backRing);

  enableShadows(g, true, true);
  return g;
}

export function buildCashRegister(): THREE.Group {
  const g = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.24, metalness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.75), darkMat);
  base.position.y = 0.11;
  g.add(base);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.44, 0.52), brassMat);
  body.position.set(0, 0.44, -0.06);
  g.add(body);

  const keySlope = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.32), paperMat);
  keySlope.position.set(0, 0.28, 0.24);
  keySlope.rotation.x = 0.35;
  g.add(keySlope);

  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.05), brassMat);
  flag.position.set(0, 0.78, -0.14);
  g.add(flag);

  enableShadows(g, true, true);
  return g;
}

export function buildWallShelfWithJars(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.65 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.12,
    transparent: true,
    opacity: 0.55,
  });

  const plank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.65), woodMat);
  g.add(plank);

  for (const bx of [-1.25, 1.25]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 0.52), woodMat);
    bracket.position.set(bx, -0.22, -0.05);
    g.add(bracket);
  }

  const jarContents = [0xf43f5e, 0xfacc15, 0x38bdf8, 0x34d399, 0xa855f7];
  jarContents.forEach((col, i) => {
    const x = -1.15 + i * 0.58;
    const fill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.26, 12),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 })
    );
    fill.position.set(x, 0.2, 0);
    g.add(fill);

    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.38, 12), glassMat);
    jar.position.set(x, 0.25, 0);
    g.add(jar);

    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 12), woodMat);
    lid.position.set(x, 0.46, 0);
    g.add(lid);
  });

  enableShadows(g, true, true);
  return g;
}

export function buildWallClock(): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.45 });
  const faceMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.35 });
  const handMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 });

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.14, 24), frameMat);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);

  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.16, 24), faceMat);
  face.rotation.x = Math.PI / 2;
  g.add(face);

  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.04), handMat);
  minHand.position.set(0, 0.14, 0.09);
  g.add(minHand);

  const hrHand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.04), handMat);
  hrHand.position.set(0.1, 0, 0.09);
  g.add(hrHand);

  enableShadows(g, true, false);
  return g;
}

export function buildPottedBakeryPlant(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.72 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.25, 0.52, 16), potMat);
  pot.position.y = 0.26;
  g.add(pot);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.045, 8, 18), potMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.52;
  g.add(rim);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 14), soilMat);
  soil.position.y = 0.5;
  g.add(soil);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), leafMat);
    leaf.scale.set(0.75, 1.35, 0.45);
    leaf.position.set(Math.cos(a) * 0.2, 0.78 + (i % 2) * 0.15, Math.sin(a) * 0.2);
    leaf.rotation.z = -Math.cos(a) * 0.45;
    leaf.rotation.x = Math.sin(a) * 0.45;
    g.add(leaf);
  }

  g.scale.setScalar(scale);
  enableShadows(g, true, true);
  return g;
}

export function buildRollingPinProp(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.55 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.4 });

  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.65, 16), woodMat);
  roller.rotation.z = Math.PI / 2;
  roller.position.y = 0.09;
  g.add(roller);

  for (const sx of [-0.42, 0.42]) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 10), handleMat);
    h.rotation.z = Math.PI / 2;
    h.position.set(sx, 0.09, 0);
    g.add(h);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildPastryDisplayContents(): THREE.Group {
  const g = new THREE.Group();
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
  const pastryColors = [0xec4899, 0xfacc15, 0x10b981, 0x3b82f6, 0x7c3aed, 0xfb7185];

  for (const shelfY of [1.45, 2.02]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 2.65), trayMat);
    shelf.position.y = shelfY;
    g.add(shelf);

    for (let i = 0; i < 4; i++) {
      const z = -0.95 + i * 0.64;
      const cupBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.12, 0.16, 12),
        new THREE.MeshStandardMaterial({ color: 0xe7b98a, roughness: 0.7 })
      );
      cupBase.position.set(-0.28, shelfY + 0.11, z);
      g.add(cupBase);

      const swirl = new THREE.Mesh(
        new THREE.ConeGeometry(0.17, 0.2, 12),
        new THREE.MeshPhysicalMaterial({
          color: pastryColors[(i + Math.round(shelfY)) % pastryColors.length],
          roughness: 0.22,
          clearcoat: 0.7,
        })
      );
      swirl.position.set(-0.28, shelfY + 0.26, z);
      g.add(swirl);

      // Donut / glazed ring beside it
      const donut = new THREE.Mesh(
        new THREE.TorusGeometry(0.13, 0.06, 10, 16),
        new THREE.MeshPhysicalMaterial({
          color: pastryColors[(i + 2) % pastryColors.length],
          roughness: 0.24,
          clearcoat: 0.68,
        })
      );
      donut.rotation.x = Math.PI / 2;
      donut.position.set(0.28, shelfY + 0.09, z);
      g.add(donut);
    }
  }

  enableShadows(g, true, true);
  return g;
}

export function buildGrandBakeryDisplayCase(baseTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ map: baseTex, roughness: 0.56 });
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.24, metalness: 0.85 });
  const doughMat = new THREE.MeshStandardMaterial({ color: 0xe6b87d, roughness: 0.65 });
  const croissMat = new THREE.MeshStandardMaterial({ color: 0xd98a3c, roughness: 0.52 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(7.0, 1.15, 2.1), baseMat);
  base.position.y = 0.575;
  g.add(base);

  // Brass Corner Pillars & Illuminated 3-Shelf Patisserie Interior
  for (const [px, pz] of [
    [-3.4, -0.98],
    [3.4, -0.98],
    [-3.4, 0.98],
    [3.4, 0.98],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.85, 10), goldMat);
    post.position.set(px, 2.08, pz);
    g.add(post);
  }

  for (const shelfY of [1.22, 1.82, 2.42]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(6.65, 0.06, 1.82), trayMat);
    shelf.position.y = shelfY;
    g.add(shelf);
  }

  // SHELF 1 (Bottom): Signature 2-Tier Cakes + Lattice Fruit Pies + Cheesecakes + Chocolate Éclairs
  const cakeFlavors: CakeIcing[] = ['pink', 'chocolate', 'mint'];
  cakeFlavors.forEach((ic, i) => {
    const c = buildCakeMesh(
      { shape: 'round', batter: 'vanilla', tiers: 2, icing: ic, pattern: 'drip', topping: 'berries', topper: 'cherry' },
      true
    );
    c.scale.setScalar(0.33);
    c.position.set(-2.65 + i * 0.98, 1.25, -0.2);
    g.add(c);
  });

  // Cheesecakes & Berry Pies
  for (let i = 0; i < 3; i++) {
    const cx = 0.55 + i * 0.85;
    const crust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.32, 0.07, 18),
      new THREE.MeshStandardMaterial({ color: 0xd99b52, roughness: 0.72 })
    );
    crust.position.set(cx, 1.29, -0.22);
    g.add(crust);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.29, 0.2, 18),
      new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.35 })
    );
    body.position.set(cx, 1.42, -0.22);
    g.add(body);
    const glaze = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.05, 18),
      new THREE.MeshPhysicalMaterial({
        color: i === 1 ? 0xfacc15 : i === 2 ? 0x7c3aed : 0xe11d48,
        roughness: 0.16,
        clearcoat: 0.85,
      })
    );
    glaze.position.set(cx, 1.54, -0.22);
    g.add(glaze);
  }

  // Front row of Shelf 1: Chocolate & Vanilla Éclairs
  for (let i = 0; i < 6; i++) {
    const ex = -2.5 + i * 0.96;
    const eclair = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.28, 6, 10), doughMat);
    eclair.rotation.z = Math.PI / 2;
    eclair.position.set(ex, 1.32, 0.45);
    g.add(eclair);
    const topGlaze = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.085, 0.26, 6, 10),
      new THREE.MeshPhysicalMaterial({ color: i % 2 === 0 ? 0x3b1e10 : 0xf472b6, roughness: 0.16, clearcoat: 0.85 })
    );
    topGlaze.rotation.z = Math.PI / 2;
    topGlaze.position.set(ex, 1.35, 0.45);
    g.add(topGlaze);
  }

  // SHELF 2 (Middle): Golden Croissants, Glazed/Sprinkled Donuts, Iced Cinnamon Rolls & Macaron Pyramids
  for (let i = 0; i < 5; i++) {
    const cr = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.075, 8, 14, Math.PI * 1.15), croissMat);
    cr.rotation.x = Math.PI / 2;
    cr.rotation.z = -0.3;
    cr.position.set(-2.75 + i * 0.56, 1.92, -0.35);
    g.add(cr);
  }

  // Iced Cinnamon Rolls (front-left Shelf 2)
  for (let i = 0; i < 4; i++) {
    const rx = -2.6 + i * 0.65;
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.13, 14), croissMat);
    roll.position.set(rx, 1.91, 0.38);
    g.add(roll);
    const icingSwirl = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.032, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 })
    );
    icingSwirl.rotation.x = Math.PI / 2;
    icingSwirl.position.set(rx, 1.98, 0.38);
    g.add(icingSwirl);
  }

  // Sprinkled & Glazed Donuts (right half Shelf 2)
  const donutCols = [0xec4899, 0x3b1e10, 0x38bdf8, 0xfacc15, 0xa855f7, 0x10b981];
  for (let i = 0; i < 6; i++) {
    const dx = 0.25 + (i % 3) * 0.72;
    const dz = i < 3 ? -0.35 : 0.35;
    const dough = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.07, 10, 16), doughMat);
    dough.rotation.x = Math.PI / 2;
    dough.position.set(dx, 1.91, dz);
    g.add(dough);
    const icing = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.058, 10, 16),
      new THREE.MeshPhysicalMaterial({ color: donutCols[i], roughness: 0.18, clearcoat: 0.8 })
    );
    icing.rotation.x = Math.PI / 2;
    icing.position.set(dx, 1.94, dz);
    g.add(icing);
    // Tiny contrasting sprinkles on each donut
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2;
      const sp = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.02, 0.018),
        new THREE.MeshStandardMaterial({ color: s % 2 === 0 ? 0xffffff : 0xfacc15, roughness: 0.3 })
      );
      sp.position.set(dx + Math.cos(a) * 0.15, 1.995, dz + Math.sin(a) * 0.15);
      sp.rotation.y = a;
      g.add(sp);
    }
  }

  // Pastel Macaron Towers (far right Shelf 2)
  const macCols = [0xf472b6, 0x34d399, 0xfde047, 0xc084fc];
  for (let m = 0; m < 4; m++) {
    const mac = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.09, 14),
      new THREE.MeshStandardMaterial({ color: macCols[m], roughness: 0.32 })
    );
    mac.position.set(2.72, 1.9 + m * 0.09, 0.0);
    g.add(mac);
  }

  // SHELF 3 (Top): Swirl Cupcakes, Brioche Loaves, Baguettes & Berry Tartlets
  const cupCols = [0xf43f5e, 0x38bdf8, 0xa855f7, 0x10b981, 0xfacc15, 0xf472b6];
  for (let i = 0; i < 6; i++) {
    const cx = -2.75 + i * 0.62;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.14, 12), doughMat);
    cup.position.set(cx, 2.52, -0.25);
    g.add(cup);
    const swirl = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.19, 12),
      new THREE.MeshPhysicalMaterial({ color: cupCols[i], roughness: 0.2, clearcoat: 0.72 })
    );
    swirl.position.set(cx, 2.66, -0.25);
    g.add(swirl);
  }

  // Warm Golden Baguettes & Brioche Loaves in Tray (top-right)
  for (let i = 0; i < 3; i++) {
    const loaf = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.52, 6, 12), croissMat);
    loaf.rotation.z = Math.PI / 2;
    loaf.rotation.y = 0.22;
    loaf.position.set(1.85, 2.55, -0.35 + i * 0.34);
    g.add(loaf);
  }

  // Glass Enclosure + Warm Top Canopy Trim
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(6.88, 1.85, 1.98),
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      depthWrite: false,
    })
  );
  glass.position.y = 2.08;
  g.add(glass);

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(6.95, 0.09, 2.04), goldMat);
  topRail.position.y = 3.02;
  g.add(topRail);

  enableShadows(g, true, true);
  return g;
}

export function seatPurbleCharacter(group: THREE.Group) {
  const leftLeg = group.getObjectByName('leftLeg');
  const rightLeg = group.getObjectByName('rightLeg');
  const leftArm = group.getObjectByName('leftArm');
  const rightArm = group.getObjectByName('rightArm');
  if (leftLeg) leftLeg.rotation.x = -Math.PI * 0.46;
  if (rightLeg) rightLeg.rotation.x = -Math.PI * 0.46;
  if (leftArm) leftArm.rotation.x = -0.52;
  if (rightArm) rightArm.rotation.x = -0.65;
}

// -----------------------------------------------------------------------------
// 8. Bakery Espresso Corner, Glass Cloche, Village Houses, Exhibition, Vehicles & Toys
// -----------------------------------------------------------------------------
export function buildEspressoMachine(): THREE.Group {
  const g = new THREE.Group();
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.88 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.35, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.65), chromeMat);
  base.position.y = 0.07;
  g.add(base);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.55, 0.45), accentMat);
  body.position.set(0, 0.41, -0.06);
  g.add(body);

  const topTray = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.46), chromeMat);
  topTray.position.set(0, 0.72, -0.06);
  g.add(topTray);

  for (const mx of [-0.22, 0.22]) {
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.12, 12), chromeMat);
    spout.position.set(mx, 0.46, 0.2);
    g.add(spout);

    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.055, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })
    );
    cup.position.set(mx, 0.2, 0.2);
    g.add(cup);
  }

  const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.25, 8), chromeMat);
  wand.position.set(0.36, 0.38, 0.18);
  wand.rotation.x = 0.3;
  g.add(wand);

  const grinder = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.42, 12), darkMat);
  grinder.position.set(0.68, 0.21, 0);
  g.add(grinder);

  enableShadows(g, true, true);
  return g;
}

export function buildGlassCakeCloche(icing: CakeIcing = 'pink'): THREE.Group {
  const g = new THREE.Group();
  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.22, 0.28, 18),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22 })
  );
  stand.position.y = 0.14;
  g.add(stand);

  const mini = buildCakeMesh(
    { shape: 'round', batter: 'vanilla', tiers: 1, icing, topping: 'sprinkles', topper: 'cherry' },
    false
  );
  mini.position.y = 0.28;
  mini.scale.setScalar(0.38);
  g.add(mini);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 18, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      depthWrite: false,
    })
  );
  dome.position.y = 0.28;
  g.add(dome);

  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 0.8 })
  );
  knob.position.y = 0.72;
  g.add(knob);

  enableShadows(g, true, true);
  return g;
}

export function buildOutdoorCafeSet(umbrellaColor = 0xec4899, cushionColor = 0xf472b6): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.75 });
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });

  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.09, 20), marbleMat);
  tableTop.position.y = 0.96;
  g.add(tableTop);

  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.22, 0.96, 12), poleMat);
  leg.position.y = 0.48;
  g.add(leg);

  // Sun Umbrella
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.35, 10), poleMat);
  pole.position.y = 1.95;
  g.add(pole);

  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.55, 0.52, 8),
    new THREE.MeshStandardMaterial({ color: umbrellaColor, roughness: 0.6, side: THREE.DoubleSide })
  );
  canopy.position.y = 3.05;
  g.add(canopy);

  // Coffee cups + pastry plate on outdoor table
  for (const cx of [-0.34, 0.34]) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.065, 0.13, 12),
      marbleMat
    );
    cup.position.set(cx, 1.07, 0.16);
    g.add(cup);
  }

  for (const [cx, ry] of [
    [-1.08, Math.PI / 2],
    [1.08, -Math.PI / 2],
  ] as const) {
    const chair = buildBistroChair(cushionColor);
    chair.scale.setScalar(0.84);
    chair.position.set(cx, 0, 0);
    chair.rotation.y = ry;
    g.add(chair);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildVillageHouse(
  wallColor = 0xbae6fd,
  roofColor = 0xe11d48,
  nameplateTex?: THREE.Texture
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.74 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.56 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3720, roughness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.36,
    roughness: 0.16,
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.28, 3.3), darkTrimMat);
  plinth.position.y = 0.14;
  g.add(plinth);

  const step = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 0.52), trimMat);
  step.position.set(0, 0.08, 1.85);
  g.add(step);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(3.32, 2.3, 2.88), wallMat);
  walls.position.y = 1.42;
  g.add(walls);

  // Corner timber trims for crisp silhouette contrast
  for (const [cx, cz] of [
    [-1.65, 1.43],
    [1.65, 1.43],
    [-1.65, -1.43],
    [1.65, -1.43],
  ]) {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 0.14), woodMat);
    corner.position.set(cx, 1.42, cz);
    g.add(corner);
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.74, 1.62, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 3.34;
  g.add(roof);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.98, 0.42), woodMat);
  chimney.position.set(0.95, 3.45, -0.45);
  g.add(chimney);

  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.45, 0.12), trimMat);
  doorFrame.position.set(0, 0.96, 1.44);
  g.add(doorFrame);

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.32, 0.14), woodMat);
  door.position.set(0, 0.94, 1.46);
  g.add(door);

  const porchAwning = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.1, 0.55), roofMat);
  porchAwning.position.set(0, 1.82, 1.66);
  porchAwning.rotation.x = 0.25;
  g.add(porchAwning);

  if (nameplateTex) {
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.42, 0.08),
      new THREE.MeshStandardMaterial({ map: nameplateTex, roughness: 0.4 })
    );
    plate.position.set(0, 2.26, 1.54);
    g.add(plate);
  }

  const flowerCols = [0xf43f5e, 0xfacc15, 0xa855f7];
  for (const wx of [-0.98, 0.98]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.76, 0.1), darkTrimMat);
    frame.position.set(wx, 1.44, 1.43);
    g.add(frame);

    const win = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.6, 0.14), glassMat);
    win.position.set(wx, 1.44, 1.44);
    win.userData.nightWindow = true;
    win.userData.dayEmissive = 0.12;
    win.userData.nightEmissive = 1.75;
    g.add(win);

    // Flower box under window
    const fBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.24), woodMat);
    fBox.position.set(wx, 0.98, 1.54);
    g.add(fBox);

    for (let f = -1; f <= 1; f++) {
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 8, 8),
        new THREE.MeshStandardMaterial({ color: flowerCols[(f + 3) % flowerCols.length], roughness: 0.45 })
      );
      bloom.position.set(wx + f * 0.2, 1.11, 1.56);
      g.add(bloom);
    }
  }

  enableShadows(g, true, true);
  return g;
}

export function buildExhibitionPavilion(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.85 });

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.24, 8), woodMat);
  deck.position.y = 0.12;
  g.add(deck);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.8, 10), woodMat);
    post.position.set(Math.cos(a) * 2.65, 1.55, Math.sin(a) * 2.65);
    g.add(post);
  }

  const canopy = new THREE.Mesh(new THREE.ConeGeometry(3.35, 1.45, 6), roofMat);
  canopy.position.y = 3.65;
  g.add(canopy);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), goldMat);
  finial.position.y = 4.5;
  g.add(finial);

  // Exhibition Centerpiece: Giant Trophy Cake on Plinth
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.9, 18), woodMat);
  ped.position.y = 0.68;
  g.add(ped);

  const trophyCake = buildCakeMesh(
    { shape: 'round', batter: 'vanilla', tiers: 2, icing: 'pink', topping: 'sprinkles', topper: 'star' },
    true
  );
  trophyCake.scale.setScalar(0.82);
  trophyCake.position.y = 1.15;
  g.add(trophyCake);

  // Two side pedestals with giant toy star & gold cup
  for (const [px, col] of [
    [-1.45, 0x38bdf8],
    [1.45, 0x10b981],
  ] as const) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.72, 14), woodMat);
    sp.position.set(px, 0.6, 0.6);
    g.add(sp);
    const trophy = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.3, 0),
      new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.2, clearcoat: 0.7 })
    );
    trophy.position.set(px, 1.24, 0.6);
    g.add(trophy);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildBakeryDeliveryVan(bodyColor = 0xf472b6): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.34, metalness: 0.14 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.42 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.45 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.85 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.22 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.25 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.24, 2.86), tireMat);
  chassis.position.y = 0.36;
  g.add(chassis);

  const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.58, 1.06, 1.88), bodyMat);
  cargo.position.set(0, 0.96, -0.35);
  g.add(cargo);

  const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.16, 1.84), creamMat);
  sideStripe.position.set(0, 0.74, -0.35);
  g.add(sideStripe);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.8, 0.92), creamMat);
  cab.position.set(0, 0.82, 0.96);
  g.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.44, 0.1), glassMat);
  windshield.position.set(0, 0.96, 1.4);
  g.add(windshield);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 0.18), hubMat);
  frontBumper.position.set(0, 0.38, 1.44);
  g.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 0.16), hubMat);
  rearBumper.position.set(0, 0.38, -1.36);
  g.add(rearBumper);

  for (const lx of [-0.52, 0.52]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), headMat);
    hl.position.set(lx, 0.58, 1.42);
    hl.userData.headlightLens = true;
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.08), tailMat);
    tl.position.set(lx, 0.62, -1.31);
    tl.userData.taillightLens = true;
    g.add(tl);
  }
  g.add(
    createVehicleHeadlightRig(
      [
        [-0.52, 0.58, 1.46],
        [0.52, 0.58, 1.46],
      ],
      'posZ',
      6.4,
      1.5
    )
  );

  // Cute mini cake emblem on van roof!
  const roofCake = buildCakeMesh(
    { shape: 'round', batter: 'chocolate', tiers: 1, icing: 'lemon', topping: 'sprinkles', topper: 'cherry' },
    false
  );
  roofCake.scale.setScalar(0.32);
  roofCake.position.set(0, 1.5, -0.35);
  g.add(roofCake);

  // 4 Rotating Wheels with spokes
  const wheelGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.24, 16);
  const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.26, 12);
  const spokeGeo = new THREE.BoxGeometry(0.28, 0.05, 0.22);
  for (const [wx, wz] of [
    [-0.78, 0.88],
    [0.78, 0.88],
    [-0.78, -0.88],
    [0.78, -0.88],
  ] as const) {
    const wg = new THREE.Group();
    wg.name = 'vehicleWheel';
    wg.position.set(wx, 0.29, wz);

    const wheel = new THREE.Mesh(wheelGeo, tireMat);
    wheel.rotation.z = Math.PI / 2;
    wg.add(wheel);

    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);

    const spoke = new THREE.Mesh(spokeGeo, tireMat);
    wg.add(spoke);

    g.add(wg);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildToyBeachBall(): THREE.Group {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 })
  );
  ball.position.y = 0.28;
  g.add(ball);
  const stripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.26, 0.045, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 })
  );
  stripe.position.y = 0.28;
  g.add(stripe);
  enableShadows(g, true, true);
  return g;
}

export function buildToyBlocksStack(): THREE.Group {
  const g = new THREE.Group();
  const specs: [number, number, number, number][] = [
    [-0.18, 0.15, 0, 0x3b82f6],
    [0.18, 0.15, 0.04, 0x10b981],
    [0, 0.45, 0.02, 0xf43f5e],
  ];
  specs.forEach(([x, y, z, col]) => {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.28, 0.28),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 })
    );
    b.position.set(x, y, z);
    b.rotation.y = x * 0.8;
    g.add(b);
  });
  enableShadows(g, true, true);
  return g;
}

export function createSpeechBubbleController(scaleW = 3.1, scaleH = 1.18): {
  sprite: THREE.Sprite;
  show: (speaker: string, text: string, accentHex?: string) => void;
  setOpacity: (opacity: number) => void;
  dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 196;
  const ctx = canvas.getContext('2d')!;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleW, scaleH, 1);
  sprite.visible = false;

  const show = (speaker: string, text: string, accentHex = '#db2777') => {
    ctx.clearRect(0, 0, 512, 196);

    // Bubble tail + rounded box
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(12, 10, 488, 150, 24);
    ctx.fill();
    ctx.stroke();

    // Pointer triangle at bottom center
    ctx.beginPath();
    ctx.moveTo(234, 158);
    ctx.lineTo(256, 188);
    ctx.lineTo(278, 158);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Speaker header
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(speaker, 32, 46);

    // Wrap dialogue text cleanly up to 3 lines
    ctx.fillStyle = '#1e293b';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    const words = text.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > 444 && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    lines.slice(0, 3).forEach((ln, idx) => {
      ctx.fillText(ln, 32, 82 + idx * 30);
    });

    tex.needsUpdate = true;
    sprite.visible = true;
    mat.opacity = 1;
  };

  const setOpacity = (opacity: number) => {
    mat.opacity = opacity;
    sprite.visible = opacity > 0.02;
  };

  const dispose = () => {
    tex.dispose();
    mat.dispose();
  };

  return { sprite, show, setOpacity, dispose };
}

// -----------------------------------------------------------------------------
// 9. Expanded Village Components: Market Stalls, Park Benches, Playground & New Vehicles
// -----------------------------------------------------------------------------
export function buildMarketStall(canopyColor = 0xf43f5e, goodsType: 'fruit' | 'flowers' | 'toys' = 'fruit'): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.65 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.55 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.58 });

  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 1.2), woodMat);
  counter.position.y = 0.475;
  g.add(counter);

  for (const [px, pz] of [
    [-1.2, -0.52],
    [1.2, -0.52],
    [-1.2, 0.52],
    [1.2, 0.52],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.35, 8), woodMat);
    post.position.set(px, 1.2, pz);
    g.add(post);
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 1.65), canopyMat);
  roof.position.set(0, 2.38, 0);
  roof.rotation.x = 0.14;
  g.add(roof);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.14, 0.12), creamMat);
  trim.position.set(0, 2.24, 0.8);
  g.add(trim);

  // Crates of colorful goods
  const itemColors =
    goodsType === 'fruit'
      ? [0xef4444, 0xfacc15, 0x22c55e, 0xf97316]
      : goodsType === 'flowers'
      ? [0xf472b6, 0xa855f7, 0xfde047, 0x38bdf8]
      : [0x3b82f6, 0xec4899, 0x10b981, 0xfacc15];

  for (let c = 0; c < 3; c++) {
    const cx = -0.8 + c * 0.8;
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.22, 0.65), creamMat);
    crate.position.set(cx, 1.06, 0.12);
    g.add(crate);

    for (let k = 0; k < 4; k++) {
      const item = new THREE.Mesh(
        goodsType === 'toys'
          ? new THREE.BoxGeometry(0.16, 0.16, 0.16)
          : new THREE.SphereGeometry(0.11, 10, 10),
        new THREE.MeshStandardMaterial({ color: itemColors[(c + k) % itemColors.length], roughness: 0.4 })
      );
      item.position.set(cx + (k % 2 === 0 ? -0.14 : 0.14), 1.23, 0.12 + (k < 2 ? -0.14 : 0.14));
      g.add(item);
    }
  }

  enableShadows(g, true, true);
  return g;
}

export function buildParkBench(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x854d27, roughness: 0.62 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b3a1c, roughness: 0.68 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.82 });

  // 3 distinct wooden seat slats for crisp contrast & highlights
  for (let s = -1; s <= 1; s++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.08, 0.17), s === 0 ? darkWoodMat : woodMat);
    slat.position.set(0, 0.52, s * 0.2);
    g.add(slat);
  }

  // 2 backrest slats
  for (const by of [0.76, 0.96]) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 0.07), woodMat);
    back.position.set(0, by, -0.26);
    back.rotation.x = -0.14;
    g.add(back);
  }

  for (const lx of [-0.82, 0.82]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.54, 0.6), ironMat);
    leg.position.set(lx, 0.27, 0);
    g.add(leg);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.54), ironMat);
    arm.position.set(lx, 0.72, -0.02);
    g.add(arm);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.5, 0.09), ironMat);
    post.position.set(lx, 0.82, -0.26);
    g.add(post);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildPlaygroundRoundabout(): THREE.Group {
  const g = new THREE.Group();
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.4 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 });

  const basePost = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.35, 16), railMat);
  basePost.position.y = 0.175;
  g.add(basePost);

  const spinner = new THREE.Group();
  spinner.name = 'spinnerDeck';
  spinner.position.y = 0.34;

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.14, 24), deckMat);
  spinner.add(disc);

  const centerCap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 14), accentMat);
  centerCap.position.y = 0.55;
  spinner.add(centerCap);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 8), railMat);
    bar.position.set(Math.cos(a) * 1.35, 0.46, Math.sin(a) * 1.35);
    spinner.add(bar);
  }

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 8, 24), railMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.85;
  spinner.add(ring);

  g.add(spinner);
  enableShadows(g, true, true);
  return g;
}

export function buildVillageBus(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.16 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.45 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.85 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.24 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.25 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.38, 4.15), bodyMat);
  body.position.y = 0.96;
  g.add(body);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.82, 0.24, 4.18),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 })
  );
  stripe.position.y = 0.68;
  g.add(stripe);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.2, 3.92), roofMat);
  roof.position.y = 1.73;
  g.add(roof);

  const windows = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.52, 3.45), glassMat);
  windows.position.y = 1.26;
  windows.userData.nightWindow = true;
  windows.userData.dayEmissive = 0.0;
  windows.userData.nightEmissive = 0.72;
  g.add(windows);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 0.2), chromeMat);
  frontBumper.position.set(0, 0.42, 2.08);
  g.add(frontBumper);

  for (const lx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.1), headMat);
    hl.position.set(lx, 0.62, 2.08);
    hl.userData.headlightLens = true;
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.1), tailMat);
    tl.position.set(lx, 0.62, -2.08);
    tl.userData.taillightLens = true;
    g.add(tl);
  }
  g.add(
    createVehicleHeadlightRig(
      [
        [-0.62, 0.62, 2.13],
        [0.62, 0.62, 2.13],
      ],
      'posZ',
      7.4,
      1.75
    )
  );

  const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.25, 16);
  const hubGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.27, 12);
  const spokeGeo = new THREE.BoxGeometry(0.29, 0.06, 0.26);
  for (const [wx, wz] of [
    [-0.86, 1.35],
    [0.86, 1.35],
    [-0.86, -1.35],
    [0.86, -1.35],
  ]) {
    const wg = new THREE.Group();
    wg.name = 'vehicleWheel';
    wg.position.set(wx, 0.33, wz);
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.rotation.z = Math.PI / 2;
    wg.add(w);
    const h = new THREE.Mesh(hubGeo, chromeMat);
    h.rotation.z = Math.PI / 2;
    wg.add(h);
    const sp = new THREE.Mesh(spokeGeo, tireMat);
    wg.add(sp);
    g.add(wg);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildIceCreamTruck(): THREE.Group {
  const g = new THREE.Group();
  const base = buildBakeryDeliveryVan(0xfffbeb);
  g.add(base);

  // Pink scalloped trim & giant ice cream cone on the roof!
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.28, 1.9),
    new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.4 })
  );
  stripe.position.set(0, 0.96, -0.35);
  g.add(stripe);

  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.65, 14),
    new THREE.MeshStandardMaterial({ color: 0xd99b52, roughness: 0.68 })
  );
  cone.rotation.x = Math.PI;
  cone.position.set(0, 1.85, -0.35);
  g.add(cone);

  const scoop = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.35 })
  );
  scoop.position.set(0, 2.25, -0.35);
  g.add(scoop);

  enableShadows(g, true, true);
  return g;
}

export function buildMailCart(): THREE.Group {
  const g = new THREE.Group();
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.15 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, 1.7), blueMat);
  body.position.y = 0.62;
  g.add(body);

  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.2 });
  for (const lx of [-0.36, 0.36]) {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10), headMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(lx, 0.64, 0.87);
    hl.userData.headlightLens = true;
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.06), tailMat);
    tl.position.set(lx, 0.64, -0.86);
    tl.userData.taillightLens = true;
    g.add(tl);
  }
  g.add(
    createVehicleHeadlightRig(
      [
        [-0.36, 0.64, 0.91],
        [0.36, 0.64, 0.91],
      ],
      'posZ',
      5.0,
      1.25
    )
  );

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 1.35), whiteMat);
  canopy.position.set(0, 1.55, -0.1);
  g.add(canopy);

  for (const [px, pz] of [
    [-0.46, -0.68],
    [0.46, -0.68],
    [-0.46, 0.48],
    [0.46, 0.48],
  ]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 8), whiteMat);
    p.position.set(px, 1.24, pz);
    g.add(p);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 14);
  const capMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 });
  const spokeGeo = new THREE.BoxGeometry(0.2, 0.045, 0.16);
  for (const [wx, wz] of [
    [-0.56, 0.56],
    [0.56, 0.56],
    [-0.56, -0.56],
    [0.56, -0.56],
  ]) {
    const wg = new THREE.Group();
    wg.name = 'vehicleWheel';
    wg.position.set(wx, 0.24, wz);
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.rotation.z = Math.PI / 2;
    wg.add(w);
    const sp = new THREE.Mesh(spokeGeo, capMat);
    wg.add(sp);
    g.add(wg);
  }

  enableShadows(g, true, true);
  return g;
}

// -----------------------------------------------------------------------------
// 10. Village Expansion Builders: Book Shop, Hospital, Social Hall, Train, Flights & Farm
// -----------------------------------------------------------------------------
export function buildTownBuildingBookShop(
  awningTex: THREE.Texture,
  signTex?: THREE.Texture
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0xb4533c, roughness: 0.72 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.6 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.55 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.42,
    roughness: 0.08,
    clearcoat: 1.0,
  });

  // Stone foundation & entry step
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.28, 4.4), stoneMat);
  plinth.position.y = 0.14;
  g.add(plinth);
  const step = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 0.7), stoneMat);
  step.position.set(0, 0.09, 2.5);
  g.add(step);

  // Cozy Brick & Timber Bookshop Body (tall enough for full clear signboard below roof eaves)
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.42, 3.9), brickMat);
  body.position.y = 1.98;
  g.add(body);

  // Corner Timber Beams
  for (const [bx, bz] of [
    [-2.28, 1.94],
    [2.28, 1.94],
    [-2.28, -1.94],
    [2.28, -1.94],
  ]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.42, 0.22), woodMat);
    beam.position.set(bx, 1.98, bz);
    g.add(beam);
  }

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(4.82, 0.16, 4.12), woodMat);
  cornice.position.y = 3.74;
  g.add(cornice);

  // Pitched Gable Roof raised clear above signboard + Golden Book Finial
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.55, 1.75, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.66;
  g.add(roof);

  // Book-shaped rooftop finial!
  const giantBook = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.28, 0.72),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 })
  );
  giantBook.position.y = 5.62;
  giantBook.rotation.z = 0.14;
  g.add(giantBook);

  // Striped Emerald Canopy Awning
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(4.5, 0.16, 1.05),
    new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.6 })
  );
  awning.position.set(0, 2.52, 2.38);
  awning.rotation.x = 0.24;
  g.add(awning);

  if (signTex) {
    const signBacking = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.98, 0.12), woodMat);
    signBacking.position.set(0, 3.3, 2.59);
    g.add(signBacking);
    for (const bx of [-1.25, 1.25]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.65), brassMat);
      bracket.position.set(bx, 3.3, 2.26);
      g.add(bracket);
    }
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.26, 0.86, 0.14),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
    );
    signBoard.position.set(0, 3.3, 2.68);
    g.add(signBoard);
  }

  // Hinged Wooden & Glass Door (doorPivot for auto-opening!)
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.18, 0.18), woodMat);
  doorFrame.position.set(0, 1.37, 1.95);
  g.add(doorFrame);
  const door = createHingedDoor(1.18, 2.02, 0x7c4a2d, 0xfbbf24, [0, 0.28, 1.98], true);
  g.add(door);

  // Two Bay Display Windows with Stacked Colorful Books visible inside!
  const bookColors = [0xef4444, 0x3b82f6, 0x10b981, 0xfacc15, 0xa855f7];
  for (const wx of [-1.52, 1.52]) {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.46), woodMat);
    sill.position.set(wx, 0.92, 2.05);
    g.add(sill);

    const interior = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.15, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef3c7, emissiveIntensity: 0.35 })
    );
    interior.position.set(wx, 1.54, 1.88);
    interior.userData.nightWindow = true;
    interior.userData.dayEmissive = 0.25;
    interior.userData.nightEmissive = 1.6;
    g.add(interior);

    for (let b = 0; b < 5; b++) {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, 0.36 + (b % 2) * 0.08, 0.22),
        new THREE.MeshStandardMaterial({ color: bookColors[(b + (wx > 0 ? 2 : 0)) % bookColors.length], roughness: 0.5 })
      );
      book.position.set(wx - 0.3 + b * 0.15, 1.18, 2.02);
      g.add(book);
    }

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.2, 0.08), glassMat);
    glass.position.set(wx, 1.56, 2.15);
    g.add(glass);

    const sconce = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 0.25 })
    );
    sconce.position.set(wx * 0.62, 2.28, 2.08);
    sconce.userData.nightGlow = true;
    sconce.userData.dayEmissive = 0.2;
    sconce.userData.nightEmissive = 2.6;
    g.add(sconce);
  }

  // Outdoor Book Cart beside Bookshop
  const cart = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.62, 0.48), woodMat);
  cart.position.set(-2.65, 0.45, 1.4);
  g.add(cart);
  for (let b = 0; b < 4; b++) {
    const bk = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.26, 0.28),
      new THREE.MeshStandardMaterial({ color: bookColors[b], roughness: 0.5 })
    );
    bk.position.set(-2.9 + b * 0.17, 0.88, 1.4);
    g.add(bk);
  }
  const brassLamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), brassMat);
  brassLamp.position.set(0, 2.48, 2.12);
  g.add(brassLamp);

  enableShadows(g, true, true);
  return g;
}

export function buildVillageHospital(signTex?: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.48 });
  const blueTrimMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42 });
  const redCrossMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    emissive: 0xbe123c,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.15, metalness: 0.25 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.3, 5.0), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.75 }));
  base.position.y = 0.15;
  g.add(base);

  const mainWing = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.1, 4.2), whiteMat);
  mainWing.position.y = 2.35;
  g.add(mainWing);

  const roofParapet = new THREE.Mesh(new THREE.BoxGeometry(6.45, 0.34, 4.45), blueTrimMat);
  roofParapet.position.y = 4.55;
  g.add(roofParapet);

  // Ambulance Entrance Canopy
  const porch = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 1.65), blueTrimMat);
  porch.position.set(0, 2.35, 2.8);
  g.add(porch);
  for (const px of [-1.1, 1.1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.1, 12), whiteMat);
    col.position.set(px, 1.25, 3.45);
    g.add(col);
  }

  // Sliding Glass Hospital Doors
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.95, 0.14), glassMat);
  door.position.set(0, 1.25, 2.12);
  g.add(door);

  // Red Cross Emblems (Front & Roof Beacon)
  for (const [cy, cz, sc] of [
    [3.55, 2.16, 1.0],
    [5.35, 0, 1.3],
  ]) {
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.95 * sc, 0.28 * sc, 0.16), redCrossMat);
    crossH.position.set(0, cy, cz);
    g.add(crossH);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.28 * sc, 0.95 * sc, 0.16), redCrossMat);
    crossV.position.set(0, cy, cz);
    g.add(crossV);
  }

  if (signTex) {
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.84, 0.1), blueTrimMat);
    signBack.position.set(0, 2.76, 3.6);
    g.add(signBack);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.72, 0.1),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
    );
    sign.position.set(0, 2.76, 3.68);
    g.add(sign);
  }

  // Symmetrical Clinic Windows
  const clinicWinMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x7dd3fc,
    emissiveIntensity: 0.12,
    roughness: 0.15,
    metalness: 0.25,
  });
  for (const wy of [1.45, 3.25]) {
    for (const wx of [-2.15, 2.15]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.1), clinicWinMat);
      win.position.set(wx, wy, 2.12);
      win.userData.nightWindow = true;
      win.userData.dayEmissive = 0.1;
      win.userData.nightEmissive = 1.45;
      g.add(win);
    }
  }

  enableShadows(g, true, true);
  return g;
}

export function buildSocialGatheringHall(signTex?: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.72 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8d5b3c, roughness: 0.58 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.48 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.6 });
  const lanternColors = [0xf43f5e, 0xfacc15, 0x34d399, 0x38bdf8, 0xa855f7];

  // Spacious Stone Gathering Terrace
  const terrace = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 0.24, 16), stoneMat);
  terrace.position.y = 0.12;
  g.add(terrace);

  // 6 Timber Pergola Columns + Festive Arch Canopy
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.4, 12), woodMat);
    col.position.set(Math.cos(a) * 4.5, 1.9, Math.sin(a) * 4.5);
    g.add(col);
  }

  const canopy = new THREE.Mesh(new THREE.ConeGeometry(5.3, 1.75, 6), roofMat);
  canopy.position.y = 4.45;
  g.add(canopy);

  if (signTex) {
    const bannerBack = new THREE.Mesh(new THREE.BoxGeometry(3.96, 1.0, 0.12), woodMat);
    bannerBack.position.set(0, 3.46, 5.34);
    g.add(bannerBack);
    for (const bx of [-1.45, 1.45]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.9), woodMat);
      strut.position.set(bx, 3.46, 4.9);
      g.add(strut);
    }
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.88, 0.12),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
    );
    banner.position.set(0, 3.46, 5.42);
    g.add(banner);
  }

  // Hanging String Lanterns around perimeter
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshStandardMaterial({
        color: lanternColors[i % lanternColors.length],
        emissive: lanternColors[i % lanternColors.length],
        emissiveIntensity: 0.25,
      })
    );
    lantern.position.set(Math.cos(a) * 4.35, 3.25, Math.sin(a) * 4.35);
    lantern.userData.nightGlow = true;
    lantern.userData.dayEmissive = 0.22;
    lantern.userData.nightEmissive = 2.5;
    g.add(lantern);
  }

  // 2 Festive Gathering Banquet Tables with Cakes & Tea!
  for (const tx of [-1.75, 1.75]) {
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.85, 2.7), clothMat);
    table.position.set(tx, 0.66, 0.2);
    g.add(table);

    const cake = buildCakeMesh(
      { shape: 'round', batter: 'vanilla', tiers: 2, icing: tx < 0 ? 'pink' : 'mint', topping: 'berries', topper: 'star' },
      false
    );
    cake.scale.setScalar(0.5);
    cake.position.set(tx, 1.1, 0.2);
    g.add(cake);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildTrainStation(signTex?: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.6 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

  // Station Platform
  const platform = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.34, 3.8), stoneMat);
  platform.position.set(0, 0.17, 0);
  g.add(platform);

  // Ticket House
  const house = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.9, 2.8), brickMat);
  house.position.set(0, 1.75, 0.35);
  g.add(house);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.36, 3.9), roofMat);
  roof.position.set(0, 3.35, 0.05);
  g.add(roof);

  // Platform Awning Pillars
  for (const px of [-4.6, -2.6, 2.6, 4.6]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.8, 10), woodMat);
    post.position.set(px, 1.7, -1.4);
    g.add(post);
  }
  const longCanopy = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.18, 2.1), roofMat);
  longCanopy.position.set(0, 3.12, -0.7);
  g.add(longCanopy);

  if (signTex) {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.85, 0.12),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
    );
    sign.position.set(0, 3.95, 0.4);
    g.add(sign);
  }

  // Station Clock with Hands
  const clockFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.14, 18),
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.3 })
  );
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(0, 2.85, 1.8);
  g.add(clockFace);

  const clockRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.05, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 })
  );
  clockRim.position.set(0, 2.85, 1.87);
  g.add(clockRim);

  const handMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.04), handMat);
  hourHand.position.set(0, 2.93, 1.88);
  g.add(hourHand);
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.04), handMat);
  minHand.position.set(0.11, 2.85, 1.89);
  g.add(minHand);

  // Luggage Trolley with Stacked Suitcases on Platform
  const trolleyBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.72), woodMat);
  trolleyBase.position.set(-4.8, 0.48, 0.55);
  g.add(trolleyBase);
  const bag1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.36, 0.48),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55 })
  );
  bag1.position.set(-4.8, 0.72, 0.55);
  g.add(bag1);
  const bag2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.28, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 })
  );
  bag2.position.set(-4.8, 1.04, 0.55);
  g.add(bag2);

  // Waiting Benches
  for (const bx of [-3.6, 3.6]) {
    const bench = buildParkBench();
    bench.position.set(bx, 0.34, -0.45);
    g.add(bench);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildVillageTrain(): THREE.Group {
  const g = new THREE.Group();
  const locoRedMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.38, metalness: 0.22 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 });
  const coachBlueMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 });
  const coachMintMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.2 });

  // Locomotive (facing +X)
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.8, 16), locoRedMat);
  boiler.rotation.z = Math.PI / 2;
  boiler.position.set(5.4, 1.35, 0);
  g.add(boiler);

  const headlamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.22, 14),
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 0.25 })
  );
  headlamp.rotation.z = Math.PI / 2;
  headlamp.position.set(6.85, 1.68, 0);
  headlamp.userData.headlightLens = true;
  g.add(headlamp);
  g.add(createVehicleHeadlightRig([[6.96, 1.68, 0]], 'posX', 9.2, 2.1, 0xfff3c4));

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.0, 1.8), locoRedMat);
  cab.position.set(3.4, 1.65, 0);
  g.add(cab);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 2.0), darkIronMat);
  cabRoof.position.set(3.4, 2.7, 0);
  g.add(cabRoof);

  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.95, 12), darkIronMat);
  funnel.position.set(6.2, 2.35, 0);
  g.add(funnel);

  const cowcatcher = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.9, 4), goldMat);
  cowcatcher.rotation.z = -Math.PI / 2;
  cowcatcher.position.set(7.1, 0.7, 0);
  g.add(cowcatcher);

  // Two Passenger Coaches behind Locomotive
  [
    { cx: -0.6, mat: coachBlueMat },
    { cx: -5.4, mat: coachMintMat },
  ].forEach(({ cx, mat }) => {
    const coach = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.75, 1.85), mat);
    coach.position.set(cx, 1.5, 0);
    g.add(coach);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.22, 1.98), darkIronMat);
    roof.position.set(cx, 2.45, 0);
    g.add(roof);

    for (const wx of [-1.2, 0, 1.2]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.56, 1.9), glassMat);
      win.position.set(cx + wx, 1.65, 0);
      win.userData.nightWindow = true;
      win.userData.dayEmissive = 0.18;
      win.userData.nightEmissive = 1.65;
      g.add(win);
    }
  });

  // Wheels along the train (rotate around Z axle as train moves along +X)
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.18, 14);
  const rodGeo = new THREE.BoxGeometry(0.46, 0.07, 0.21);
  for (const wx of [-6.7, -4.1, -1.9, 0.7, 3.2, 4.7, 6.1]) {
    for (const wz of [-0.92, 0.92]) {
      const wg = new THREE.Group();
      wg.name = 'trainWheel';
      wg.position.set(wx, 0.38, wz);
      const w = new THREE.Mesh(wheelGeo, darkIronMat);
      w.rotation.x = Math.PI / 2;
      wg.add(w);
      const rod = new THREE.Mesh(rodGeo, goldMat);
      wg.add(rod);
      g.add(wg);
    }
  }

  enableShadows(g, true, true);
  return g;
}

export function buildAirfieldFacility(): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.38, metalness: 0.35 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.3 });

  // Hangar Arch
  const hangar = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 2.8, 5.2, 16, 1, false, 0, Math.PI),
    metalMat
  );
  hangar.rotation.z = Math.PI / 2;
  hangar.rotation.y = Math.PI / 2;
  hangar.position.set(-1.4, 0, 0);
  g.add(hangar);

  const hangarStripe = new THREE.Mesh(new THREE.BoxGeometry(5.65, 0.3, 5.25), accentMat);
  hangarStripe.position.set(-1.4, 0.15, 0);
  g.add(hangarStripe);

  // Control Tower
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.95, 5.2, 12), metalMat);
  tower.position.set(3.2, 2.6, -0.8);
  g.add(tower);

  const cab = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.05, 1.15, 12), glassMat);
  cab.position.set(3.2, 5.6, -0.8);
  cab.userData.nightWindow = true;
  cab.userData.dayEmissive = 0.05;
  cab.userData.nightEmissive = 1.2;
  g.add(cab);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.65, 12), accentMat);
  cap.position.set(3.2, 6.45, -0.8);
  g.add(cap);

  const towerBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xef4444, emissiveIntensity: 0.2 })
  );
  towerBeacon.name = 'towerBeacon';
  towerBeacon.position.set(3.2, 6.92, -0.8);
  g.add(towerBeacon);

  enableShadows(g, true, true);
  return g;
}

export function buildPropellerPlane(bodyColor = 0xf43f5e): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.32, metalness: 0.18 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.12, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

  // Fuselage along +Z
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.25, 3.2, 14), bodyMat);
  fuselage.rotation.x = Math.PI / 2;
  g.add(fuselage);

  const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.65, 14), whiteMat);
  noseCone.rotation.x = Math.PI / 2;
  noseCone.position.z = 1.9;
  g.add(noseCone);

  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 12), glassMat);
  cockpit.scale.set(0.9, 0.72, 1.5);
  cockpit.position.set(0, 0.34, 0.45);
  cockpit.userData.nightWindow = true;
  cockpit.userData.dayEmissive = 0.05;
  cockpit.userData.nightEmissive = 0.9;
  g.add(cockpit);

  const wings = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.1, 0.95), whiteMat);
  wings.position.set(0, 0.02, 0.25);
  g.add(wings);

  // Navigation wingtip lights (Port Red, Starboard Emerald) + Nose Landing Headlight
  const portLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.2 })
  );
  portLight.position.set(-2.22, 0.05, 0.35);
  portLight.userData.nightGlow = true;
  portLight.userData.dayEmissive = 0.15;
  portLight.userData.nightEmissive = 2.6;
  g.add(portLight);

  const starLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.2 })
  );
  starLight.position.set(2.22, 0.05, 0.35);
  starLight.userData.nightGlow = true;
  starLight.userData.dayEmissive = 0.15;
  starLight.userData.nightEmissive = 2.6;
  g.add(starLight);

  const landingLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.2 })
  );
  landingLamp.position.set(0, -0.32, 1.55);
  landingLamp.userData.headlightLens = true;
  g.add(landingLamp);
  g.add(createVehicleHeadlightRig([[0, -0.32, 1.62]], 'posZ', 7.5, 1.8));

  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.5), whiteMat);
  tailWing.position.set(0, 0.08, -1.35);
  g.add(tailWing);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 0.65), bodyMat);
  tailFin.position.set(0, 0.42, -1.35);
  g.add(tailFin);

  const propGroup = new THREE.Group();
  propGroup.name = 'propeller';
  propGroup.position.set(0, 0, 2.24);
  const bladeA = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.04), darkMat);
  const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 0.04), darkMat);
  propGroup.add(bladeA, bladeB);
  g.add(propGroup);

  enableShadows(g, true, true);
  return g;
}

export function buildParkSwingset(): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.5 });
  const chainMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 });

  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 10), frameMat);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.y = 2.55;
  g.add(topBar);

  for (const sx of [-1.5, 1.5]) {
    for (const sz of [-0.65, 0.65]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.7, 10), frameMat);
      leg.position.set(sx, 1.28, sz * 0.55);
      leg.rotation.x = sz > 0 ? 0.25 : -0.25;
      g.add(leg);
    }
  }

  [
    { sx: -0.65, name: 'swingPivotA' },
    { sx: 0.65, name: 'swingPivotB' },
  ].forEach(({ sx, name }) => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(sx, 2.55, 0);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.34), seatMat);
    seat.position.set(0, -1.83, 0);
    pivot.add(seat);
    for (const cx of [-0.22, 0.22]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.82, 6), chainMat);
      chain.position.set(cx, -0.92, 0);
      pivot.add(chain);
    }
    g.add(pivot);
  });

  enableShadows(g, true, true);
  return g;
}

export function buildParkSlide(): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.45 });
  const chuteMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28 });

  const platform = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 1.0), frameMat);
  platform.position.set(0, 1.75, -0.8);
  g.add(platform);

  for (const lx of [-0.42, 0.42]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.75, 8), frameMat);
    post.position.set(lx, 0.875, -0.35);
    g.add(post);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.0, 8), frameMat);
    rail.position.set(lx, 0.92, -1.45);
    rail.rotation.x = 0.32;
    g.add(rail);
  }

  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 2.45), chuteMat);
  chute.position.set(0, 0.95, 0.55);
  chute.rotation.x = 0.64;
  g.add(chute);

  enableShadows(g, true, true);
  return g;
}

export function buildFarmBarnAndSilo(): THREE.Group {
  const g = new THREE.Group();
  const redBarnMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.72 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55 });
  const siloMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.45 });

  // Barn Body
  const body = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.6, 6.8), redBarnMat);
  body.position.y = 1.8;
  g.add(body);

  // Classic pitched barn roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.3, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.0, 1.0, 1.15);
  roof.position.y = 4.7;
  g.add(roof);

  // White barn double doors & cross-braces
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.45, 0.14), whiteMat);
  door.position.set(0, 1.24, 3.42);
  g.add(door);
  const doorInner = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 0.18), redBarnMat);
  doorInner.position.set(0, 1.24, 3.43);
  g.add(doorInner);
  const beamV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.22), whiteMat);
  beamV.position.set(0, 1.24, 3.44);
  g.add(beamV);

  // Tall Cylindrical Silo attached to side
  const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 6.2, 20), siloMat);
  silo.position.set(4.1, 3.1, -1.2);
  g.add(silo);
  const siloDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.32, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    redBarnMat
  );
  siloDome.position.set(4.1, 6.2, -1.2);
  g.add(siloDome);

  enableShadows(g, true, true);
  return g;
}

export function buildFarmCropPlot(
  cropType: 'wheat' | 'carrots' | 'pumpkins' | 'cabbages' | 'corn' | 'onions' | 'tomatoes',
  unitCount = 8
): THREE.Group {
  const g = new THREE.Group();
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4d2b16, roughness: 0.95 });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x854d27, roughness: 0.72 });

  const bed = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.2, 3.2), soilMat);
  bed.position.y = 0.1;
  g.add(bed);

  // Low wooden perimeter posts
  for (const [fx, fz] of [
    [-2.25, -1.65],
    [0, -1.65],
    [2.25, -1.65],
    [-2.25, 1.65],
    [0, 1.65],
    [2.25, 1.65],
  ]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.58, 0.13), fenceMat);
    post.position.set(fx, 0.29, fz);
    g.add(post);
  }
  for (const fz of [-1.65, 1.65]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.09, 0.09), fenceMat);
    rail.position.set(0, 0.45, fz);
    g.add(rail);
  }

  // Individual harvestable crop units (full size; quantity alone toggles on harvest!)
  const cluster = new THREE.Group();
  cluster.name = 'cropCluster';
  cluster.position.y = 0.2;
  g.add(cluster);

  // Subtle sprout buds when stock is 0 and growing
  const sproutGrp = new THREE.Group();
  sproutGrp.name = 'growSprout';
  sproutGrp.position.y = 0.2;
  const sproutMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.65 });
  for (let s = 0; s < 3; s++) {
    const bud = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 6), sproutMat);
    bud.position.set((s - 1) * 0.9, 0.12, ((s % 2) - 0.5) * 0.7);
    sproutGrp.add(bud);
  }
  sproutGrp.visible = false;
  g.add(sproutGrp);

  const cols = unitCount <= 4 ? 2 : unitCount <= 6 ? 3 : 4;
  const rows = Math.ceil(unitCount / cols);

  for (let i = 0; i < unitCount; i++) {
    const colIdx = i % cols;
    const rowIdx = Math.floor(i / cols);
    const cx = ((colIdx / (cols - 1)) - 0.5) * 3.1;
    const cz = rows === 1 ? 0 : ((rowIdx / (rows - 1)) - 0.5) * 1.85;

    const unit = new THREE.Group();
    unit.name = 'cropUnit';
    unit.position.set(cx, 0, cz);

    if (cropType === 'wheat') {
      for (const [ox, oz] of [
        [0, 0],
        [-0.12, 0.08],
        [0.12, -0.06],
      ]) {
        const stalk = new THREE.Mesh(
          new THREE.ConeGeometry(0.13, 0.85, 7),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.7 })
        );
        stalk.position.set(ox, 0.42, oz);
        unit.add(stalk);
      }
    } else if (cropType === 'carrots') {
      const rootTop = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
      );
      rootTop.position.set(0, 0.07, 0);
      unit.add(rootTop);
      const tuft = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.46, 6),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 })
      );
      tuft.rotation.x = Math.PI;
      tuft.position.set(0, 0.32, 0);
      unit.add(tuft);
    } else if (cropType === 'pumpkins') {
      const pumpkin = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.48 })
      );
      pumpkin.scale.set(1.22, 0.84, 1.22);
      pumpkin.position.set(0, 0.22, 0);
      unit.add(pumpkin);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.05, 0.16, 6),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 })
      );
      stem.position.set(0, 0.48, 0);
      unit.add(stem);
    } else if (cropType === 'corn') {
      const stalk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.09, 1.45, 8),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.62 })
      );
      stalk.position.set(0, 0.72, 0);
      unit.add(stalk);
      const cob = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.11, 0.28, 6, 8),
        new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.42 })
      );
      cob.position.set(0.1, 0.88, 0);
      cob.rotation.z = -0.35;
      unit.add(cob);
    } else if (cropType === 'onions') {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.45 })
      );
      bulb.scale.set(1.08, 0.86, 1.08);
      bulb.position.set(0, 0.12, 0);
      unit.add(bulb);
      const shoot = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.62, 6),
        new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.6 })
      );
      shoot.position.set(0, 0.46, 0);
      unit.add(shoot);
    } else if (cropType === 'tomatoes') {
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.3, 0),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 })
      );
      bush.position.set(0, 0.36, 0);
      unit.add(bush);
      for (const [tx, ty] of [
        [-0.15, 0.3],
        [0.15, 0.45],
      ]) {
        const tom = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28 })
        );
        tom.position.set(tx, ty, 0.2);
        unit.add(tom);
      }
    } else {
      const cab = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.58 })
      );
      cab.position.set(0, 0.2, 0);
      unit.add(cab);
    }

    cluster.add(unit);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildFarmCow(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
  const spotMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const snoutMat = new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.55 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 1.55), whiteMat);
  body.position.y = 0.85;
  g.add(body);

  const spot1 = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.45, 0.62), spotMat);
  spot1.position.set(0, 0.92, -0.15);
  g.add(spot1);

  for (const [lx, lz] of [
    [-0.32, -0.55],
    [0.32, -0.55],
    [-0.32, 0.55],
    [0.32, 0.55],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.52, 0.22), whiteMat);
    leg.position.set(lx, 0.26, lz);
    g.add(leg);
  }

  const headPivot = new THREE.Group();
  headPivot.name = 'cowHead';
  headPivot.position.set(0, 1.05, 0.8);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.62, 0.68), whiteMat);
  head.position.set(0, 0, 0.25);
  headPivot.add(head);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.3, 0.24), snoutMat);
  snout.position.set(0, -0.12, 0.6);
  headPivot.add(snout);
  for (const sx of [-0.26, 0.26]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6), snoutMat);
    horn.position.set(sx, 0.36, 0.2);
    headPivot.add(horn);
  }
  g.add(headPivot);

  enableShadows(g, true, true);
  return g;
}

export function buildFarmChicken(bodyColor = 0xffffff): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.6 });
  const combMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });

  const pivot = new THREE.Group();
  pivot.name = 'chickenBody';
  pivot.position.y = 0.22;

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), bodyMat);
  torso.scale.set(0.88, 0.9, 1.25);
  torso.position.y = 0.18;
  pivot.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), bodyMat);
  head.position.set(0, 0.42, 0.2);
  pivot.add(head);

  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.14), combMat);
  comb.position.set(0, 0.56, 0.2);
  pivot.add(comb);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.4, 0.35);
  pivot.add(beak);

  g.add(pivot);
  enableShadows(g, true, true);
  return g;
}

export function buildFarmTractor(): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.18 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.8), redMat);
  hood.position.set(0, 0.92, 0.4);
  g.add(hood);

  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.2 });
  for (const lx of [-0.36, 0.36]) {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 10), headMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(lx, 0.96, 1.32);
    hl.userData.headlightLens = true;
    g.add(hl);
  }
  g.add(
    createVehicleHeadlightRig(
      [
        [-0.36, 0.96, 1.36],
        [0.36, 0.96, 1.36],
      ],
      'posZ',
      5.2,
      1.35
    )
  );

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.95), redMat);
  cab.position.set(0, 1.35, -0.75);
  g.add(cab);

  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8), tireMat);
  pipe.position.set(0.32, 1.65, 0.9);
  g.add(pipe);

  // Large rear tractor wheels
  for (const wx of [-0.72, 0.72]) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.62, -0.65);
    const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.36, 16), tireMat);
    rw.rotation.z = Math.PI / 2;
    wg.add(rw);
    const rr = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.38, 12), rimMat);
    rr.rotation.z = Math.PI / 2;
    wg.add(rr);
    g.add(wg);
  }
  // Smaller front wheels
  for (const wx of [-0.62, 0.62]) {
    const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), tireMat);
    fw.rotation.z = Math.PI / 2;
    fw.position.set(wx, 0.34, 0.95);
    g.add(fw);
  }

  enableShadows(g, true, true);
  return g;
}

// -----------------------------------------------------------------------------
// 11. Bakery Door-Side Wall Artifacts, Extended Farm, City Exchange & Basket
// -----------------------------------------------------------------------------
export function buildBreadDisplayRack(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4328, roughness: 0.65 });
  const crustMat = new THREE.MeshStandardMaterial({ color: 0xd98a3c, roughness: 0.62 });
  const linenMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.8 });

  for (const sx of [-1.25, 1.25]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.2, 0.72), woodMat);
    post.position.set(sx, 1.6, 0);
    g.add(post);
  }
  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.22, 0.8), woodMat);
  topHeader.position.y = 3.22;
  g.add(topHeader);

  for (const sy of [0.65, 1.55, 2.45]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.1, 0.68), woodMat);
    shelf.position.y = sy;
    g.add(shelf);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 0.56), linenMat);
    cloth.position.y = sy + 0.06;
    g.add(cloth);
    for (let i = -2; i <= 2; i++) {
      const loaf = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.28, 6, 10), crustMat);
      loaf.rotation.x = Math.PI / 2;
      loaf.position.set(i * 0.42, sy + 0.16, 0);
      g.add(loaf);
    }
  }

  enableShadows(g, true, true);
  return g;
}

export function buildGiftWrapStation(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.62 });
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const ribbonCols = [0xec4899, 0xfacc15, 0x38bdf8, 0x10b981];

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.25, 0.95), woodMat);
  base.position.y = 0.625;
  g.add(base);

  const top = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.1, 1.05), marbleMat);
  top.position.y = 1.28;
  g.add(top);

  // Stacked takeaway cake boxes on left side of station
  for (let b = 0; b < 3; b++) {
    const bx = buildGiftWrappedCake(ribbonCols[b]);
    bx.scale.setScalar(0.32 - b * 0.03);
    bx.position.set(-0.62, 1.33 + b * 0.45, 0);
    g.add(bx);
  }

  // Ribbon spool rack on right side
  const rack = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8), woodMat);
  rack.rotation.z = Math.PI / 2;
  rack.position.set(0.55, 1.75, -0.15);
  g.add(rack);
  ribbonCols.forEach((col, i) => {
    const spool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.14, 12),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 })
    );
    spool.rotation.z = Math.PI / 2;
    spool.position.set(0.2 + i * 0.23, 1.75, -0.15);
    g.add(spool);
  });

  enableShadows(g, true, true);
  return g;
}

export function buildMountedCopperPansPlaque(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3720, roughness: 0.6 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.8 });

  const rail = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 0.12), woodMat);
  g.add(rail);

  [-0.75, 0, 0.75].forEach((px, idx) => {
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 8), steelMat);
    hook.rotation.x = Math.PI / 2;
    hook.position.set(px, 0, 0.1);
    g.add(hook);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.04), steelMat);
    handle.position.set(px, -0.25, 0.14);
    g.add(handle);

    const pan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 - idx * 0.03, 0.22 - idx * 0.03, 0.08, 16),
      copperMat
    );
    pan.rotation.x = Math.PI / 2;
    pan.position.set(px, -0.62, 0.14);
    g.add(pan);
  });

  enableShadows(g, true, false);
  return g;
}

export function buildWallGarlandBunting(width = 7.6): THREE.Group {
  const g = new THREE.Group();
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 });
  const flowerCols = [0xf43f5e, 0xfacc15, 0xf472b6, 0x38bdf8, 0xa855f7];

  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = (t - 0.5) * width;
    const y = -Math.sin(t * Math.PI) * 0.42;
    const cluster = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), leafMat);
    cluster.position.set(x, y, 0);
    g.add(cluster);

    if (i % 2 === 1) {
      const flower = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshStandardMaterial({ color: flowerCols[i % flowerCols.length], roughness: 0.4 })
      );
      flower.position.set(x, y - 0.06, 0.09);
      g.add(flower);
    }
  }
  return g;
}

export function buildFarmHorse(bodyColor = 0x8b4513): THREE.Group {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.62 });
  const maneMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.78, 1.65), coatMat);
  body.position.y = 1.05;
  g.add(body);

  for (const [lx, lz] of [
    [-0.28, -0.62],
    [0.28, -0.62],
    [-0.28, 0.62],
    [0.28, 0.62],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.18), coatMat);
    leg.position.set(lx, 0.36, lz);
    g.add(leg);
  }

  const headPivot = new THREE.Group();
  headPivot.name = 'horseHead';
  headPivot.position.set(0, 1.32, 0.72);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.62, 0.4), coatMat);
  neck.rotation.x = 0.42;
  neck.position.set(0, 0.24, 0.14);
  headPivot.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.68), coatMat);
  head.position.set(0, 0.46, 0.42);
  headPivot.add(head);
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.22), maneMat);
  mane.rotation.x = 0.42;
  mane.position.set(0, 0.34, 0.02);
  headPivot.add(mane);
  g.add(headPivot);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), maneMat);
  tail.position.set(0, 0.92, -0.92);
  tail.rotation.x = -0.3;
  g.add(tail);

  enableShadows(g, true, true);
  return g;
}

export function buildFarmDuck(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), bodyMat);
  body.scale.set(0.9, 0.82, 1.35);
  body.position.y = 0.26;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), headMat);
  head.position.set(0, 0.48, 0.22);
  g.add(head);

  const beak = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.16), beakMat);
  beak.position.set(0, 0.46, 0.37);
  g.add(beak);

  enableShadows(g, true, true);
  return g;
}

export function buildFarmChick(): THREE.Group {
  const g = new THREE.Group();
  const chickMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.55 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), chickMat);
  body.position.y = 0.15;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), chickMat);
  head.position.set(0, 0.28, 0.08);
  g.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.27, 0.19);
  g.add(beak);

  enableShadows(g, true, true);
  return g;
}

export function buildCoconutTree(): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.85 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.62 });
  const cocoMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.72 });

  for (let s = 0; s < 5; s++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 - s * 0.022, 0.28 - s * 0.022, 0.85, 10),
      trunkMat
    );
    seg.position.set(s * 0.09, 0.42 + s * 0.78, 0);
    seg.rotation.z = -0.08;
    g.add(seg);
  }

  const topX = 0.42;
  const topY = 4.15;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 1.55), frondMat);
    frond.position.set(topX + Math.sin(a) * 0.78, topY - 0.1, Math.cos(a) * 0.78);
    frond.rotation.y = a;
    frond.rotation.x = 0.36;
    g.add(frond);
  }

  // Individual coconuts (full-sized units; visible count reflects remaining stock)
  const cluster = new THREE.Group();
  cluster.name = 'cropCluster';
  cluster.position.set(topX, topY - 0.28, 0);
  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), cocoMat);
    nut.name = 'cropUnit';
    nut.position.set(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26);
    cluster.add(nut);
  }
  g.add(cluster);

  enableShadows(g, true, true);
  return g;
}

export function buildFarmEggNest(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 });
  const strawMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.9 });
  const eggMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.26 });

  const coop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.65, 1.8), woodMat);
  coop.position.set(0, 0.825, -0.5);
  g.add(coop);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.9, 0.95, 4),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.68 })
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 2.08, -0.5);
  g.add(roof);

  const nestBox = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.12, 0.26, 16), strawMat);
  nestBox.position.set(0, 0.13, 0.85);
  g.add(nestBox);

  // 8 full-sized individual eggs (matching maxStock = 8)
  const cluster = new THREE.Group();
  cluster.name = 'cropCluster';
  cluster.position.set(0, 0.28, 0.85);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rad = i % 2 === 0 ? 0.48 : 0.24;
    const egg = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), eggMat);
    egg.name = 'cropUnit';
    egg.scale.set(0.85, 1.25, 0.85);
    egg.position.set(Math.cos(a) * rad, 0.08, Math.sin(a) * rad * 0.88);
    cluster.add(egg);
  }
  g.add(cluster);

  enableShadows(g, true, true);
  return g;
}

export function buildFarmPond(): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.82 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0284c7,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 0.9,
  });

  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.1, 24), waterMat);
  water.position.y = 0.05;
  g.add(water);

  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (i % 3) * 0.08, 0), rockMat);
    rock.scale.set(1.2, 0.65, 1.0);
    rock.position.set(Math.cos(a) * 2.45, 0.14, Math.sin(a) * 2.45);
    g.add(rock);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildTownBuildingExchange(
  awningTex: THREE.Texture,
  signTex?: THREE.Texture
): THREE.Group {
  const g = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.88 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.44,
    roughness: 0.08,
    clearcoat: 1.0,
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.34, 4.6), navyMat);
  plinth.position.y = 0.17;
  g.add(plinth);
  const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 0.8), marbleMat);
  step.position.set(0, 0.1, 2.65);
  g.add(step);

  const body = new THREE.Mesh(new THREE.BoxGeometry(5.1, 3.46, 4.0), marbleMat);
  body.position.y = 2.06;
  g.add(body);

  // Classical portico columns
  for (const cx of [-2.05, -0.92, 0.92, 2.05]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.42, 14), marbleMat);
    col.position.set(cx, 2.04, 2.18);
    g.add(col);
  }

  // Grand Triangular Pediment + Gold Coin Emblem raised completely clear of the front signboard
  const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.22, 4.35), goldMat);
  goldTrim.position.y = 3.84;
  g.add(goldTrim);

  const pediment = new THREE.Mesh(new THREE.ConeGeometry(3.65, 1.55, 4), navyMat);
  pediment.rotation.y = Math.PI / 4;
  pediment.position.y = 4.72;
  g.add(pediment);

  const roofCoin = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.18, 22), goldMat);
  roofCoin.rotation.x = Math.PI / 2;
  roofCoin.position.set(0, 5.75, 0);
  g.add(roofCoin);

  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 0.16, 1.05),
    new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.55 })
  );
  awning.position.set(0, 2.62, 2.48);
  awning.rotation.x = 0.24;
  g.add(awning);

  if (signTex) {
    const signFrame = new THREE.Mesh(new THREE.BoxGeometry(3.76, 1.02, 0.12), goldMat);
    signFrame.position.set(0, 3.42, 2.66);
    g.add(signFrame);
    for (const bx of [-1.42, 1.42]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.6), goldMat);
      strut.position.set(bx, 3.42, 2.38);
      g.add(strut);
    }
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.9, 0.14),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 })
    );
    signBoard.position.set(0, 3.42, 2.76);
    g.add(signBoard);
  }

  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.25, 0.2), goldMat);
  doorFrame.position.set(0, 1.44, 2.0);
  g.add(doorFrame);
  const door = createHingedDoor(1.24, 2.06, 0x1e293b, 0xfbbf24, [0, 0.34, 2.04], true);
  g.add(door);

  for (const wx of [-1.52, 1.52]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.25, 0.12), glassMat);
    win.position.set(wx, 1.68, 2.02);
    win.userData.nightWindow = true;
    win.userData.dayEmissive = 0.05;
    win.userData.nightEmissive = 1.15;
    g.add(win);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildFirstPersonBasket(): {
  root: THREE.Group;
  itemSlotsGroup: THREE.Group;
} {
  const root = new THREE.Group();
  const wickerMat = new THREE.MeshStandardMaterial({ color: 0xb4783e, roughness: 0.78 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.65 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.16, 16), wickerMat);
  root.add(body);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 18), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.08;
  root.add(rim);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.016, 8, 18, Math.PI), rimMat);
  handle.position.y = 0.08;
  root.add(handle);

  const itemSlotsGroup = new THREE.Group();
  itemSlotsGroup.position.y = 0.07;
  root.add(itemSlotsGroup);

  return { root, itemSlotsGroup };
}

export function syncBasketMeshes(slotsGroup: THREE.Group, basket: BasketInventory) {
  while (slotsGroup.children.length > 0) {
    const ch = slotsGroup.children[0] as THREE.Mesh;
    slotsGroup.remove(ch);
    ch.geometry?.dispose();
    if (ch.material && !Array.isArray(ch.material)) ch.material.dispose();
  }

  const itemColors: Record<keyof BasketInventory, number> = {
    corn: 0xfacc15,
    wheat: 0xfde047,
    carrots: 0xf97316,
    onions: 0xa855f7,
    coconuts: 0x5c3420,
    eggs: 0xfffbeb,
    pumpkins: 0xea580c,
    tomatoes: 0xef4444,
  };

  let idx = 0;
  (Object.keys(basket) as (keyof BasketInventory)[]).forEach((key) => {
    const count = Math.min(3, basket[key] ?? 0);
    for (let k = 0; k < count; k++) {
      if (idx >= 12) return;
      const a = (idx / 12) * Math.PI * 2;
      const r = idx < 6 ? 0.085 : 0.04;
      const y = idx < 6 ? 0.02 : 0.07;
      const geo =
        key === 'corn' || key === 'carrots'
          ? new THREE.CapsuleGeometry(0.026, 0.06, 4, 6)
          : new THREE.SphereGeometry(0.042, 8, 8);
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color: itemColors[key], roughness: 0.45 })
      );
      mesh.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      slotsGroup.add(mesh);
      idx += 1;
    }
  });
}

// -----------------------------------------------------------------------------
// 12. Book Shop 3D Price Tag, First-Person Book Bag, Exchange Props & City Details
// -----------------------------------------------------------------------------
export function buildPriceTagStand(tex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 });
  const cardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.03, 12), brassMat);
  base.position.y = 0.015;
  g.add(base);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), brassMat);
  stem.position.y = 0.08;
  g.add(stem);

  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.19, 0.018),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
  );
  backing.position.set(0, 0.18, 0);
  backing.rotation.x = -0.45;
  g.add(backing);

  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), cardMat);
  face.position.set(0, 0.184, 0.011);
  face.rotation.x = -0.45;
  g.add(face);

  enableShadows(g, true, false);
  return g;
}

export function buildFirstPersonBookBag(): {
  root: THREE.Group;
  bookSlotsGroup: THREE.Group;
} {
  const root = new THREE.Group();
  const canvasMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.58 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 });

  // Structured tote/satchel body
  const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.16), canvasMat);
  root.add(bagBody);

  // Leather side straps + buckle
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.04, 0.17), trimMat);
  strap.position.y = 0.05;
  root.add(strap);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.18), brassMat);
  buckle.position.y = 0.05;
  root.add(buckle);

  // Tote Handles
  for (const hz of [-0.055, 0.055]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 8, 16, Math.PI), trimMat);
    handle.position.set(0, 0.13, hz);
    root.add(handle);
  }

  const bookSlotsGroup = new THREE.Group();
  bookSlotsGroup.position.set(0, 0.12, 0);
  root.add(bookSlotsGroup);

  return { root, bookSlotsGroup };
}

export function syncBookBagMeshes(
  slotsGroup: THREE.Group,
  bookIds: string[],
  catalog: BookCatalogItem[]
) {
  while (slotsGroup.children.length > 0) {
    const ch = slotsGroup.children[0] as THREE.Mesh;
    slotsGroup.remove(ch);
    ch.geometry?.dispose();
    if (ch.material && !Array.isArray(ch.material)) ch.material.dispose();
  }

  bookIds.slice(0, 6).forEach((id, idx) => {
    const book = catalog.find((b) => b.id === id);
    const colHex = book ? parseInt(book.colorHex.replace('#', ''), 16) : 0xbe123c;
    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.14, 0.12),
      new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.42 })
    );
    spine.position.set(-0.1 + idx * 0.042, 0.03, 0);
    spine.rotation.z = (idx - 2) * 0.04;
    slotsGroup.add(spine);

    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.136, 0.108),
      new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.85 })
    );
    pages.position.set(-0.1 + idx * 0.042, 0.034, 0);
    pages.rotation.z = (idx - 2) * 0.04;
    slotsGroup.add(pages);
  });
}

export function buildFarmProduceMiniProp(itemId: FarmItemId): THREE.Group {
  const g = new THREE.Group();
  if (itemId === 'tomatoes') {
    for (const [ox, oz] of [
      [-0.08, 0],
      [0.08, 0.05],
      [0, -0.07],
    ]) {
      const t = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28 })
      );
      t.position.set(ox, 0.09, oz);
      g.add(t);
    }
  } else if (itemId === 'onions') {
    for (const [ox, oz] of [
      [-0.07, 0.02],
      [0.08, -0.02],
    ]) {
      const o = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.42 })
      );
      o.position.set(ox, 0.1, oz);
      g.add(o);
      const top = new THREE.Mesh(
        new THREE.ConeGeometry(0.04, 0.12, 6),
        new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.6 })
      );
      top.position.set(ox, 0.22, oz);
      g.add(top);
    }
  } else if (itemId === 'carrots') {
    for (let i = -1; i <= 1; i++) {
      const c = new THREE.Mesh(
        new THREE.ConeGeometry(0.055, 0.24, 8),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })
      );
      c.rotation.x = Math.PI / 2;
      c.rotation.z = i * 0.25;
      c.position.set(i * 0.07, 0.06, 0);
      g.add(c);
    }
  } else if (itemId === 'pumpkins') {
    const p = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.48 })
    );
    p.scale.set(1.2, 0.85, 1.2);
    p.position.y = 0.14;
    g.add(p);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.03, 0.08, 6),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 })
    );
    stem.position.y = 0.28;
    g.add(stem);
  } else if (itemId === 'eggs') {
    for (const [ox, oz] of [
      [-0.07, 0],
      [0.07, 0.04],
      [0, -0.07],
    ]) {
      const e = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.24 })
      );
      e.scale.set(0.85, 1.25, 0.85);
      e.position.set(ox, 0.085, oz);
      g.add(e);
    }
  } else if (itemId === 'corn') {
    for (const ox of [-0.06, 0.06]) {
      const cob = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.055, 0.16, 6, 8),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
      );
      cob.rotation.z = ox < 0 ? 0.35 : -0.35;
      cob.position.set(ox, 0.12, 0);
      g.add(cob);
    }
  } else if (itemId === 'wheat') {
    for (let i = -1; i <= 1; i++) {
      const sheaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.07, 0.28, 7),
        new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.65 })
      );
      sheaf.position.set(i * 0.07, 0.14, 0);
      sheaf.rotation.z = -i * 0.15;
      g.add(sheaf);
    }
  } else {
    // coconuts
    for (const ox of [-0.07, 0.07]) {
      const nut = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x5c3420, roughness: 0.72 })
      );
      nut.position.set(ox, 0.1, 0);
      g.add(nut);
    }
  }
  enableShadows(g, true, false);
  return g;
}

export function buildHospitalAmbulance(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.45 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.1,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.18, 2.35), whiteMat);
  box.position.set(0, 0.84, -0.45);
  g.add(box);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.92, 0.98), whiteMat);
  cab.position.set(0, 0.71, 1.12);
  g.add(cab);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.42, 0.12), glassMat);
  windshield.position.set(0, 0.94, 1.58);
  g.add(windshield);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.2, 2.38), redMat);
  stripe.position.set(0, 0.65, -0.45);
  g.add(stripe);
  // Red crosses on sides
  for (const sx of [-0.79, 0.79]) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.48), redMat);
    ch.position.set(sx, 1.08, -0.45);
    g.add(ch);
    const cv = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.14), redMat);
    cv.position.set(sx, 1.08, -0.45);
    g.add(cv);
  }
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.22), beaconMat);
  beacon.position.set(0, 1.24, 1.08);
  g.add(beacon);

  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.24 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.24 });
  for (const lx of [-0.52, 0.52]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), headMat);
    hl.position.set(lx, 0.56, 1.63);
    hl.userData.headlightLens = true;
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), tailMat);
    tl.position.set(lx, 0.62, -1.64);
    tl.userData.taillightLens = true;
    g.add(tl);
  }
  g.add(
    createVehicleHeadlightRig(
      [
        [-0.52, 0.56, 1.67],
        [0.52, 0.56, 1.67],
      ],
      'posZ',
      5.8,
      1.5
    )
  );

  const wGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 14);
  for (const [wx, wz] of [
    [-0.76, 1.08],
    [0.76, 1.08],
    [-0.76, -0.92],
    [0.76, -0.92],
  ]) {
    const w = new THREE.Mesh(wGeo, tireMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.28, wz);
    g.add(w);
  }
  beacon.name = 'ambulanceBeacon';

  enableShadows(g, true, true);
  return g;
}

export function buildDirectionalSignpost(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4328, roughness: 0.65 });
  const armColors = [0xec4899, 0x059669, 0xf59e0b, 0x0284c7];

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.24, 12), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 }));
  base.position.y = 0.12;
  g.add(base);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 2.55, 10), woodMat);
  post.position.y = 1.3;
  g.add(post);

  armColors.forEach((col, i) => {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.22, 0.08),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 })
    );
    arm.position.set(0, 2.35 - i * 0.28, 0);
    arm.rotation.y = (i * Math.PI) / 2 + 0.3;
    arm.translateX(0.38);
    g.add(arm);
  });

  enableShadows(g, true, true);
  return g;
}

export function buildPlanterBox(flowerColor = 0xf43f5e): THREE.Group {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.68 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x452715, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 });
  const flowerMat = new THREE.MeshStandardMaterial({ color: flowerColor, roughness: 0.4 });

  const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.48, 0.56), boxMat);
  box.position.y = 0.24;
  g.add(box);
  const soil = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.44), soilMat);
  soil.position.y = 0.47;
  g.add(soil);

  for (let i = -1; i <= 1; i++) {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), leafMat);
    bush.position.set(i * 0.34, 0.6, 0);
    g.add(bush);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), flowerMat);
    fl.position.set(i * 0.34 + 0.04, 0.78, 0.05);
    g.add(fl);
  }

  enableShadows(g, true, true);
  return g;
}

export function buildStreetHydrant(): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.25 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28, metalness: 0.8 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.62, 12), redMat);
  body.position.y = 0.31;
  g.add(body);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), capMat);
  dome.position.y = 0.64;
  g.add(dome);
  const nozzles = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 8), capMat);
  nozzles.rotation.z = Math.PI / 2;
  nozzles.position.y = 0.46;
  g.add(nozzles);

  enableShadows(g, true, false);
  return g;
}

export function buildAirfieldWindsock(): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.75 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.8, 10), poleMat);
  pole.position.y = 1.9;
  g.add(pole);

  const sockPivot = new THREE.Group();
  sockPivot.name = 'windsockPivot';
  sockPivot.position.set(0, 3.65, 0);
  for (let s = 0; s < 4; s++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 - s * 0.028, 0.2 - s * 0.028, 0.28, 12),
      s % 2 === 0 ? orangeMat : whiteMat
    );
    seg.rotation.z = Math.PI / 2;
    seg.position.set(0.24 + s * 0.28, -s * 0.04, 0);
    sockPivot.add(seg);
  }
  g.add(sockPivot);

  enableShadows(g, true, false);
  return g;
}

export function buildRailwaySignal(): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.9 });
  const armMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.4, 10), ironMat);
  post.position.y = 1.7;
  g.add(post);

  const lampBox = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.34, 0.24), ironMat);
  lampBox.position.set(0, 2.95, 0);
  g.add(lampBox);

  for (const lx of [-0.18, 0.18]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), redMat);
    lamp.position.set(lx, 2.95, 0.13);
    g.add(lamp);
  }

  const gateArm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.08), armMat);
  gateArm.position.set(1.1, 1.15, 0.1);
  gateArm.rotation.z = 0.75;
  g.add(gateArm);

  enableShadows(g, true, false);
  return g;
}






