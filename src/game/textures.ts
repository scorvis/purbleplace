import * as THREE from 'three';
import type { PairSymbol } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createCobblestoneTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#8b6f52';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 8;
  const cw = 512 / cols;
  const ch = 512 / rows;

  const shades = ['#cfb596', '#c2a584', '#d8c0a2', '#b69774', '#cab08e'];
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset + 3;
      const y = r * ch + 3;
      const w = cw - 6;
      const h = ch - 6;
      const shade = shades[(r * 7 + c * 3 + 16) % shades.length];
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 245, 228, 0.26)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, w - 4, h - 4, 8);
      ctx.stroke();
    }
  }
  return finalizeColorTexture(canvas, anisotropy, 4, 4);
}

export function createGrassTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#539e42';
  ctx.fillRect(0, 0, 512, 512);

  const drawWrappedCircle = (x: number, y: number, r: number, color: string) => {
    ctx.fillStyle = color;
    for (let ox = -512; ox <= 512; ox += 512) {
      if (ox === -512 && x - r >= 0) continue;
      if (ox === 512 && x + r <= 512) continue;
      for (let oy = -512; oy <= 512; oy += 512) {
        if (oy === -512 && y - r >= 0) continue;
        if (oy === 512 && y + r <= 512) continue;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  for (let i = 0; i < 620; i++) {
    const x = (i * 97 + 13) % 512;
    const y = (i * 53 + 29) % 512;
    const r = 7 + (i % 16);
    const col =
      i % 3 === 0
        ? 'rgba(124, 201, 88, 0.28)'
        : i % 3 === 1
        ? 'rgba(56, 124, 46, 0.26)'
        : 'rgba(156, 214, 98, 0.17)';
    drawWrappedCircle(x, y, r, col);
  }

  // Subtle mowed grass blade tufts for organic meadow grain
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const x = (i * 149 + 7) % 512;
    const y = (i * 193 + 19) % 512;
    const lean = ((i % 5) - 2) * 1.4;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(42, 102, 34, 0.26)' : 'rgba(176, 228, 120, 0.24)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lean, y - 6 - (i % 4));
    ctx.stroke();
  }

  // Subtle clover & tiny wildflower speckles for natural meadow depth
  for (let i = 0; i < 75; i++) {
    const x = (i * 173 + 29) % 512;
    const y = (i * 211 + 41) % 512;
    const col = i % 5 === 0 ? 'rgba(254, 240, 138, 0.48)' : 'rgba(255, 255, 255, 0.36)';
    drawWrappedCircle(x, y, 2.0, col);
  }
  return finalizeColorTexture(canvas, anisotropy, 8, 8);
}

export function createTiledPlazaTexture(
  anisotropy: number,
  tileColorA = '#e2d8c7',
  tileColorB = '#d4c6b0',
  groutColor = '#8c7e6a',
  cells = 6,
  repeat = 3
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = groutColor;
  ctx.fillRect(0, 0, 512, 512);

  const size = 512 / cells;
  const pad = 4;
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const x = c * size + pad;
      const y = r * size + pad;
      const w = size - pad * 2;
      const h = size - pad * 2;
      ctx.fillStyle = (r + c) % 2 === 0 ? tileColorA : tileColorB;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 5);
      ctx.fill();

      // Top-left bevel highlight & bottom-right inner shade
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + h - 4);
      ctx.lineTo(x + 4, y + 4);
      ctx.lineTo(x + w - 4, y + 4);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(15,23,42,0.14)';
      ctx.beginPath();
      ctx.moveTo(x + w - 4, y + 6);
      ctx.lineTo(x + w - 4, y + h - 4);
      ctx.lineTo(x + 6, y + h - 4);
      ctx.stroke();
    }
  }
  return finalizeColorTexture(canvas, anisotropy, repeat, repeat);
}

