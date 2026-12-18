import * as THREE from 'three';

export interface ProceduralTextureSet {
  toonGradient: THREE.DataTexture;
  steelAlbedo: THREE.CanvasTexture;
  steelRoughness: THREE.CanvasTexture;
  cuirassAlbedo: THREE.CanvasTexture;
  cuirassEmissive: THREE.CanvasTexture;
  woodShieldAlbedo: THREE.CanvasTexture;
  clothAlbedo: THREE.CanvasTexture;
  boneAlbedo: THREE.CanvasTexture;
  bladeAlbedo: THREE.CanvasTexture;
  stonePedestalAlbedo: THREE.CanvasTexture;
  grassAlbedo: THREE.CanvasTexture;
  stoneTileAlbedo: THREE.CanvasTexture;
  runeCircleAlpha: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeColorTexture(canvas: HTMLCanvasElement, maxAnisotropy: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(canvas: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createToonGradient(): THREE.DataTexture {
  // 5-band Genshin-style anime shading ramp: deep cool shadow -> soft mid shadow -> mid -> lit -> bright rim band
  const ramp = new Uint8Array([58, 108, 168, 224, 255]);
  const tex = new THREE.DataTexture(ramp, ramp.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function drawBrushedSteel(ctx: CanvasRenderingContext2D, size: number) {
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#72798a');
  grad.addColorStop(0.45, '#545a69');
  grad.addColorStop(1, '#393d4a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Hand-painted anime metallic brush strokes
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 18 + Math.random() * 64;
    const h = 1 + Math.random() * 2.5;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(215, 225, 255, 0.06)' : 'rgba(18, 20, 32, 0.08)';
    ctx.fillRect(x, y, w, h);
  }

  // Stylized specular edge bands and subtle battle scratches
  ctx.strokeStyle = 'rgba(220, 232, 255, 0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 28; i++) {
    const sx = Math.random() * size;
    const sy = Math.random() * size;
    const angle = (Math.random() - 0.5) * 1.4;
    const len = 16 + Math.random() * 44;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Subtle dark border seam vignette for panel definition
  ctx.strokeStyle = 'rgba(15, 14, 24, 0.35)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);
}

function createSteelTextures(maxAnisotropy: number) {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;
  drawBrushedSteel(ctx, size);

  // Matching roughness map (varied forged polish vs weathered pits)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#707070';
  rctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 360; i++) {
    const v = 70 + Math.floor(Math.random() * 90);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(Math.random() * size, Math.random() * size, 12 + Math.random() * 48, 2 + Math.random() * 5);
  }

  return {
    albedo: finalizeColorTexture(albedoCanvas, maxAnisotropy),
    roughness: finalizeDataTexture(roughCanvas, maxAnisotropy),
  };
}

function createCuirassTextures(maxAnisotropy: number) {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;
  drawBrushedSteel(ctx, size);

  // Center ridge highlight & chest plate seam lines
  const ridgeGrad = ctx.createLinearGradient(size * 0.44, 0, size * 0.56, 0);
  ridgeGrad.addColorStop(0, 'rgba(20, 22, 34, 0.25)');
  ridgeGrad.addColorStop(0.5, 'rgba(215, 224, 248, 0.28)');
  ridgeGrad.addColorStop(1, 'rgba(20, 22, 34, 0.25)');
  ctx.fillStyle = ridgeGrad;
  ctx.fillRect(size * 0.44, 0, size * 0.12, size);

  // Diagonal lower plate join lines
  ctx.strokeStyle = 'rgba(18, 18, 28, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(size * 0.15, size * 0.72);
  ctx.lineTo(size * 0.5, size * 0.52);
  ctx.lineTo(size * 0.85, size * 0.72);
  ctx.stroke();

  // Emissive map for the two glowing purple armor cracks matching the reference sprite!
  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const ectx = emissiveCanvas.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  const drawCrack = (cx: number, cy: number, scale: number) => {
    // Dark scorched rim on albedo
    ctx.strokeStyle = '#120a1c';
    ctx.lineWidth = 8 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - 24 * scale, cy + 16 * scale);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + 22 * scale, cy - 18 * scale);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 14 * scale, cy + 20 * scale);
    ctx.stroke();

    // Glowing violet rift on both albedo and emissive
    const glow = ectx.createRadialGradient(cx, cy, 2, cx, cy, 34 * scale);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.35, '#e879f9');
    glow.addColorStop(0.7, '#9333ea');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ectx.fillStyle = glow;
    ectx.beginPath();
    ectx.arc(cx, cy, 34 * scale, 0, Math.PI * 2);
    ectx.fill();

    ectx.strokeStyle = '#f5d0fe';
    ectx.lineWidth = 4.5 * scale;
    ectx.beginPath();
    ectx.moveTo(cx - 22 * scale, cy + 14 * scale);
    ectx.lineTo(cx, cy);
    ectx.lineTo(cx + 20 * scale, cy - 16 * scale);
    ectx.moveTo(cx, cy);
    ectx.lineTo(cx + 12 * scale, cy + 18 * scale);
    ectx.stroke();

    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - 22 * scale, cy + 14 * scale);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + 20 * scale, cy - 16 * scale);
    ctx.stroke();
  };

  // Placed on front-facing UV region of chestplate
  drawCrack(size * 0.42, size * 0.62, 1.15);
  drawCrack(size * 0.61, size * 0.42, 0.85);

  return {
    albedo: finalizeColorTexture(albedoCanvas, maxAnisotropy),
    emissive: finalizeColorTexture(emissiveCanvas, maxAnisotropy),
  };
}

function createWoodShieldTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich hand-painted dark oak wooden planks (matching the knight's heater shield)
  const plankCount = 5;
  const plankW = size / plankCount;
  const tones = ['#6a4c35', '#5a3f2b', '#664832', '#563c29', '#614530'];

  for (let p = 0; p < plankCount; p++) {
    const x0 = p * plankW;
    const grad = ctx.createLinearGradient(x0, 0, x0 + plankW, 0);
    grad.addColorStop(0, '#3a271a');
    grad.addColorStop(0.12, tones[p]);
    grad.addColorStop(0.88, tones[p]);
    grad.addColorStop(1, '#2d1e14');
    ctx.fillStyle = grad;
    ctx.fillRect(x0, 0, plankW, size);

    // Painted wood grain striations
    for (let g = 0; g < 36; g++) {
      const gx = x0 + 6 + Math.random() * (plankW - 12);
      ctx.strokeStyle = g % 3 === 0 ? 'rgba(130, 96, 68, 0.25)' : 'rgba(28, 18, 12, 0.26)';
      ctx.lineWidth = 1.5 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(
        gx + (Math.random() - 0.5) * 14,
        size * 0.33,
        gx + (Math.random() - 0.5) * 14,
        size * 0.66,
        gx + (Math.random() - 0.5) * 8,
        size,
      );
      ctx.stroke();
    }

    // Plank seam dark ink line
    ctx.fillStyle = '#1f140d';
    ctx.fillRect(x0, 0, 4, size);
  }

  // Stylized battle gashes across the wood
  ctx.strokeStyle = '#24170f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(size * 0.14, size * 0.72);
  ctx.lineTo(size * 0.36, size * 0.64);
  ctx.moveTo(size * 0.66, size * 0.24);
  ctx.lineTo(size * 0.84, size * 0.31);
  ctx.stroke();

  // Warm-dark inner vignette for Genshin-style depth
  const vig = ctx.createRadialGradient(size * 0.5, size * 0.45, size * 0.15, size * 0.5, size * 0.5, size * 0.62);
  vig.addColorStop(0, 'rgba(255, 228, 196, 0.08)');
  vig.addColorStop(1, 'rgba(16, 10, 8, 0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, size, size);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createClothTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep royal-plum cloak gradient matching reference cape & scarf
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#5a3166');
  grad.addColorStop(0.55, '#462252');
  grad.addColorStop(1, '#2b1336');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft anime vertical drape folds
  for (let i = 0; i < 8; i++) {
    const x = (i / 8) * size;
    const fGrad = ctx.createLinearGradient(x, 0, x + size / 8, 0);
    fGrad.addColorStop(0, 'rgba(18, 8, 28, 0.28)');
    fGrad.addColorStop(0.5, 'rgba(148, 92, 178, 0.16)');
    fGrad.addColorStop(1, 'rgba(18, 8, 28, 0.28)');
    ctx.fillStyle = fGrad;
    ctx.fillRect(x, 0, size / 8, size);
  }

  // Subtle woven linen thread texture
  ctx.fillStyle = 'rgba(255, 230, 255, 0.035)';
  for (let y = 0; y < size; y += 6) {
    ctx.fillRect(0, y, size, 1.5);
  }
  ctx.fillStyle = 'rgba(12, 5, 20, 0.05)';
  for (let x = 0; x < size; x += 6) {
    ctx.fillRect(x, 0, 1.5, size);
  }

  // Faint mystical lavender shimmer near hem
  const hemGlow = ctx.createLinearGradient(0, size * 0.78, 0, size);
  hemGlow.addColorStop(0, 'rgba(168, 85, 247, 0)');
  hemGlow.addColorStop(1, 'rgba(168, 85, 247, 0.14)');
  ctx.fillStyle = hemGlow;
  ctx.fillRect(0, size * 0.78, size, size * 0.22);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createBoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#eee5d1');
  grad.addColorStop(0.5, '#dfd2b8');
  grad.addColorStop(1, '#c2b396');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 250, 240, 0.14)' : 'rgba(110, 92, 68, 0.1)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 4 + Math.random() * 14, 16 + Math.random() * 34);
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createBladeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Beveled steel broadsword with bright edge & warm-cool reflection contrast
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, '#d8dde8');
  grad.addColorStop(0.18, '#8d929e');
  grad.addColorStop(0.46, '#585c66');
  grad.addColorStop(0.5, '#3b3e47');
  grad.addColorStop(0.54, '#6d717d');
  grad.addColorStop(0.82, '#9ca2af');
  grad.addColorStop(1, '#e5eaf5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Fine forged grain & battle nicks
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 24, 34, 0.09)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 28 + Math.random() * 60, 1.5);
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createStonePedestalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const radGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, size * 0.52);
  radGrad.addColorStop(0, '#36324d');
  radGrad.addColorStop(0.6, '#27233b');
  radGrad.addColorStop(1, '#1b182a');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle hand-painted stone speckles
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(180, 170, 220, 0.045)' : 'rgba(10, 8, 18, 0.08)';
    const s = 2 + Math.random() * 8;
    ctx.fillRect(Math.random() * size, Math.random() * size, s, s);
  }

  // Carved radial shrine flagstones
  ctx.strokeStyle = 'rgba(12, 10, 22, 0.55)';
  ctx.lineWidth = 3;
  [78, 146, 208, 242].forEach((r) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  for (let a = 0; a < 12; a++) {
    const theta = (a / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(theta) * 78, cy + Math.sin(theta) * 78);
    ctx.lineTo(cx + Math.cos(theta) * 242, cy + Math.sin(theta) * 242);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createRuneCircleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = '#d8b4fe';
  ctx.shadowBlur = 10;

  // Concentric arcane domain rings
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 226, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 212, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 162, 0, Math.PI * 2);
  ctx.stroke();

  // Octagram star geometry
  const drawPoly = (sides: number, radius: number, rotOffset: number) => {
    ctx.beginPath();
    for (let i = 0; i <= sides; i++) {
      const a = rotOffset + (i / sides) * Math.PI * 2;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  ctx.lineWidth = 2.5;
  drawPoly(4, 210, 0);
  drawPoly(4, 210, Math.PI / 4);

  // Stylized geometric rune glyphs around the ring
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rx = cx + Math.cos(a) * 187;
    const ry = cy + Math.sin(a) * 187;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(0, 8);
    ctx.lineTo(6, -8);
    if (i % 2 === 0) {
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
    } else {
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
    }
    ctx.stroke();
    ctx.restore();
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.25, 'rgba(232, 155, 255, 0.92)');
  g.addColorStop(0.6, 'rgba(147, 51, 234, 0.35)');
  g.addColorStop(1, 'rgba(88, 28, 135, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(6, 4, 14, 0.72)');
  g.addColorStop(0.55, 'rgba(10, 7, 22, 0.36)');
  g.addColorStop(1, 'rgba(10, 7, 22, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Genshin twilight highland meadow palette (deep verdant teal-moss base)
  ctx.fillStyle = '#253942';
  ctx.fillRect(0, 0, size, size);

  // Soft painterly patches
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 18 + Math.random() * 54;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const tone = i % 3 === 0 ? 'rgba(62, 108, 96, 0.24)' : i % 3 === 1 ? 'rgba(46, 58, 92, 0.22)' : 'rgba(84, 138, 114, 0.18)';
    g.addColorStop(0, tone);
    g.addColorStop(1, 'rgba(37, 57, 66, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized anime grass blade brush strokes
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 8 + Math.random() * 14;
    const lean = (Math.random() - 0.5) * 6;
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(128, 186, 152, 0.28)' : i % 2 === 0 ? 'rgba(66, 118, 102, 0.34)' : 'rgba(22, 34, 46, 0.32)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lean, y - len);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 18, 18);
}

function createStoneTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#332f48';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(180, 175, 220, 0.06)' : 'rgba(12, 10, 22, 0.1)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 6 + Math.random() * 18, 4 + Math.random() * 12);
  }

  // Carved masonry block seams
  ctx.strokeStyle = 'rgba(14, 11, 24, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.5);
  ctx.lineTo(size, size * 0.5);
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size * 0.5);
  ctx.moveTo(size * 0.25, size * 0.5);
  ctx.lineTo(size * 0.25, size);
  ctx.moveTo(size * 0.75, size * 0.5);
  ctx.lineTo(size * 0.75, size);
  ctx.stroke();

  return finalizeColorTexture(canvas, maxAnisotropy, 2, 2);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const toonGradient = createToonGradient();
  const steel = createSteelTextures(maxAnisotropy);
  const cuirass = createCuirassTextures(maxAnisotropy);
  const woodShieldAlbedo = createWoodShieldTexture(maxAnisotropy);
  const clothAlbedo = createClothTexture(maxAnisotropy);
  const boneAlbedo = createBoneTexture(maxAnisotropy);
  const bladeAlbedo = createBladeTexture(maxAnisotropy);
  const stonePedestalAlbedo = createStonePedestalTexture(maxAnisotropy);
  const grassAlbedo = createGrassTexture(maxAnisotropy);
  const stoneTileAlbedo = createStoneTileTexture(maxAnisotropy);
  const runeCircleAlpha = createRuneCircleTexture(maxAnisotropy);
  const glowSprite = createGlowSpriteTexture();
  const contactShadow = createContactShadowTexture();

  return {
    toonGradient,
    steelAlbedo: steel.albedo,
    steelRoughness: steel.roughness,
    cuirassAlbedo: cuirass.albedo,
    cuirassEmissive: cuirass.emissive,
    woodShieldAlbedo,
    clothAlbedo,
    boneAlbedo,
    bladeAlbedo,
    stonePedestalAlbedo,
    grassAlbedo,
    stoneTileAlbedo,
    runeCircleAlpha,
    glowSprite,
    contactShadow,
    dispose: () => {
      toonGradient.dispose();
      steel.albedo.dispose();
      steel.roughness.dispose();
      cuirass.albedo.dispose();
      cuirass.emissive.dispose();
      woodShieldAlbedo.dispose();
      clothAlbedo.dispose();
      boneAlbedo.dispose();
      bladeAlbedo.dispose();
      stonePedestalAlbedo.dispose();
      grassAlbedo.dispose();
      stoneTileAlbedo.dispose();
      runeCircleAlpha.dispose();
      glowSprite.dispose();
      contactShadow.dispose();
    },
  };
}