export function createBrownCheckedGroundTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  // Warm dark-walnut seams between timber/earth tiles (farm-style warm wood ground)
  ctx.fillStyle = '#4c2c16';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 4;
  const cols = 4;
  const wCell = 512 / cols;
  const hCell = 512 / rows;
  const pad = 4;
  const warmWoodShades = [
    '#9a653c',
    '#885530',
    '#a36c42',
    '#7d4c29',
    '#915d36',
    '#82512c',
  ];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * wCell + pad;
      const y = r * hCell + pad;
      const w = wCell - pad * 2;
      const h = hCell - pad * 2;
      const baseHex = warmWoodShades[(r * 3 + c * 2) % warmWoodShades.length];

      ctx.fillStyle = baseHex;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fill();

      // Natural wood-grain plank fibers inside each brown checked square
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.clip();

      const horizontalGrain = (r + c) % 2 === 0;
      const grainSteps = 9;
      for (let g = 0; g < grainSteps; g++) {
        ctx.strokeStyle =
          g % 2 === 0 ? 'rgba(58, 30, 12, 0.24)' : 'rgba(236, 185, 132, 0.16)';
        ctx.lineWidth = 2 + (g % 2);
        ctx.beginPath();
        if (horizontalGrain) {
          const gy = y + ((g + 0.6) / grainSteps) * h;
          ctx.moveTo(x, gy);
          ctx.bezierCurveTo(
            x + w * 0.35,
            gy + ((g % 3) - 1) * 4,
            x + w * 0.7,
            gy - ((g % 3) - 1) * 4,
            x + w,
            gy
          );
        } else {
          const gx = x + ((g + 0.6) / grainSteps) * w;
          ctx.moveTo(gx, y);
          ctx.bezierCurveTo(
            gx + ((g % 3) - 1) * 4,
            y + h * 0.35,
            gx - ((g % 3) - 1) * 4,
            y + h * 0.7,
            gx,
            y + h
          );
        }
        ctx.stroke();
      }
      ctx.restore();

      // Warm bevel highlight & dark walnut groove edge
      ctx.strokeStyle = 'rgba(255, 224, 184, 0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + h - 4);
      ctx.lineTo(x + 4, y + 4);
      ctx.lineTo(x + w - 4, y + 4);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(38, 19, 8, 0.28)';
      ctx.beginPath();
      ctx.moveTo(x + w - 4, y + 6);
      ctx.lineTo(x + w - 4, y + h - 4);
      ctx.lineTo(x + 6, y + h - 4);
      ctx.stroke();
    }
  }
  return finalizeColorTexture(canvas, anisotropy, 44, 44);
}

export function createSoilLoamTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#6f482b';
  ctx.fillRect(0, 0, 512, 512);

  // Plowed furrow bands
  for (let r = 0; r < 16; r++) {
    const y = r * 32;
    ctx.fillStyle = r % 2 === 0 ? 'rgba(54, 32, 16, 0.34)' : 'rgba(146, 100, 62, 0.22)';
    ctx.fillRect(0, y, 512, 16);
  }
  for (let i = 0; i < 420; i++) {
    const x = (i * 127) % 512;
    const y = (i * 83) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 24, 12, 0.32)' : 'rgba(180, 134, 86, 0.24)';
    ctx.fillRect(x, y, 5, 4);
  }
  return finalizeColorTexture(canvas, anisotropy, 4, 4);
}

export function createAirfieldApronTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 128, 0);
    ctx.lineTo(i * 128, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * 128);
    ctx.lineTo(512, i * 128);
    ctx.stroke();
  }
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 476, 476);
  return finalizeColorTexture(canvas, anisotropy, 2, 2);
}

export function createWoodGrainTexture(anisotropy: number, baseHex = '#8d5b3c'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 64; i++) {
    const y = i * 8;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(56, 30, 14, 0.16)' : 'rgba(255, 224, 192, 0.08)';
    ctx.lineWidth = 2 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + ((i % 5) - 2) * 3, 340, y - ((i % 4) - 1.5) * 3, 512, y);
    ctx.stroke();
  }
  return finalizeColorTexture(canvas, anisotropy, 2, 2);
}

export function createStripedTexture(
  anisotropy: number,
  colorA: string,
  colorB: string,
  stripes = 8,
  repeatX = 1
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const w = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * w, 0, w + 1, 256);
  }
  return finalizeColorTexture(canvas, anisotropy, repeatX, 1);
}

export function createCheckerTexture(
  anisotropy: number,
  colorA = '#f4ede2',
  colorB = '#d8cbb8',
  cells = 8
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const size = 512 / cells;
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? colorA : colorB;
      ctx.fillRect(c * size, r * size, size, size);
    }
  }
  return finalizeColorTexture(canvas, anisotropy, 3, 3);
}

export function createConveyorBeltTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#333b48';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 8; i++) {
    const x = i * 32;
    ctx.fillStyle = '#252b36';
    ctx.fillRect(x, 0, 6, 256);
    ctx.fillStyle = '#485263';
    ctx.fillRect(x + 6, 0, 3, 256);

    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 14, 108);
    ctx.lineTo(x + 22, 128);
    ctx.lineTo(x + 14, 148);
    ctx.stroke();
  }
  return finalizeColorTexture(canvas, anisotropy, 4, 1);
}

export function createMarbleTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#f8f5f0';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(180, 175, 168, 0.28)' : 'rgba(210, 200, 190, 0.22)';
    ctx.lineWidth = 1.5 + (i % 3);
    ctx.beginPath();
    const y0 = (i * 31) % 512;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(160, y0 + 28, 340, y0 - 24, 512, (y0 + 40) % 512);
    ctx.stroke();
  }
  return finalizeColorTexture(canvas, anisotropy, 3, 1);
}

export function createChalkboardTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#1f332c';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#8d5b3c';
  ctx.lineWidth = 16;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('COMFY CAKES BAKERY', 256, 62);

  ctx.fillStyle = '#fbcfe8';
  ctx.font = '600 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Freshly Baked Daily · Custom Orders', 256, 106);

  ctx.fillStyle = '#a7f3d0';
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('1. Pan   2. Batter   3. Cream   4. Toppings   5. Topper', 256, 160);

  ctx.fillStyle = '#fde68a';
  ctx.fillText('Deliver Right -> Gift Box  |  Wrong -> Dustbin!', 256, 202);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createBakerySignTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#3f1d2b';
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 44px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('COMFY CAKES', 256, 76);

  ctx.fillStyle = '#fbcfe8';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ARTISAN BAKERY & PASTRY SHOP', 256, 118);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createRoadTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#3f3833';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain speckles for depth & contrast
  for (let i = 0; i < 320; i++) {
    const sx = (i * 137) % 512;
    const sy = (i * 89) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.18)';
    ctx.fillRect(sx, sy, 4, 4);
  }

  // Side concrete curb trim with inner shadow bevel
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 28, 512);
  ctx.fillRect(484, 0, 28, 512);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(28, 0, 7, 512);
  ctx.fillRect(477, 0, 7, 512);

  // Crisp double-white edge strips + dashed golden center lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(40, 0, 5, 512);
  ctx.fillRect(467, 0, 5, 512);

  ctx.fillStyle = '#facc15';
  for (let y = 16; y < 512; y += 84) {
    ctx.fillRect(249, y, 14, 46);
  }
  return finalizeColorTexture(canvas, anisotropy, 1, 6);
}

export function createMenuBoardTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 320);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 320);

  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 306);

  ctx.fillStyle = '#fbcfe8';
  ctx.font = 'bold 26px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TODAY SPECIAL', 128, 56);

  ctx.fillStyle = '#fef3c7';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Berry Cream Cake', 128, 112);
  ctx.fillText('Warm Espresso', 128, 152);
  ctx.fillText('Fresh Macarons', 128, 192);

  ctx.fillStyle = '#86efac';
  ctx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('OPEN NOW!', 128, 258);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createBeverageBoardTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 30px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ESPRESSO & LATTE BAR', 256, 52);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Vanilla Latte  ·  Caramel Mocha  ·  Espresso', 256, 108);
  ctx.fillStyle = '#fbcfe8';
  ctx.fillText('Berry Smoothie  ·  Matcha Latte  ·  Hot Cocoa', 256, 150);

  ctx.fillStyle = '#86efac';
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Walk past the bar to reach the Cake Kitchen ->', 256, 206);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createCakePatternTexture(
  baseHex: string,
  pattern: 'stripes' | 'polkadots' | 'checker',
  anisotropy = 4
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (pattern === 'stripes') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    for (let x = 0; x < 256; x += 32) {
      ctx.fillRect(x, 0, 14, 256);
    }
  } else if (pattern === 'polkadots') {
    const dotCols = ['#ffffff', '#fef08a', '#fbcfe8', '#a7f3d0'];
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        ctx.fillStyle = dotCols[(r + c) % dotCols.length];
        ctx.beginPath();
        ctx.arc(c * 44 + (r % 2) * 20 + 12, r * 44 + 14, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'checker') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    const s = 32;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 2 === 0) ctx.fillRect(c * s, r * s, s, s);
      }
    }
  }

  return finalizeColorTexture(canvas, anisotropy, 2, 1);
}

export function createCakeCardTexture(
  cardType: 'birthday' | 'congrats' | 'love' | 'custom',
  customText: string
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 160);
  const bg =
    cardType === 'birthday'
      ? '#fff1f2'
      : cardType === 'congrats'
      ? '#fefce8'
      : cardType === 'love'
      ? '#fdf2f8'
      : '#eff6ff';
  const border =
    cardType === 'birthday'
      ? '#db2777'
      : cardType === 'congrats'
      ? '#d97706'
      : cardType === 'love'
      ? '#e11d48'
      : '#2563eb';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 160);

  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 144);

  // Decorative confetti dots
  const conf = ['#f43f5e', '#facc15', '#34d399', '#60a5fa'];
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = conf[i % conf.length];
    ctx.beginPath();
    ctx.arc(24 + ((i * 53) % 208), 22 + ((i * 37) % 116), 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = border;
  ctx.textAlign = 'center';
  const title =
    cardType === 'birthday'
      ? 'HAPPY BIRTHDAY!'
      : cardType === 'congrats'
      ? 'CONGRATS!'
      : cardType === 'love'
      ? 'WITH LOVE'
      : (customText.trim() || 'SWEET WISHES').slice(0, 18);

  ctx.font = 'bold 24px "Bricolage Grotesque", sans-serif';
  ctx.fillText(title, 128, customText.trim() && cardType !== 'custom' ? 68 : 88);

  if (customText.trim() && cardType !== 'custom') {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(customText.trim().slice(0, 18), 128, 112);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCakeWritingTexture(text: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 96);
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 88, 28);
  ctx.fill();
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#be185d';
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((text.trim() || 'Purble').slice(0, 16), 128, 49);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createRadialShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
  grad.addColorStop(0, 'rgba(10, 14, 24, 0.78)');
  grad.addColorStop(0.55, 'rgba(10, 14, 24, 0.36)');
  grad.addColorStop(1, 'rgba(10, 14, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCloverBackTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  // Rich purble-teal framed back
  ctx.fillStyle = '#5c3c92';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#e7c977';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, 224, 224);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 200, 200);

  // 4-leaf clover emblem
  ctx.save();
  ctx.translate(128, 124);
  ctx.fillStyle = '#7ad47a';
  ctx.strokeStyle = '#2d6834';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
    ctx.beginPath();
    ctx.arc(0, -28, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(8, 36, 18, 56);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#7ad47a';
  ctx.stroke();
  ctx.restore();

  return finalizeColorTexture(canvas, anisotropy);
}

const SYMBOL_PALETTE: Record<PairSymbol, { bg: string; fg: string; accent: string; label: string }> = {
  clover: { bg: '#f4fbf2', fg: '#32964b', accent: '#79d678', label: 'Clover' },
  cake: { bg: '#fff5f7', fg: '#d94878', accent: '#f9a8c4', label: 'Cake' },
  tophat: { bg: '#f4f2fb', fg: '#5a3d99', accent: '#d6a43e', label: 'Top Hat' },
  star: { bg: '#fffbeb', fg: '#d97706', accent: '#fcd34d', label: 'Star' },
  teacup: { bg: '#f0f9ff', fg: '#0284c7', accent: '#7dd3fc', label: 'Teacup' },
  butterfly: { bg: '#fdf4ff', fg: '#a21caf', accent: '#f0abfc', label: 'Butterfly' },
  apple: { bg: '#fef2f2', fg: '#dc2626', accent: '#84cc16', label: 'Apple' },
  moon: { bg: '#eef2ff', fg: '#4338ca', accent: '#fde047', label: 'Moon' },
  bell: { bg: '#fefce8', fg: '#ca8a04', accent: '#facc15', label: 'Bell' },
  heart: { bg: '#fff1f2', fg: '#e11d48', accent: '#fda4af', label: 'Heart' },
  crown: { bg: '#fffbeb', fg: '#b45309', accent: '#fbbf24', label: 'Crown' },
  flower: { bg: '#fdf2f8', fg: '#db2777', accent: '#fb923c', label: 'Flower' },
  clock: { bg: '#ecfeff', fg: '#0e7490', accent: '#22d3ee', label: 'Bonus Clock' },
  peek: { bg: '#f5f3ff', fg: '#6d28d9', accent: '#c4b5fd', label: 'Sneak Peek' },
};

export function createCardSymbolTexture(symbol: PairSymbol, anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const spec = SYMBOL_PALETTE[symbol];

  ctx.fillStyle = spec.bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = spec.fg;
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 228, 228);

  ctx.save();
  ctx.translate(128, 120);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (symbol) {
    case 'clover': {
      ctx.fillStyle = spec.fg;
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
        ctx.beginPath();
        ctx.arc(0, -28, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = spec.fg;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.quadraticCurveTo(8, 38, 18, 56);
      ctx.stroke();
      break;
    }
    case 'cake': {
      ctx.fillStyle = '#e7b98a';
      ctx.fillRect(-46, 0, 92, 42);
      ctx.fillStyle = spec.accent;
      ctx.fillRect(-50, -14, 100, 22);
      ctx.fillStyle = spec.fg;
      ctx.beginPath();
      ctx.arc(0, -28, 13, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'tophat': {
      ctx.fillStyle = spec.fg;
      ctx.fillRect(-38, -48, 76, 68);
      ctx.fillStyle = spec.accent;
      ctx.fillRect(-38, 4, 76, 14);
      ctx.fillStyle = spec.fg;
      ctx.beginPath();
      ctx.roundRect(-62, 18, 124, 18, 9);
      ctx.fill();
      break;
    }
    case 'star': {
      ctx.fillStyle = spec.accent;
      ctx.strokeStyle = spec.fg;
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 56 : 25;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'teacup': {
      ctx.fillStyle = spec.accent;
      ctx.strokeStyle = spec.fg;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, -6, 42, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(44, 10, 14, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.fillStyle = spec.fg;
      ctx.fillRect(-52, 40, 104, 10);
      break;
    }
    case 'butterfly': {
      ctx.fillStyle = spec.accent;
      ctx.strokeStyle = spec.fg;
      ctx.lineWidth = 5;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(sx * 28, -16, 26, 20, sx * -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(sx * 22, 20, 18, 14, sx * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = spec.fg;
      ctx.beginPath();
      ctx.roundRect(-6, -34, 12, 70, 6);
      ctx.fill();
      break;
    }
    case 'apple': {
      ctx.fillStyle = spec.fg;
      ctx.beginPath();
      ctx.arc(-16, 4, 30, 0, Math.PI * 2);
      ctx.arc(16, 4, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = spec.accent;
      ctx.beginPath();
      ctx.ellipse(16, -36, 18, 9, -0.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'moon': {
      ctx.fillStyle = spec.accent;
      ctx.strokeStyle = spec.fg;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0.35 * Math.PI, 1.65 * Math.PI, false);
      ctx.arc(18, -6, 36, 1.55 * Math.PI, 0.45 * Math.PI, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'bell': {
      ctx.fillStyle = spec.accent;
      ctx.strokeStyle = spec.fg;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-42, 26);
      ctx.quadraticCurveTo(-34, -36, 0, -42);
      ctx.quadraticCurveTo(34, -36, 42, 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = spec.fg;
      ctx.beginPath();
      ctx.arc(0, 34, 11, 0, Math.PI);
      ctx.fill();
      break;
    }
    case 'heart': {
      ctx.fillStyle = spec.fg;
      ctx.beginPath();
      ctx.moveTo(0, 44);
      ctx.bezierCurveTo(-58, 12, -54, -44, 0, -14);
      ctx.bezierCurveTo(54, -44, 58, 12, 0, 44);
      ctx.fill();
      break;
    }
    case 'crown': {
      ctx.fillStyle = spec.accent;
      ctx.strokeStyle = spec.fg;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-48, 28);
      ctx.lineTo(-52, -26);
      ctx.lineTo(-20, 2);
      ctx.lineTo(0, -38);
      ctx.lineTo(20, 2);
      ctx.lineTo(52, -26);
      ctx.lineTo(48, 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'flower': {
      ctx.fillStyle = spec.fg;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 30, Math.sin(a) * 30, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = spec.accent;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'clock': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = spec.fg;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -28);
      ctx.moveTo(0, 0);
      ctx.lineTo(22, 12);
      ctx.stroke();
      break;
    }
    case 'peek': {
      ctx.fillStyle = spec.accent;
      ctx.strokeStyle = spec.fg;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 50, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = spec.fg;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();

  // Subtle bottom caption
  ctx.fillStyle = spec.fg;
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(spec.label.toUpperCase(), 128, 224);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createBakeryFacadeSignTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#6b1236';
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 148, 22);
  ctx.fill();

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 9;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(16, 16, 480, 128, 16);
  ctx.stroke();

  // Corner brass rivets
  ctx.fillStyle = '#fde68a';
  for (const [rx, ry] of [
    [28, 28],
    [484, 28],
    [28, 132],
    [484, 132],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.font = 'bold 42px "Bricolage Grotesque", sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText('COMFY CAKES', 258, 75);
  ctx.fillStyle = '#fffbeb';
  ctx.fillText('COMFY CAKES', 256, 72);

  ctx.fillStyle = '#fbcfe8';
  ctx.font = 'bold 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('BAKERY  ·  PASTRIES  ·  LATTE BAR', 256, 118);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createVillageBuildingSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  borderHex: string,
  titleHex = '#fffbeb',
  subHex = '#fde68a',
  anisotropy = 4
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 148, 22);
  ctx.fill();

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 9;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(16, 16, 480, 128, 16);
  ctx.stroke();

  ctx.fillStyle = borderHex;
  for (const [rx, ry] of [
    [28, 28],
    [484, 28],
    [28, 132],
    [484, 132],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.font = 'bold 38px "Bricolage Grotesque", sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(title, 258, 75);
  ctx.fillStyle = titleHex;
  ctx.fillText(title, 256, 72);

  ctx.fillStyle = subHex;
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 118);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createBookCoverTexture(
  title: string,
  author: string,
  priceCoins: number,
  bgHex: string,
  accentHex: string,
  anisotropy = 4,
  bookId = ''
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 360);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 360);

  // Spine crease & shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, 0, 22, 360);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(22, 0, 4, 360);

  // Gold foil inner border
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(28, 12, 216, 336);

  // Illustrated Cover Picture Frame
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.roundRect(42, 24, 188, 124, 10);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Procedural Cover Artwork tailored per Book ID
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(44, 26, 184, 120, 8);
  ctx.clip();

  if (bookId === 'bake-off') {
    ctx.fillStyle = '#fce7f3';
    ctx.fillRect(44, 26, 184, 120);
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(92, 92, 88, 36);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(106, 64, 60, 28);
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(136, 56, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(82, 128, 108, 8);
  } else if (bookId === 'trains-clouds') {
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(44, 26, 184, 120);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(82, 52, 16, 0, Math.PI * 2);
    ctx.arc(100, 50, 14, 0, Math.PI * 2);
    ctx.arc(178, 48, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(74, 88, 92, 34);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(142, 72, 24, 20);
    ctx.fillRect(86, 68, 12, 20);
    ctx.fillStyle = '#0f172a';
    [88, 114, 144].forEach((wx) => {
      ctx.beginPath();
      ctx.arc(wx, 126, 10, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (bookId === 'cozy-cupcakes') {
    ctx.fillStyle = '#d1fae5';
    ctx.fillRect(44, 26, 184, 120);
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.moveTo(106, 130);
    ctx.lineTo(166, 130);
    ctx.lineTo(176, 96);
    ctx.lineTo(96, 96);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(136, 86, 36, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(136, 46, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (bookId === 'billie-stories') {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(44, 26, 184, 120);
    ctx.fillStyle = '#86efac';
    ctx.fillRect(44, 118, 184, 28);
    ctx.fillStyle = '#fecdd3';
    ctx.fillRect(96, 78, 80, 48);
    ctx.fillStyle = '#7c3aed';
    ctx.beginPath();
    ctx.moveTo(86, 80);
    ctx.lineTo(136, 42);
    ctx.lineTo(186, 80);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7c4a2d';
    ctx.fillRect(126, 98, 20, 28);
  } else if (bookId === 'farmer-almanac') {
    ctx.fillStyle = '#ede9fe';
    ctx.fillRect(44, 26, 184, 120);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(190, 50, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(44, 112, 184, 34);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(86, 82, 54, 32);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(98, 118, 14, 0, Math.PI * 2);
    ctx.arc(134, 122, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (bookId === 'starlight-square') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(44, 26, 184, 120);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(176, 56, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(182, 52, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    [
      [68, 48],
      [104, 40],
      [138, 62],
      [78, 86],
    ].forEach(([sx, sy]) => {
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(106, 112, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(154, 112, 11, 0, Math.PI * 2);
    ctx.fill();
  } else if (bookId === 'latte-art') {
    ctx.fillStyle = '#ffedd5';
    ctx.fillRect(44, 26, 184, 120);
    ctx.fillStyle = '#7c2d12';
    ctx.beginPath();
    ctx.arc(136, 94, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(136, 94, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(129, 90, 8, 0, Math.PI * 2);
    ctx.arc(143, 90, 8, 0, Math.PI * 2);
    ctx.lineTo(136, 108);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(44, 26, 184, 120);
    ctx.fillStyle = '#f59e0b';
    for (let s = 0; s < 3; s++) {
      ctx.fillRect(82 + s * 38, 88 - s * 12, 30, 44 + s * 12);
    }
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(136, 56, 18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Wrapped Title text on Cover
  ctx.fillStyle = '#fffbeb';
  ctx.font = 'bold 21px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  const words = title.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > 186 && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  lines.slice(0, 3).forEach((ln, idx) => {
    ctx.fillText(ln, 136, 178 + idx * 25);
  });

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`by ${author}`, 136, 266);

  // Price badge on cover
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.roundRect(74, 288, 124, 36, 10);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${priceCoins} COINS`, 136, 312);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createPriceTagTexture(
  title: string,
  priceCoins: number,
  accentHex: string,
  anisotropy = 4
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(280, 140);
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.roundRect(4, 4, 272, 132, 16);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 7;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title.slice(0, 22), 140, 44);

  ctx.fillStyle = '#b45309';
  ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${priceCoins} COINS`, 140, 88);

  ctx.fillStyle = '#047857';
  ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PRESS [P] TO PICK', 140, 118);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createBakeryWallPosterTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  anisotropy = 4
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(320, 240);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 320, 240);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 300, 220);

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(160, 68, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(160, 62, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 26px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 160, 136);

  ctx.fillStyle = '#475569';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 160, 174);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createHouseNameplateTexture(name: string, anisotropy = 4): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(320, 96);
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(4, 4, 312, 88, 16);
  ctx.fill();

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#fffbeb';
  ctx.font = 'bold 26px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 22), 160, 49);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createExchangeBoardTexture(anisotropy = 4): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 320);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 496, 304);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 30px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CITY EXCHANGE LIVE RATES', 256, 52);

  ctx.font = '600 19px "Plus Jakarta Sans", sans-serif';
  const rows: [string, string, string][] = [
    ['Sweet Corn', 'Farm 4c -> City 10c', '#facc15'],
    ['Golden Wheat', 'Farm 3c -> City 8c', '#fde047'],
    ['Fresh Carrots', 'Farm 3c -> City 9c', '#fb923c'],
    ['Garden Onions', 'Farm 4c -> City 10c', '#c084fc'],
    ['Island Coconuts', 'Farm 6c -> City 15c', '#34d399'],
    ['Farm Eggs / Tomatoes', 'Farm 3-4c -> City 9-10c', '#f87171'],
    ['Pumpkins & Rare Books', 'High Market Buyback!', '#38bdf8'],
  ];
  rows.forEach(([item, rate, col], idx) => {
    const y = 96 + idx * 31;
    ctx.textAlign = 'left';
    ctx.fillStyle = col;
    ctx.fillText(item, 36, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(rate, 476, y);
  });

  return finalizeColorTexture(canvas, anisotropy);
}

export function drawExchangeItemPlaque(
  ctx: CanvasRenderingContext2D,
  label: string,
  marketPrice: number,
  qtyInBasket: number,
  accentHex: string
) {
  ctx.clearRect(0, 0, 320, 144);
  ctx.fillStyle = qtyInBasket > 0 ? '#0f172a' : '#1e293b';
  ctx.beginPath();
  ctx.roundRect(4, 4, 312, 136, 16);
  ctx.fill();

  ctx.strokeStyle = qtyInBasket > 0 ? '#fbbf24' : accentHex;
  ctx.lineWidth = qtyInBasket > 0 ? 7 : 5;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 25px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 160, 44);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${marketPrice} COINS / EA`, 160, 84);

  if (qtyInBasket > 0) {
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.roundRect(44, 96, 232, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`YOU HAVE ${qtyInBasket} · +${qtyInBasket * marketPrice}c`, 160, 118);
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('IN BASKET: 0', 160, 118);
  }
}

export function createExchangeItemPlaqueTexture(
  label: string,
  marketPrice: number,
  qtyInBasket: number,
  accentHex: string,
  anisotropy = 4
): { tex: THREE.CanvasTexture; ctx: CanvasRenderingContext2D } {
  const [canvas, ctx] = makeCanvas(320, 144);
  drawExchangeItemPlaque(ctx, label, marketPrice, qtyInBasket, accentHex);
  const tex = finalizeColorTexture(canvas, anisotropy);
  return { tex, ctx };
}

export function drawSellAllPlaque(
  ctx: CanvasRenderingContext2D,
  totalItems: number,
  totalPayout: number
) {
  ctx.clearRect(0, 0, 380, 130);
  ctx.fillStyle = totalItems > 0 ? '#b45309' : '#334155';
  ctx.beginPath();
  ctx.roundRect(4, 4, 372, 122, 18);
  ctx.fill();

  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fffbeb';
  ctx.font = 'bold 28px "Bricolage Grotesque", sans-serif';
  ctx.fillText(totalItems > 0 ? 'PRESS [E] TO SELL ALL' : 'BRING FARM GOODS', 190, 52);

  ctx.fillStyle = totalItems > 0 ? '#fde047' : '#cbd5e1';
  ctx.font = 'bold 25px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    totalItems > 0 ? `${totalItems} ITEMS -> +${totalPayout} COINS` : 'FARM PRODUCE COUNTER',
    190,
    94
  );
}

export function createSellAllPlaqueTexture(
  totalItems: number,
  totalPayout: number,
  anisotropy = 4
): { tex: THREE.CanvasTexture; ctx: CanvasRenderingContext2D } {
  const [canvas, ctx] = makeCanvas(380, 130);
  drawSellAllPlaque(ctx, totalItems, totalPayout);
  const tex = finalizeColorTexture(canvas, anisotropy);
  return { tex, ctx };
}

export function createSoftGlowTexture(innerAlpha = 1.0): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `rgba(255, 255, 255, ${innerAlpha})`);
  grad.addColorStop(0.22, `rgba(255, 255, 255, ${innerAlpha * 0.68})`);
  grad.addColorStop(0.55, `rgba(255, 255, 255, ${innerAlpha * 0.2})`);
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createHeadlightBeamTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255, 249, 210, 0.72)');
  grad.addColorStop(0.35, 'rgba(255, 245, 195, 0.36)');
  grad.addColorStop(0.75, 'rgba(255, 242, 180, 0.11)');
  grad.addColorStop(1, 'rgba(255, 242, 180, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  // Soft horizontal vignette mask
  ctx.globalCompositeOperation = 'destination-in';
  const sideGrad = ctx.createRadialGradient(64, 64, 6, 64, 128, 126);
  sideGrad.addColorStop(0, 'rgba(255,255,255,1)');
  sideGrad.addColorStop(0.6, 'rgba(255,255,255,0.6)');
  sideGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, 128, 256);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

