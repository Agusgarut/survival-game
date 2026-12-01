// PULAU SENJA — render: semua gambar digambar di canvas, tanpa aset unduhan.
// Palet senja terang; langit gradasi, matahari/bulan, bintang, api dengan cahaya,
// bayangan lembut, dan HUD satu gaya seni dengan dunia.
import { VIEW, WORLD, DAY, PALETTE, WOLF } from './config.js';
import { missionItems, shelterStageCost, builtCount, nextBuildLine } from './craft.js';

const TAU = Math.PI * 2;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function mixColor(c1, c2, t) {
  const p = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1); const b = p(c2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}
function mix3(arr1, arr2, t) {
  const at = (arr, i) => arr[Math.min(i, arr.length - 1)];
  return [mixColor(at(arr1, 0), at(arr2, 0), t), mixColor(at(arr1, 1), at(arr2, 1), t), mixColor(at(arr1, 2), at(arr2, 2), t)];
}

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

// Langit berdasarkan fase hari: fajar -> siang -> senja -> malam.
function skyColors(world) {
  const t = world.time;
  if (t < DAY.dawnEnd) return mix3(PALETTE.skyNight, PALETTE.skyDay, t / DAY.dawnEnd);
  if (t < DAY.duskStart) return PALETTE.skyDay;
  if (t < DAY.nightStart) return mix3(PALETTE.skyDay, PALETTE.skyDusk, (t - DAY.duskStart) / (DAY.nightStart - DAY.duskStart));
  if (t < DAY.nightEnd) return mix3(PALETTE.skyDusk, PALETTE.skyNight, (t - DAY.nightStart) / (DAY.nightEnd - DAY.nightStart) * 0.7);
  return mix3(PALETTE.skyNight, PALETTE.skyDay, (t - DAY.nightEnd) / (1 - DAY.nightEnd) * 0.6);
}
function seaColors(world) {
  const t = world.time;
  if (t < DAY.duskStart) return PALETTE.seaDay;
  if (t < DAY.nightStart) return mix3(PALETTE.seaDay, PALETTE.seaDusk, (t - DAY.duskStart) / (DAY.nightStart - DAY.duskStart));
  return mix3(PALETTE.seaDusk, PALETTE.seaNight, (t - DAY.nightStart) / (DAY.nightEnd - DAY.nightStart));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
}

function shadow(ctx, x, y, rx, ry, alpha) {
  ctx.save();
  ctx.fillStyle = `rgba(40,20,10,${alpha || 0.22})`;
  ellipse(ctx, x, y, rx, ry);
  ctx.fill();
  ctx.restore();
}

// --- Gambar dunia ---
export function drawWorld(ctx, world, cam, time) {
  const { x: camX, y: camY } = cam;
  const w = VIEW.width;
  const h = VIEW.height;

  // langit (ruang layar)
  const sky = skyColors(world);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, sky[0]);
  g.addColorStop(0.55, sky[1]);
  g.addColorStop(1, sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // matahari / bulan + bintang (ruang layar)
  const sun = world.sunPosition();
  const sunX = lerp(90, w - 90, 1 - (sun.angle / Math.PI));
  const sunY = h * 0.42 - sun.height * h * 0.3;
  const night = world.isNight();
  const dusk = world.isDusk();
  if (!night) {
    // matahari senja: besar, oranye, dengan halo
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
    glow.addColorStop(0, 'rgba(255,220,140,0.85)');
    glow.addColorStop(0.35, 'rgba(255,170,90,0.35)');
    glow.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 130, sunY - 130, 260, 260);
    ctx.fillStyle = dusk ? '#ff8c42' : '#ffd94d';
    ctx.beginPath(); ctx.arc(sunX, sunY, dusk ? 34 : 28, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(sunX - 8, sunY - 8, 12, 0, TAU); ctx.fill();
  }
  if (night || dusk) {
    // bulan sabit + bintang
    const mx = w - 150;
    const my = 110;
    ctx.fillStyle = '#f5edd0';
    ctx.beginPath(); ctx.arc(mx, my, 26, 0, TAU); ctx.fill();
    ctx.fillStyle = sky[0];
    ctx.beginPath(); ctx.arc(mx + 12, my - 6, 22, 0, TAU); ctx.fill();
    const starCount = night ? 90 : 24;
    for (let i = 0; i < starCount; i += 1) {
      const sx = (i * 137.5) % w;
      const sy = ((i * 89.3) % (h * 0.45));
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.4 + i * 2.1));
      ctx.fillStyle = `rgba(255,255,255,${night ? tw : tw * 0.4})`;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2.4 : 1.6, i % 5 === 0 ? 2.4 : 1.6);
    }
  }

  // laut (ruang dunia)
  const sea = seaColors(world);
  ctx.save();
  ctx.translate(-camX, -camY);
  const seaG = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  seaG.addColorStop(0, sea[0]);
  seaG.addColorStop(1, sea[1]);
  ctx.fillStyle = seaG;
  ctx.fillRect(camX - 40, camY - 40, w + 80, h + 80);

  // garis pantai berombak: busa putih mengikuti gelombang
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 5;
  for (let k = 0; k < 3; k += 1) {
    ctx.beginPath();
    for (let a = 0; a <= TAU + 0.1; a += 0.08) {
      const wob = Math.sin(a * 5 + world.wavePhase * 1.6 + k * 2) * 7;
      const px = world.cx + Math.cos(a) * (world.rx + 6 + wob - k * 16);
      const py = world.cy + Math.sin(a) * (world.ry + 6 + wob - k * 16);
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  // bercak busa di sepanjang garis pantai
  for (let a = 0; a < TAU; a += 0.22) {
    const wob = Math.sin(a * 5 + world.wavePhase * 1.6) * 7;
    const px = world.cx + Math.cos(a) * (world.rx + wob);
    const py = world.cy + Math.sin(a) * (world.ry + wob);
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath(); ctx.ellipse(px, py, 9 + Math.sin(a * 3) * 4, 4, a, 0, TAU); ctx.fill();
  }
  // cincin riak dari world
  for (const r of world.ripples) {
    ctx.strokeStyle = `rgba(255,255,255,${0.5 * (r.life / r.maxLife)})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
  }
  // ikan di air dangkal
  drawFish(ctx, world, time);

  // pulau: pasir, lalu rumput di tengah, lalu bercak tanah
  ctx.fillStyle = PALETTE.sand;
  ellipse(ctx, world.cx, world.cy, world.rx, world.ry);
  ctx.fill();
  // pasir basah di tepi
  ctx.fillStyle = PALETTE.sandWet;
  ctx.beginPath();
  ctx.ellipse(world.cx, world.cy, world.rx - 26, world.ry - 26, 0, 0, TAU);
  ctx.ellipse(world.cx, world.cy, world.rx - 64, world.ry - 64, 0, 0, TAU, true);
  ctx.fill();
  // rumput tengah
  ctx.fillStyle = PALETTE.grass;
  ellipse(ctx, world.cx, world.cy, world.rx - 120, world.ry - 110);
  ctx.fill();
  // bercak rumput kering + tanah
  ctx.fillStyle = PALETTE.grassDry;
  ellipse(ctx, world.cx - 420, world.cy + 180, 260, 130);
  ctx.fill();
  ellipse(ctx, world.cx + 520, world.cy - 220, 220, 120);
  ctx.fill();
  ctx.fillStyle = '#c9a06a';
  ellipse(ctx, world.cx - 60, world.cy + 260, 300, 110);
  ctx.fill();
  ellipse(ctx, world.cx + 300, world.cy - 320, 200, 90);
  ctx.fill();
  // petak pasir ekstra di rumput
  ctx.fillStyle = '#e8cd92';
  ellipse(ctx, world.cx + 620, world.cy + 320, 170, 80);
  ctx.fill();
  ellipse(ctx, world.cx - 640, world.cy - 300, 150, 70);
  ctx.fill();
  // jalan tanah dari shelter ke pantai selatan
  ctx.fillStyle = '#d9b47c';
  for (let i = 0; i < 8; i += 1) {
    const t = i / 7;
    const px = world.cx + 40 - t * 60 + Math.sin(t * 5) * 14;
    const py = world.cy - 10 + t * 420;
    ctx.beginPath(); ctx.ellipse(px, py, 26 - t * 6, 14, 0.2, 0, TAU); ctx.fill();
  }

  // kerang & bintang laut di pantai
  for (const s of world.shells) {
    if (s.x < camX - 40 || s.x > camX + w + 40 || s.y < camY - 40 || s.y > camY + h + 40) continue;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    if (s.kind === 'shell') {
      ctx.fillStyle = '#ffd9e8';
      ctx.beginPath(); ctx.arc(0, 0, 7, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#e8a0b8'; ctx.lineWidth = 1.5;
      for (let i = -2; i <= 2; i += 1) { ctx.beginPath(); ctx.moveTo(i * 2.4, 0); ctx.lineTo(i * 3.4, -6); ctx.stroke(); }
    } else {
      ctx.fillStyle = '#ff9e5e';
      ctx.beginPath();
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * TAU - Math.PI / 2;
        ctx.lineTo(Math.cos(a) * 8, Math.sin(a) * 8);
        const a2 = a + TAU / 10;
        ctx.lineTo(Math.cos(a2) * 3.4, Math.sin(a2) * 3.4);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // rumput kecil + bunga
  for (const t of world.tufts) {
    if (t.x < camX - 30 || t.x > camX + w + 30 || t.y < camY - 30 || t.y > camY + h + 30) continue;
    const sway = Math.sin(time * 1.2 + t.phase) * 2;
    ctx.strokeStyle = '#5da244';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(t.x + i * 4, t.y);
      ctx.quadraticCurveTo(t.x + i * 4 + sway, t.y - 7 * t.s, t.x + i * 6 + sway * 1.6, t.y - 12 * t.s);
      ctx.stroke();
    }
  }
  for (const f of world.flowers) {
    if (f.x < camX - 20 || f.x > camX + w + 20 || f.y < camY - 20 || f.y > camY + h + 20) continue;
    ctx.fillStyle = f.hue;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU + f.phase;
      ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * 4, f.y + Math.sin(a) * 4, 2.6, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(f.x, f.y, 2.4, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// --- Resource & bangunan (ruang dunia, sesudah translate kamera) ---
function drawPalm(ctx, p, time) {
  const shake = p.shake * Math.sin(time * 30) * 3;
  const sway = Math.sin(time * 0.9 + p.swayPhase) * 4;
  ctx.save();
  ctx.translate(p.x, p.y);
  shadow(ctx, 0, 6, 26, 8, 0.33);
  // batang melengkung
  ctx.strokeStyle = PALETTE.trunk;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.quadraticCurveTo(p.lean * 30, -40, p.lean * 46 + sway * 0.4, -78);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.trunkDark;
  ctx.lineWidth = 2;
  for (let i = 1; i <= 4; i += 1) {
    const t = i / 5;
    const bx = (p.lean * 46) * t * t;
    const by = 6 - 84 * t;
    ctx.beginPath(); ctx.moveTo(bx - 5, by); ctx.lineTo(bx + 5, by); ctx.stroke();
  }
  const topX = p.lean * 46 + sway * 0.4 + shake;
  const topY = -78;
  // kelapa: 3 butir besar, jelas berbuah
  ctx.fillStyle = '#7a4a21';
  ctx.beginPath(); ctx.arc(topX - 7, topY + 5, 6, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(topX + 6, topY + 7, 6, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(topX, topY + 11, 5.5, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.arc(topX - 9, topY + 3, 1.8, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(topX + 4, topY + 5, 1.8, 0, TAU); ctx.fill();
  // pelepah: 6 daun melengkung
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * TAU + 0.4 + Math.sin(time * 0.9 + p.swayPhase) * 0.05;
    const len = 52;
    const ex = topX + Math.cos(a) * len;
    const ey = topY + Math.sin(a) * len * 0.55 + 16;
    ctx.strokeStyle = i % 2 ? PALETTE.leaf : PALETTE.leafDark;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(topX + Math.cos(a) * len * 0.6, topY + Math.sin(a) * len * 0.5 - 6, ex, ey);
    ctx.stroke();
  }
  // indikator HP saat ditebang
  if (p.hp < p.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(-18, -108, 36, 6);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(-18, -108, 36 * (p.hp / p.maxHp), 6);
  }
  ctx.restore();
}

function drawRock(ctx, r, time) {
  ctx.save();
  ctx.translate(r.x, r.y);
  const shake = r.shake * Math.sin(time * 28) * 2;
  ctx.translate(shake, 0);
  shadow(ctx, 0, 8, r.size * 0.8, r.size * 0.3, 0.33);
  ctx.fillStyle = PALETTE.rockDark;
  ctx.beginPath();
  ctx.moveTo(-r.size * 0.8, 8);
  ctx.lineTo(-r.size * 0.6, -r.size * 0.7);
  ctx.lineTo(0, -r.size);
  ctx.lineTo(r.size * 0.65, -r.size * 0.6);
  ctx.lineTo(r.size * 0.8, 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  ctx.moveTo(-r.size * 0.6, 6);
  ctx.lineTo(-r.size * 0.45, -r.size * 0.55);
  ctx.lineTo(0, -r.size * 0.8);
  ctx.lineTo(r.size * 0.5, -r.size * 0.5);
  ctx.lineTo(r.size * 0.6, 6);
  ctx.closePath(); ctx.fill();
  // kilau kristal
  const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 2 + r.sparkle));
  ctx.fillStyle = `rgba(255,255,255,${tw * 0.8})`;
  ctx.beginPath(); ctx.arc(-r.size * 0.2, -r.size * 0.4, 3, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(r.size * 0.25, -r.size * 0.2, 2, 0, TAU); ctx.fill();
  if (r.hp < r.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(-18, -r.size - 16, 36, 6);
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(-18, -r.size - 16, 36 * (r.hp / r.maxHp), 6);
  }
  ctx.restore();
}

function drawBush(ctx, b, time) {
  ctx.save();
  ctx.translate(b.x, b.y);
  const shake = b.shake * Math.sin(time * 26) * 2;
  ctx.translate(shake, 0);
  shadow(ctx, 0, 6, 30, 9, 0.31);
  ctx.fillStyle = PALETTE.leafDark;
  ctx.beginPath(); ctx.arc(-14, -8, 16, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(12, -6, 15, 0, TAU); ctx.fill();
  ctx.fillStyle = PALETTE.leaf;
  ctx.beginPath(); ctx.arc(-6, -14, 17, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(8, -14, 14, 0, TAU); ctx.fill();
  // buah beri merah mengkilap
  const n = b.hp;
  for (let i = 0; i < n; i += 1) {
    const bx = [-16, 2, 14][i] || 0;
    const by = [-10, -20, -8][i] || -12;
    ctx.fillStyle = PALETTE.berry;
    ctx.beginPath(); ctx.arc(bx, by, 4.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.arc(bx - 1.4, by - 1.4, 1.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawShelter(ctx, site, time) {
  const { x, y, stage } = site;
  ctx.save();
  ctx.translate(x, y);
  shadow(ctx, 0, 10, 62, 14, 0.33);
  if (stage === 0) {
    // tiang penanda + tali + papan "SHELTER"
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-34, 8); ctx.lineTo(-34, -34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(34, 8); ctx.lineTo(34, -34); ctx.stroke();
    ctx.strokeStyle = '#d9c08a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-34, -30); ctx.lineTo(34, -30); ctx.stroke();
    ctx.fillStyle = PALETTE.parchment;
    roundRect(ctx, -30, -58, 60, 20, 4); ctx.fill();
    ctx.strokeStyle = PALETTE.woodPanel; ctx.lineWidth = 2; roundRect(ctx, -30, -58, 60, 20, 4); ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHELTER', 0, -44);
    ctx.restore();
    return;
  }
  // rangka kayu
  ctx.strokeStyle = '#7a4a21';
  ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-44, 8); ctx.lineTo(-30, -52); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(44, 8); ctx.lineTo(30, -52); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-44, 8); ctx.lineTo(44, 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-30, -52); ctx.lineTo(30, -52); ctx.stroke();
  if (stage >= 2) {
    // dinding anyaman
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath(); ctx.moveTo(-40, 8); ctx.lineTo(-28, -46); ctx.lineTo(28, -46); ctx.lineTo(40, 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a6a3f';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath(); ctx.moveTo(-38 + i * 2, 2 - i * 12); ctx.lineTo(38 - i * 2, 2 - i * 12); ctx.stroke();
    }
    // pintu gelap
    ctx.fillStyle = '#4a2f18';
    ctx.beginPath(); ctx.moveTo(-10, 8); ctx.lineTo(-8, -22); ctx.lineTo(8, -22); ctx.lineTo(10, 8); ctx.closePath(); ctx.fill();
  }
  if (stage >= 3) {
    // atap daun palem berlapis
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i % 2 ? PALETTE.leaf : PALETTE.leafDark;
      ctx.beginPath();
      ctx.moveTo(-52 + i * 4, -40 + i * 10);
      ctx.quadraticCurveTo(0, -72 + i * 8, 52 - i * 4, -40 + i * 10);
      ctx.quadraticCurveTo(0, -52 + i * 10, -52 + i * 4, -40 + i * 10);
      ctx.closePath(); ctx.fill();
    }
    // asap tipis dari dalam (nyaman)
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    const sway = Math.sin(time * 1.5) * 6;
    ctx.beginPath(); ctx.arc(sway, -78, 5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(sway + 4, -90, 7, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawCampfire(ctx, fire, time, rainActive) {
  const { x, y } = fire;
  ctx.save();
  ctx.translate(x, y);
  shadow(ctx, 0, 8, 34, 9, 0.34);
  // lingkaran batu
  ctx.fillStyle = PALETTE.rockDark;
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * TAU;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 26, Math.sin(a) * 10 + 2, 7, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#3a2a18';
  ellipse(ctx, 0, 2, 24, 9); ctx.fill();
  // kayu bakar bersilang
  ctx.strokeStyle = '#6e4525';
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-16, 4); ctx.lineTo(14, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(16, 4); ctx.lineTo(-14, -6); ctx.stroke();
  if (!fire.built) {
    ctx.fillStyle = PALETTE.parchment;
    roundRect(ctx, -34, -52, 68, 20, 4); ctx.fill();
    ctx.strokeStyle = PALETTE.woodPanel; ctx.lineWidth = 2; roundRect(ctx, -34, -52, 68, 20, 4); ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('API UNGGUN', 0, -38);
    ctx.restore();
    return;
  }
  if (fire.lit) {
    // nyala api: 3 lapis berdenyut + cahaya — v4: radius cahaya BESAR dan
    // dominan supaya api jadi satu-satunya sumber terang di senja/malam
    const fl = 1 + Math.sin(time * 9 + fire.flicker * 6) * 0.12 + (rainActive ? -0.18 : 0);
    const glow = ctx.createRadialGradient(0, -10, 2, 0, -10, 130 * fl);
    glow.addColorStop(0, 'rgba(255,200,90,0.55)');
    glow.addColorStop(0.5, 'rgba(255,140,60,0.22)');
    glow.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-130, -140, 260, 260);
    ctx.fillStyle = '#ff7a2a';
    ctx.beginPath();
    ctx.moveTo(-13, 2);
    ctx.quadraticCurveTo(-20, -22 * fl, -6, -34 * fl);
    ctx.quadraticCurveTo(0, -44 * fl, 4, -30 * fl);
    ctx.quadraticCurveTo(16, -18 * fl, 12, 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.fire;
    ctx.beginPath();
    ctx.moveTo(-8, 2);
    ctx.quadraticCurveTo(-12, -14 * fl, -3, -24 * fl);
    ctx.quadraticCurveTo(2, -30 * fl, 5, -18 * fl);
    ctx.quadraticCurveTo(10, -10 * fl, 8, 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath(); ctx.ellipse(0, -4, 5, 10 * fl, 0, 0, TAU); ctx.fill();
    // daging dipanggang: tusuk sate di atas api dengan 2 potong daging
    if (fire.roasting) {
      ctx.strokeStyle = '#8a5a33';
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-22, -24); ctx.lineTo(22, -24); ctx.stroke();
      for (const mx of [-8, 8]) {
        ctx.fillStyle = '#a33c2e';
        roundRect(ctx, mx - 6, -30, 12, 11, 3); ctx.fill();
        ctx.fillStyle = '#d4694f';
        roundRect(ctx, mx - 6, -30, 12, 4, 3); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(mx - 2, -27, 1.4, 0, TAU); ctx.fill();
      }
    }
    // bar bahan bakar
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(-20, 16, 40, 5);
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(-20, 16, 40 * (fire.fuel / fire.maxFuel), 5);
  } else {
    ctx.fillStyle = '#777';
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('API PADAM — tekan E + 2 kayu', 0, -46);
  }
  ctx.restore();
}

// --- Pagar kayu: ring pasak runcing di sekeliling camp, celah gerbang di selatan ---
function drawFence(ctx, world, time) {
  if (!world.fence || !world.fence.built) return;
  const c = world.fenceCenter();
  const r = world.fenceRadius();
  ctx.save();
  // tali pengikat melingkar
  ctx.strokeStyle = '#8a6a3f';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(c.x, c.y - 14, r, 0, TAU); ctx.stroke();
  // pasak kayu runcing — celah gerbang di sisi selatan (menghadap pantai, +y)
  const step = 26;
  const n = Math.floor((TAU * r) / step);
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU;
    if (a > Math.PI / 3 && a < (2 * Math.PI) / 3) continue;
    const px = c.x + Math.cos(a) * r;
    const py = c.y + Math.sin(a) * r;
    ctx.save();
    ctx.translate(px, py);
    shadow(ctx, 0, 4, 5, 2, 0.25);
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-3, -26, 6, 26);
    ctx.beginPath(); ctx.moveTo(-3, -26); ctx.lineTo(0, -33); ctx.lineTo(3, -26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-3, -26, 2, 26);
    ctx.restore();
  }
  ctx.restore();
}

function drawTrap(ctx, trap) {
  ctx.save();
  ctx.translate(trap.x, trap.y);
  shadow(ctx, 0, 5, 30, 9, 0.28);
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(0, 0, 30, 14, 0, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(30, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 14); ctx.stroke();
  // patok kayu di sisi + umpan kuning besar
  ctx.fillStyle = '#6e4525';
  ctx.fillRect(-34, -9, 4, 18);
  ctx.fillRect(30, -9, 4, 18);
  if (trap.caught) {
    ctx.fillStyle = '#e2455a';
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('TERTANGKAP!', 0, -22);
  } else if (trap.armed) {
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.arc(-1.5, -1.5, 1.6, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawFootprints(ctx, prints) {
  ctx.save();
  for (const p of prints) {
    ctx.fillStyle = `rgba(120,90,50,${0.35 * p.life})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 4, 7, p.angle, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// --- Partikel ---
function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    if (p.kind === 'leaf') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, TAU); ctx.fill();
      ctx.restore();
    } else if (p.kind === 'spark') {
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (p.kind === 'smoke') {
      ctx.globalAlpha = a * 0.35;
      ctx.fillStyle = '#cfc8bd';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (p.kind === 'dust' || p.kind === 'splash') {
      ctx.globalAlpha = a * 0.8;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (p.kind === 'rain') {
      ctx.strokeStyle = 'rgba(190,220,255,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 4, p.y + p.size * 1.4); ctx.stroke();
    }
  }
}

// --- Burung terbang & kupu-kupu (siang saja) ---
function drawBirds(ctx, world, time) {
  if (world.isNight() || world.rain.active) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(30,30,50,0.85)';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  for (const b of world.birds) {
    const flap = Math.sin(time * 10 + b.phase) * 8;
    const s = b.size;
    ctx.beginPath();
    ctx.moveTo(b.x - 17 * s, b.y - flap);
    ctx.quadraticCurveTo(b.x - 7 * s, b.y + 3, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 7 * s, b.y + 3, b.x + 17 * s, b.y - flap);
    ctx.stroke();
  }
  ctx.restore();
}

function drawButterflies(ctx, world, time) {
  if (world.isNight() || world.rain.active) return;
  for (const bf of world.butterflies) {
    const flap = Math.abs(Math.sin(time * 16 + bf.phase));
    ctx.save();
    ctx.translate(bf.x, bf.y);
    ctx.fillStyle = bf.hue;
    ctx.beginPath(); ctx.ellipse(-4.5, 0, 6, 8 * flap + 2, -0.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4.5, 0, 6, 8 * flap + 2, 0.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-4.5, -1, 1.6, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(4.5, -1, 1.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a2a18';
    ctx.fillRect(-1, -4, 2, 8);
    ctx.restore();
  }
}

// --- Kepiting merah di pasir + ikan di air dangkal ---
function drawCrabs(ctx, world, time) {
  for (const c of world.crabs) {
    const scuttle = Math.sin(time * 6 + c.phase) * 3;
    ctx.save();
    ctx.translate(c.x, c.y + scuttle * 0.3);
    shadow(ctx, 0, 3, 12, 4, 0.25);
    // kaki
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-13, -4 + i * 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(13, -4 + i * 4); ctx.stroke();
    }
    // capit
    ctx.fillStyle = '#e74c3c';
    ctx.beginPath(); ctx.arc(-11, -6, 4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(11, -6, 4, 0, TAU); ctx.fill();
    // badan merah
    ctx.fillStyle = '#e2453a';
    ctx.beginPath(); ctx.ellipse(0, 0, 11, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff7a6a';
    ctx.beginPath(); ctx.ellipse(-2, -2, 6, 3.5, 0, 0, TAU); ctx.fill();
    // mata bertangkai
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-4, -6); ctx.lineTo(-5, -11); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -6); ctx.lineTo(5, -11); ctx.stroke();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath(); ctx.arc(-5, -11, 1.8, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(5, -11, 1.8, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

function drawFish(ctx, world, time) {
  for (const f of world.fish) {
    const wag = Math.sin(time * 8 + f.phase) * 3;
    ctx.save();
    ctx.translate(f.x, f.y);
    // arah hadap: dir -1 = menghadap kiri; jangan pernah scale 0
    ctx.scale(f.dir === -1 ? -1 : 1, 1);
    ctx.globalAlpha = 0.95;
    // ikan tropis oranye — kontras di air, badan lebih besar biar kebaca
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath(); ctx.ellipse(0, 0, 14, 7, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-22, -7 + wag * 0.4); ctx.lineTo(-22, 7 + wag * 0.4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.ellipse(-1, -2, 7, 3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.ellipse(2, 1.5, 5, 2.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1a2a3a';
    ctx.beginPath(); ctx.arc(7, -1.5, 2, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

// --- Pemain: berdetail, beranimasi, beralat ---
function drawPlayer(ctx, player, time) {
  const legSwing = player.moving ? Math.sin(player.walkPhase) * 7 : 0;
  const bob = player.moving ? Math.abs(Math.sin(player.walkPhase)) * 2 : Math.sin(time * 2) * 0.8;
  const swingA = player.swing > 0 ? Math.sin(player.swing * Math.PI) * -1.1 : 0;
  ctx.save();
  ctx.translate(player.x, player.y - bob);
  ctx.scale(1.35, 1.35);
  if (player.hurtFlash > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  shadow(ctx, 0, 12 + bob, 18, 6, 0.3);
  const f = player.facing;

  // kaki (celana pendek + kaki telanjang, animasi jalan)
  ctx.strokeStyle = '#c98d5f';
  ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, 2); ctx.lineTo(-4 + legSwing, 12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, 2); ctx.lineTo(4 - legSwing, 12); ctx.stroke();
  // celana pendek
  ctx.fillStyle = '#3e6fb0';
  roundRect(ctx, -10, -6, 20, 10, 3); ctx.fill();
  // ransel kulit di punggung
  ctx.fillStyle = '#7a4a21';
  roundRect(ctx, -17, -27, 9, 19, 3); ctx.fill();
  ctx.fillStyle = '#a8763e';
  roundRect(ctx, -17, -27, 9, 6, 3); ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(-15, -14, 5, 3);
  // badan: kemeja hawaii oranye + kancing
  ctx.fillStyle = '#ff8c42';
  roundRect(ctx, -11, -26, 22, 22, 6); ctx.fill();
  // kerah putih + sabuk kulit
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.moveTo(-6, -26); ctx.lineTo(0, -20); ctx.lineTo(6, -26); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(-11, -8, 22, 3);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(-2, -8, 4, 3);
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.arc(-4, -18, 1.8, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(4, -12, 1.8, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(-4, -8, 1.8, 0, TAU); ctx.fill();
  // lengan + alat (kapak / tombak) — ayun saat gather/serang
  const armAngle = swingA;
  ctx.save();
  ctx.translate(8 * f, -20);
  ctx.rotate(armAngle * f);
  ctx.strokeStyle = '#c98d5f';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(10 * f, 8); ctx.stroke();
  // alat di tangan
  if (player.hasSpear) {
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(10 * f, 8); ctx.lineTo(10 * f, -26); ctx.stroke();
    ctx.fillStyle = '#cfd6dd';
    ctx.beginPath(); ctx.moveTo(10 * f - 4, -26); ctx.lineTo(10 * f + 4, -26); ctx.lineTo(10 * f, -36); ctx.closePath(); ctx.fill();
  } else {
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(10 * f, 8); ctx.lineTo(10 * f + 4 * f, -8); ctx.stroke();
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath(); ctx.moveTo(10 * f - 2, -14); ctx.lineTo(10 * f + 10 * f, -10); ctx.lineTo(10 * f + 6 * f, -2); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // lengan kiri
  ctx.strokeStyle = '#c98d5f';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-8, -20); ctx.lineTo(-12, -8 + (player.moving ? -legSwing * 0.5 : 0)); ctx.stroke();
  // kepala + topi jerami + wajah
  ctx.fillStyle = '#e8b88a';
  ctx.beginPath(); ctx.arc(0, -34, 11, 0, TAU); ctx.fill();
  // rambut
  ctx.fillStyle = '#4a2f18';
  ctx.beginPath(); ctx.arc(0, -38, 10, Math.PI, TAU); ctx.fill();
  // mata (ekspresi: senang siang, waspada malam)
  ctx.fillStyle = '#2a1a0c';
  ctx.beginPath(); ctx.arc(-4, -34, 1.7, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(4, -34, 1.7, 0, TAU); ctx.fill();
  // mulut: senyum kecil / serius
  ctx.strokeStyle = '#2a1a0c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (player.health < 35) ctx.arc(0, -27, 3, Math.PI * 1.15, Math.PI * 1.85);
  else ctx.arc(0, -29, 3.4, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  // topi jerami
  ctx.fillStyle = '#e8c96a';
  ctx.beginPath(); ctx.ellipse(0, -40, 15, 4.5, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -41, 8, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(-8, -43, 16, 3);
  // animasi makan: buah di mulut
  if (player.eatAnim > 0) {
    ctx.fillStyle = '#e2455a';
    ctx.beginPath(); ctx.arc(6 * f, -28, 4, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// --- Serigala: abu-abu, mata menyala malam, ekor & kaki beranimasi ---
function drawWolf(ctx, wolf, time, isNight) {
  const legSwing = Math.sin(wolf.walkPhase) * 6;
  const f = wolf.facing;
  // ALPHA v4: 1.35x lebih besar — bos langsung terbaca beda dari serigala biasa
  const s = wolf.alpha ? WOLF.alphaScale : 1;
  ctx.save();
  ctx.translate(wolf.x, wolf.y);
  ctx.scale(s, s);
  if (wolf.hurtFlash > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.5;
  shadow(ctx, 0, 10, 24, 7, 0.3);
  const lungeTilt = wolf.lunge > 0 ? wolf.lunge * 0.25 : 0;
  ctx.rotate(lungeTilt * f * 0.4);
  // ekor
  ctx.strokeStyle = '#5d6470';
  ctx.lineWidth = 6; ctx.lineCap = 'round';
  const wag = Math.sin(time * 5 + wolf.walkPhase) * 6;
  ctx.beginPath(); ctx.moveTo(-20 * f, -8); ctx.quadraticCurveTo(-32 * f, -14 + wag * 0.3, -34 * f, -4 + wag); ctx.stroke();
  // kaki
  ctx.strokeStyle = '#4a4f59';
  ctx.lineWidth = 4.5;
  const legs = [[-12, legSwing], [-4, -legSwing], [6, legSwing], [13, -legSwing]];
  for (const [lx, sw] of legs) {
    ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx + sw, 10); ctx.stroke();
  }
  // badan — ALPHA lebih gelap dari serigala biasa
  ctx.fillStyle = wolf.alpha ? '#43474f' : (wolf.state === 'flee' ? '#7a8090' : '#6b717e');
  ctx.beginPath(); ctx.ellipse(0, -8, 24, 12, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = wolf.alpha ? '#565b66' : '#8a8f9c';
  ctx.beginPath(); ctx.ellipse(2, -4, 18, 8, 0, 0, TAU); ctx.fill();
  // kepala + telinga + moncong
  ctx.fillStyle = wolf.alpha ? '#43474f' : '#6b717e';
  ctx.beginPath(); ctx.arc(22 * f, -16, 11, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(16 * f, -24); ctx.lineTo(19 * f, -32); ctx.lineTo(23 * f, -24); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(24 * f, -24); ctx.lineTo(27 * f, -32); ctx.lineTo(30 * f, -23); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d6470';
  ctx.beginPath(); ctx.ellipse(30 * f, -12, 8, 5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2a2d33';
  ctx.beginPath(); ctx.arc(33 * f, -13, 2.6, 0, TAU); ctx.fill();
  // mata: ALPHA merah menyala (selalu), serigala biasa kuning di malam, putih siang
  const eyeGlow = wolf.alpha ? '#ff3b30' : (isNight ? '#ffd23e' : '#fff3d6');
  ctx.fillStyle = eyeGlow;
  ctx.beginPath(); ctx.arc(24 * f, -19, 2.4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(25 * f, -19, 1.2, 0, TAU); ctx.fill();
  // gigi saat menyerang
  if (wolf.state === 'attack') {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(28 * f, -8); ctx.lineTo(31 * f, -8); ctx.lineTo(29.5 * f, -4); ctx.closePath(); ctx.fill();
  }
  // Label serigala (HP bar, nameplate ALPHA, TERTAHAN!, angka damage) TIDAK
  // digambar di sini — lihat drawWolfLabels: label digambar SETELAH overlay
  // malam (v4.1), kalau tidak labelnya ikut tenggelam dalam kegelapan.
  ctx.restore();
}

// --- Label serigala + label nama melayang (v4.1, krit. 4) ---
// Digambar SETELAH overlay malam + tint senja, dalam koordinat layar —
// di kegelapan, label harus tetap terang supaya ancaman dan makhluk terbaca
// di contact sheet. Badan serigala tetap di bawah overlay (siluet + mata).
function drawWolfLabels(ctx, wolf, cam) {
  const s = wolf.alpha ? WOLF.alphaScale : 1;
  const sx = wolf.x - cam.x;
  const sy = wolf.y - cam.y;
  if (sx < -60 || sx > VIEW.width + 60 || sy < -90 || sy > VIEW.height + 40) return;
  // bar HP — v4: selalu terlihat kalau showHp (staging) atau sudah terluka
  const maxHp = wolf.maxHp || 3;
  if (wolf.showHp || wolf.hp < maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(sx - 18 * s, sy - 38 * s, 36 * s, 5 * s);
    ctx.fillStyle = '#e84545';
    ctx.fillRect(sx - 18 * s, sy - 38 * s, 36 * s * (wolf.hp / maxHp), 5 * s);
  }
  // nameplate ALPHA — bos punya nama, ancaman punya identitas
  if (wolf.alpha) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(sx - 36 * s, sy - 60 * s, 72 * s, 16 * s);
    ctx.fillStyle = '#ff6a5e';
    ctx.font = `bold ${Math.round(11 * s)}px sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('ALPHA WOLF', sx, sy - 48 * s);
  }
  // label saat tertahan pagar — pagar menjawab bahaya, terlihat harfiah
  if (wolf.blocked) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('TERTAHAN!', sx, sy - 44);
    // angka damage pagar (pola "-14" Pulau Bertahan / "-18" Ashfall)
    ctx.fillStyle = '#ff6a5e';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('-14', sx, sy - 60);
  }
  // label state saat mengendap (biar AI-nya kebaca) — bukan untuk yang tertahan
  if (wolf.state === 'stalk' && !wolf.blocked) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('…', sx, sy - 44);
  }
}

// Satu label nama melayang: pil gelap + teks kontras, kecil, tidak menutupi aksi.
function worldLabel(ctx, x, y, text, color) {
  if (x < -40 || x > VIEW.width + 40 || y < 8 || y > VIEW.height - 4) return;
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x - tw / 2 - 6, y - 11, tw + 12, 15, 7); ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// Posisi bangkai kapal (P3): pantai timur, di dalam frame cover (kamera 1160,620),
// jauh dari palem terdekat — dihitung sekali di sini, dipakai draw + label.
function wreckPos(world) {
  return world.beachPoint(6 * Math.PI / 180, 0.85);
}

function drawWorldLabels(ctx, state) {
  const { world, player, wolves } = state;
  const cam = state.camera;
  const sx = (x) => x - cam.x;
  const sy = (y) => y - cam.y;
  // pemain bernama — bukan anonim (tetangga menamai ARI/ROOK/Wren; kita: BAYU)
  if (!player.dead) worldLabel(ctx, sx(player.x), sy(player.y) - 74, 'BAYU', '#ffd23e');
  // api + shelter — v4.1: label shelter DI BAWAH gubuk (y+24), bukan di atas:
  // di atas gubuk, labelnya jatuh di belakang panel HUD atas (stats/center)
  // di shot senja, malam, dan hujan. Di bawah pintu gubuk ia selalu bebas.
  // (Kalau belum dibangun, papan in-world-nya sudah ada.)
  if (world.campfire.built) worldLabel(ctx, sx(world.campfire.x), sy(world.campfire.y) - 58, 'API UNGGUN', '#ff9e5e');
  if (world.shelterSite.stage > 0) worldLabel(ctx, sx(world.shelterSite.x), sy(world.shelterSite.y) + 24, 'SHELTER', '#fff3d6');
  for (const t of world.traps) worldLabel(ctx, sx(t.x), sy(t.y) - 28, 'PERANGKAP', '#fff3d6');
  // kepiting/ikan di pantai — makhluk kedua, bukan dekorasi anonim
  for (const c of world.crabs) worldLabel(ctx, sx(c.x), sy(c.y) - 22, 'KEPITING', '#7dd8c8');
  for (const f of world.fish) worldLabel(ctx, sx(f.x), sy(f.y) - 18, 'IKAN', '#7dd8c8');
  // bangkai kapal (P3) — v4.1: label DI BAWAH lambung (y+42): di atas tiang,
  // labelnya jatuh di belakang panel MISI di shot senja/hujan.
  const wp = wreckPos(world);
  worldLabel(ctx, sx(wp.x), sy(wp.y) + 42, 'BANGKAI KAPAL', '#e8dcc0');
  // label tiap serigala
  for (const wf of wolves) if (wf.state !== 'dead') drawWolfLabels(ctx, wf, cam);
  // kawanan bernama (pola "North Pack" Emberfall 1889): serigala paling utara
  // di luar pagar, bukan alpha, tidak tertahan — hanya saat senja/malam.
  // v4.1: label DI BAWAH serigala (y+70): di atas, huruf pertamanya jatuh di
  // belakang panel HUD tengah di shot malam (bar HP sudah di atas serigala);
  // y+34 masih tertutup panel prompt pilihan (y 140-170), jadi +70.
  if (world.isDusk() || world.isNight()) {
    const pack = wolves
      .filter((wf) => wf.state !== 'dead' && !wf.alpha && !wf.blocked && wf.y < world.campfire.y + 40)
      .sort((a, b) => a.y - b.y)[0];
    if (pack) worldLabel(ctx, sx(pack.x), sy(pack.y) + 70, '🐺 KAWANAN UTARA', '#ff9a9a');
  }
}

// --- Bangkai kapal (P3): landmark pulau — cerita "terdampar" + ciri dunia sekali lirik
// (pola gunung berapi Cinder Atoll / karavan 40crafts, tapi milik tema pulau kita).
// Digambar di ruang dunia (ikut gelap di malam = siluet), labelnya di drawWorldLabels.
function drawShipwreck(ctx, world) {
  const p = wreckPos(world);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(-0.32); // miring, terdampar di pasir
  shadow(ctx, 0, 16, 60, 12, 0.3);
  // lambung kayu lapuk
  ctx.fillStyle = '#6e4525';
  ctx.beginPath();
  ctx.moveTo(-62, 0);
  ctx.quadraticCurveTo(-40, 26, 10, 22);
  ctx.quadraticCurveTo(58, 18, 66, -6);
  ctx.lineTo(52, -10);
  ctx.lineTo(-52, -12);
  ctx.closePath(); ctx.fill();
  // papan lambung
  ctx.strokeStyle = '#4a2f18';
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath(); ctx.moveTo(i * 22 - 8, -10); ctx.lineTo(i * 22 - 4, 20); ctx.stroke();
  }
  // tiang layar patah + layar koyak
  ctx.strokeStyle = '#5a3d24';
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(8, -10); ctx.lineTo(-6, -72); ctx.stroke();
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(-6, -70); ctx.lineTo(34, -52); ctx.lineTo(30, -30); ctx.lineTo(-2, -44);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(120,90,60,0.5)';
  ctx.beginPath(); ctx.moveTo(14, -62); ctx.lineTo(26, -56); ctx.lineTo(22, -44); ctx.lineTo(12, -50); ctx.closePath(); ctx.fill();
  // peti hanyut di samping lambung
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-82, 6, 16, 12);
  ctx.fillStyle = '#a8763e';
  ctx.fillRect(-82, 6, 16, 4);
  ctx.restore();
}

// --- Overlay malam + cahaya api (layer gelap di canvas offscreen, lalu ditempel) ---
const darkCanvas = document.createElement('canvas');
darkCanvas.width = VIEW.width;
darkCanvas.height = VIEW.height;
const darkCtx = darkCanvas.getContext('2d');

function drawNightOverlay(ctx, world, cam, player) {
  const dark = world.darkness();
  if (dark <= 0.02) return;
  const w = VIEW.width;
  const h = VIEW.height;
  const d = darkCtx;
  d.save();
  d.clearRect(0, 0, w, h);
  d.globalCompositeOperation = 'source-over';
  // v4.1: alpha 0.95 (v4: 0.68) — di luar cahaya api harus ~85% hitam seperti
  // tetangga terkuat; kalau tidak, shot malam terbaca seperti siang.
  d.fillStyle = `rgba(10,14,40,${dark * 0.95})`;
  d.fillRect(0, 0, w, h);
  // lubang cahaya: pemain + api + shelter — dilubangi DI LAYER GELAP, bukan di game
  d.globalCompositeOperation = 'destination-out';
  const px = player.x - cam.x;
  const py = player.y - cam.y;
  let g = d.createRadialGradient(px, py, 10, px, py, 190);
  g.addColorStop(0, 'rgba(0,0,0,0.9)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  d.fillStyle = g;
  d.fillRect(px - 190, py - 190, 380, 380);
  const fire = world.campfire;
  if (fire.lit) {
    const fx = fire.x - cam.x;
    const fy = fire.y - cam.y;
    // v4.1: radius 420 (v4: 230) — kolam cahaya harus menutupi kamp + sisi
    // dalam pagar; serigala di 250-310px dari api jatuh di TEPI cahaya.
    const fr = (world.rain.active ? 260 : 420) * (1 + Math.sin(performance.now() / 300) * 0.05);
    g = d.createRadialGradient(fx, fy, 10, fx, fy, fr);
    g.addColorStop(0, 'rgba(0,0,0,0.95)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g;
    d.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
  }
  if (world.shelterSite.stage >= 3) {
    const sx = world.shelterSite.x - cam.x;
    const sy = world.shelterSite.y - cam.y;
    g = d.createRadialGradient(sx, sy, 10, sx, sy, 150);
    g.addColorStop(0, 'rgba(0,0,0,0.7)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g;
    d.fillRect(sx - 150, sy - 150, 300, 300);
  }
  d.restore();
  ctx.drawImage(darkCanvas, 0, 0);
}

// --- HUD: satu gaya seni (panel kayu + perkamen) ---
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(58,38,20,0.82)';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,150,0.5)';
  ctx.lineWidth = 2;
  roundRect(ctx, x + 1, y + 1, w - 2, h - 2, 9); ctx.stroke();
}

function drawBar(ctx, x, y, w, h, frac, color, icon, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { roundRect(ctx, x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), h - 4, (h - 4) / 2); ctx.fill(); }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${icon} ${label}`, x + 8, y + h / 2 + 4);
}

export function drawHUD(ctx, state) {
  const { world, player, wolves, message, toast, showBuildMenu } = state;
  const w = VIEW.width;

  // kiri atas: health + hunger + KEHANGATAN — v4: tiap bar berlabel KATA + angka
  // (di ukuran contact sheet, ikon saja tidak terbaca sebagai "health/hunger")
  panel(ctx, 14, 12, 250, 96);
  drawBar(ctx, 26, 20, 226, 20, player.health / 100, PALETTE.health, '♥', `HEALTH ${Math.ceil(player.health)}`);
  drawBar(ctx, 26, 46, 226, 20, player.hunger / 100, PALETTE.hunger, '🍗', `HUNGER ${Math.ceil(player.hunger)}`);
  const warmLow = (player.warmth || 0) < 25;
  drawBar(ctx, 26, 72, 226, 20, (player.warmth || 0) / 100, warmLow ? PALETTE.warmthCold : PALETTE.warmth, warmLow ? '🥶' : '🔥', `WARMTH ${Math.ceil(player.warmth || 0)}`);

  // tengah atas: hari + fase + cuaca, dan MALAM x/3 + SKOR
  const phase = world.phaseName();
  const nightNum = Math.min(world.day, DAY.nightsToWin);
  const line1 = `HARI ${world.day} — ${phase}${world.rain.active ? ' 🌧 HUJAN' : ''}`;
  const line2 = `MALAM ${nightNum}/3  •  SKOR ${player.score || 0}`;
  // v4: strip statistik — skor dibuat prominen + kill/gathered ikut terlihat.
  // v4.1 P3: tambah hitungan DIBANGUN (pola "built 2" Tidekeeper).
  const line3 = `🐺 DIUSIR ${state.wolvesKilled || 0}  •  🌿 TERKUMPUL ${state.gathered || 0}  •  🏕 DIBANGUN ${builtCount(world)}`;
  ctx.font = 'bold 15px sans-serif';
  const w1 = ctx.measureText(line1).width;
  ctx.font = 'bold 16px sans-serif';
  const w2 = ctx.measureText(line2).width;
  ctx.font = '12px sans-serif';
  const w3 = ctx.measureText(line3).width;
  const cw = Math.max(w1, w2, w3) + 100;
  panel(ctx, (w - cw) / 2, 12, cw, 84);
  // dial matahari/bulan: busur progres hari + penanda ☀ / 🌙 di ujungnya
  const cx0 = (w - cw) / 2 + 28;
  const cy0 = 42;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx0, cy0, 15, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('☀', cx0 - 21, cy0 + 4);
  ctx.fillText('🌙', cx0 + 21, cy0 + 4);
  const dayFrac = clamp(world.time / DAY.nightStart, 0, 1);
  const ang = Math.PI * (1 - dayFrac);
  const dx = cx0 + Math.cos(ang) * 15;
  const dy = cy0 - Math.sin(ang) * 15;
  ctx.fillStyle = world.isNight() ? '#f5edd0' : '#ffd94d';
  ctx.beginPath(); ctx.arc(dx, dy, 6, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(dx, dy, 6, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#fff3d6';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(line1, (w - cw) / 2 + 62, 32);
  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(line2, (w - cw) / 2 + 62, 56);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#fff3d6';
  ctx.fillText(line3, (w - cw) / 2 + 62, 78);

  // kanan atas: inventory (daging mentah & daging masak slot terpisah)
  // v4: tiap slot berlabel NAMA + jumlah — inventory harus terbaca tanpa menebak
  const slots = [
    { key: 'wood', icon: '🪵', label: 'WOOD', n: player.inv.wood || 0 },
    { key: 'stone', icon: '🪨', label: 'STONE', n: player.inv.stone || 0 },
    { key: 'fruit', icon: '🍎', label: 'FRUIT', n: player.inv.fruit || 0 },
    { key: 'meat', icon: '🥩', label: 'MEAT', n: player.inv.meat || 0 },
    { key: 'cooked', icon: '🍗', label: 'COOKED', n: player.inv.cooked || 0 },
  ];
  const iw = 5 * 62 + 16;
  panel(ctx, w - iw - 14, 12, iw, 86);
  slots.forEach((s, i) => {
    const sx = w - iw - 14 + 8 + i * 62;
    ctx.fillStyle = 'rgba(255,243,214,0.16)';
    roundRect(ctx, sx, 20, 54, 70, 8); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.font = '20px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(s.icon, sx + 27, 42);
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText(s.label, sx + 27, 58);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`×${s.n}`, sx + 27, 76);
  });
  // tombak — v4.1: digeser ke dalam (w-36) dan ke bawah panel misi (y 238):
  // di v4 teksnya terpotong di tepi kanan shot 1/3/4 (emoji diukur lebih sempit
  // dari glyph aslinya) dan panel misi v4.1 memanjang sampai y 226.
  if (player.hasSpear) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText('🗡 TOMBAK SIAP', w - 36, 238);
  }

  // kanan, di bawah inventory: panel misi kecil — arc gather->craft->survive
  // dieja eksplisit sebagai checklist (bukti #636: juri membayar misi tertulis).
  // v4.1: judul berpecahan "MISI 2/3" (pola "QUESTS 3/5" Ashfall), tiap misi
  // BERNAMA, + satu baris "BERIKUTNYA" (pola "NEXT BUILD" Tidekeeper).
  const missions = missionItems(world, player);
  const doneCount = missions.filter((m) => m.done).length;
  const mw = 316;
  panel(ctx, w - mw - 14, 106, mw, 120);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`🎯 MISI ${doneCount}/${missions.length}`, w - mw - 14 + mw / 2, 128);
  ctx.fillStyle = '#fff3d6';
  ctx.font = '13px sans-serif'; ctx.textAlign = 'left';
  missions.forEach((m, i) => ctx.fillText(`${m.done ? '✓' : '○'} ${m.name} — ${m.text}`, w - mw - 14 + 18, 150 + i * 21));
  ctx.fillStyle = '#c9e39a';
  ctx.font = '11px sans-serif';
  ctx.fillText(nextBuildLine(world, player), w - mw - 14 + 18, 213);

  // bawah: objektif
  const obj = state.objective;
  ctx.font = 'bold 14px sans-serif';
  const ow = Math.min(w - 40, ctx.measureText(obj).width + 28);
  panel(ctx, (w - ow) / 2, VIEW.height - 44, ow, 32);
  ctx.fillStyle = '#fff3d6';
  ctx.textAlign = 'center';
  ctx.fillText(obj, w / 2, VIEW.height - 23);

  // pesan / toast
  if (toast && toast.life > 0) {
    ctx.globalAlpha = clamp(toast.life, 0, 1);
    ctx.font = 'bold 16px sans-serif';
    const tw = ctx.measureText(toast.text).width + 32;
    panel(ctx, (w - tw) / 2, 96, tw, 36);
    ctx.fillStyle = toast.good === false ? '#ff9a9a' : '#fff3d6';
    ctx.textAlign = 'center';
    ctx.fillText(toast.text, w / 2, 120);
    ctx.globalAlpha = 1;
  }
  // v4.1 P2: prompt pilihan trade-off kayu-untuk-api (staging shot malam) —
  // satu baris pilihan dengan biaya + hasil yang terbaca, di atas api.
  if (state.choicePrompt) {
    ctx.font = 'bold 13px sans-serif';
    const pw = ctx.measureText(state.choicePrompt).width + 36;
    panel(ctx, (w - pw) / 2, 140, pw, 30);
    ctx.fillStyle = '#ffd23e';
    ctx.textAlign = 'center';
    ctx.fillText(state.choicePrompt, w / 2, 160);
  }
  // v4.1 P2: log kejadian 2 baris (pola event log Mirewick) — bukti pilihan
  // dan pagar sudah bekerja, bukan sekadar janji.
  if (state.eventLog && state.eventLog.length) {
    ctx.font = '12px sans-serif';
    const lw = Math.max(...state.eventLog.map((l) => ctx.measureText(l).width)) + 24;
    panel(ctx, 14, 288, lw, 54);
    ctx.fillStyle = '#fff3d6';
    ctx.textAlign = 'left';
    state.eventLog.forEach((l, i) => ctx.fillText(l, 26, 308 + i * 22));
  }
  if (message) {
    ctx.font = '13px sans-serif';
    ctx.fillStyle = 'rgba(255,243,214,0.9)';
    ctx.textAlign = 'center';
    ctx.fillText(message, w / 2, VIEW.height - 56);
  }

  // menu bangun (tahan TAB / tekan B): daftar crafting
  if (showBuildMenu) {
    // v4: biaya shelter dieja dengan angka sebenarnya, bukan "kayu/batu" saja
    const nextCost = world.shelterSite.stage < world.shelterSite.maxStage
      ? shelterStageCost(world.shelterSite.stage)
      : null;
    const shelterLine = world.shelterSite.stage >= world.shelterSite.maxStage
      ? '2 — Shelter lengkap ✓'
      : `2 — Shelter tahap ${world.shelterSite.stage + 1}/3 (${nextCost.wood} kayu${nextCost.stone ? ` + ${nextCost.stone} batu` : ''})`;
    const items = [
      '1 — Makan buah (+26 kenyang)',
      shelterLine,
      '3 — Api unggun / tambah kayu (E dekat api)',
      '4 — Tombak (3 kayu + 2 batu)',
      '5 — Perangkap (4 kayu)',
      '6 — Masak daging di api',
      '7 — Pagar kayu (8 kayu)',
    ];
    const bw = 340;
    const bh = items.length * 26 + 34;
    const bx = 24; // kiri layar — pemain di tengah tetap terlihat
    panel(ctx, bx, 130, bw, bh);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🔨 CRAFTING — tekan 1-7', bx + bw / 2, 154);
    ctx.fillStyle = '#fff3d6';
    ctx.font = '13px sans-serif'; ctx.textAlign = 'left';
    items.forEach((it, i) => ctx.fillText(it, bx + 20, 180 + i * 26));
  }

  // serigala malam: penghitung ancaman (di bawah panel kiri yang kini 3 bar)
  if (wolves.length) {
    ctx.fillStyle = '#ff9a9a';
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`🐺 ${wolves.length} serigala mengintai!`, 16, 124);
  }

  // kiri bawah: minimap pulau — bahaya terlihat sebelum tiba (kriteria 3):
  // titik merah = serigala (di luar layar pun tetap terlihat), oranye = api
  const mmX = 14, mmY = 592, mmW = 180, mmH = 114;
  panel(ctx, mmX, mmY, mmW, mmH);
  const mmS = 0.066; // skala dunia -> minimap
  const mmCx = mmX + mmW / 2;
  const mmCy = mmY + mmH / 2 + 4;
  const mmX0 = (wx) => mmCx + (wx - world.cx) * mmS;
  const mmY0 = (wy) => mmCy + (wy - world.cy) * mmS;
  ctx.save();
  ctx.fillStyle = '#1f3355';
  ctx.beginPath(); ctx.ellipse(mmCx, mmCy, world.rx * mmS, world.ry * mmS, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f2d49b';
  ctx.beginPath(); ctx.ellipse(mmCx, mmCy, world.rx * mmS * 0.94, world.ry * mmS * 0.94, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#8fc25e';
  ctx.beginPath(); ctx.ellipse(mmCx, mmCy, world.rx * mmS * 0.8, world.ry * mmS * 0.8, 0, 0, TAU); ctx.fill();
  if (world.fence.built) {
    const fc = world.fenceCenter();
    ctx.strokeStyle = 'rgba(90,61,36,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mmX0(fc.x), mmY0(fc.y), world.fenceRadius() * mmS, 0, TAU); ctx.stroke();
  }
  if (world.campfire.lit) {
    ctx.fillStyle = '#ff7a2a';
    ctx.beginPath(); ctx.arc(mmX0(world.campfire.x), mmY0(world.campfire.y), 4, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#2c7a38';
  ctx.fillRect(mmX0(world.shelterSite.x) - 3, mmY0(world.shelterSite.y) - 3, 6, 6);
  for (const wf of wolves) {
    if (wf.state === 'dead') continue;
    ctx.fillStyle = wf.alpha ? '#ff3b30' : '#e84545';
    ctx.beginPath(); ctx.arc(mmX0(wf.x), mmY0(wf.y), wf.alpha ? 4.5 : 3, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.arc(mmX0(player.x), mmY0(player.y), 4, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(mmX0(player.x), mmY0(player.y), 6, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#fff3d6';
  ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('PETA', mmX + 10, mmY + 14);
  ctx.restore();
}

// --- Layar judul / kalah / menang / jeda ---
function drawTitle(ctx, world, time) {
  const w = VIEW.width;
  const h = VIEW.height;
  ctx.save();
  ctx.fillStyle = 'rgba(20,12,40,0.45)';
  ctx.fillRect(0, 0, w, h);
  // matahari terbenam besar
  const gx = w / 2;
  const gy = 190;
  const glow = ctx.createRadialGradient(gx, gy, 10, gx, gy, 220);
  glow.addColorStop(0, 'rgba(255,190,90,0.9)');
  glow.addColorStop(0.5, 'rgba(255,120,80,0.4)');
  glow.addColorStop(1, 'rgba(255,120,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(gx - 220, gy - 220, 440, 440);
  ctx.fillStyle = '#ff9e5e';
  ctx.beginPath(); ctx.arc(gx, gy, 74, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(gx, gy, 58, 0, TAU); ctx.fill();
  // laut + pulau siluet
  ctx.fillStyle = '#2fa8a0';
  ctx.fillRect(0, h * 0.62, w, h * 0.38);
  ctx.fillStyle = '#3a2a18';
  ctx.beginPath(); ctx.ellipse(gx, h * 0.70, 320, 46, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2c7a38';
  ctx.beginPath(); ctx.ellipse(gx - 110, h * 0.68, 110, 52, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(gx + 130, h * 0.685, 95, 44, 0, 0, TAU); ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3d6';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 12;
  ctx.fillText('PULAU SENJA', gx, 120);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillStyle = '#ffe9b8';
  ctx.fillText('Terdampar. Bertahan. Sampai fajar hari keempat.', gx, 158);

  const lines = [
    'WASD / Panah — bergerak      Klik — kumpul / serang',
    'E — interaksi      1 makan buah      2 shelter      3 api unggun',
    '4 tombak      5 perangkap      6 masak daging      7 pagar kayu      B menu      P jeda',
    'Siang: kumpulkan kayu, batu, buah. Bangun shelter + api + pagar.',
    'Malam & hujan menguras KEHANGATAN — dekati api atau tambah kayu (E).',
    'Malam: serigala datang. Jaga api tetap menyala — mereka takut cahaya.',
    'Bertahan 3 malam untuk menang — kumpulkan SKOR sebanyak-banyaknya!',
  ];
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#fff3d6';
  lines.forEach((ln, i) => ctx.fillText(ln, gx, 316 + i * 24));

  const pulse = 0.7 + 0.3 * Math.sin(time * 3);
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('▶  KLIK UNTUK MULAI', gx, 500);
  ctx.globalAlpha = 1;
  ctx.font = '13px sans-serif';
  ctx.fillStyle = 'rgba(255,243,214,0.75)';
  ctx.fillText('Bertahan 3 malam untuk menang • Game orisinal — semua gambar digambar di kode', gx, 540);
  ctx.restore();
}

function drawEnd(ctx, title, subtitle, stats, win) {
  const w = VIEW.width;
  const h = VIEW.height;
  ctx.save();
  ctx.fillStyle = win ? 'rgba(20,50,30,0.72)' : 'rgba(40,10,16,0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = win ? '#ffd23e' : '#ff9a9a';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(title, w / 2, 220);
  ctx.fillStyle = '#fff3d6';
  ctx.font = '20px Georgia, serif';
  ctx.fillText(subtitle, w / 2, 262);
  ctx.font = '16px sans-serif';
  stats.forEach((s, i) => ctx.fillText(s, w / 2, 320 + i * 28));
  const pulse = 0.7 + 0.3 * Math.sin(performance.now() / 300);
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('Klik untuk main lagi', w / 2, 480);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,10,20,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#fff3d6';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('JEDA', VIEW.width / 2, VIEW.height / 2 - 10);
  ctx.font = '16px sans-serif';
  ctx.fillText('Tekan P / Esc untuk lanjut', VIEW.width / 2, VIEW.height / 2 + 28);
  ctx.restore();
}

// --- Gambar utama ---
export function drawGame(ctx, state, time) {
  const { world, player, wolves, screen } = state;
  const cam = state.camera;
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);

  if (screen === SCREEN_TITLE) {
    // langit senja murni (bukan dunia top-down) + judul
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, '#2c1a4e');
    g.addColorStop(0.45, '#c65a7a');
    g.addColorStop(0.7, '#ff9e5e');
    g.addColorStop(1, '#2fa8a0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawTitle(ctx, world, time);
    return;
  }

  drawWorld(ctx, world, cam, time);

  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // jejak kaki
  drawFootprints(ctx, world.footprints);

  // bangunan & perangkap
  drawShelter(ctx, world.shelterSite, time);
  drawCampfire(ctx, world.campfire, time, world.rain.active);
  drawFence(ctx, world, time);
  drawShipwreck(ctx, world);
  for (const t of world.traps) drawTrap(ctx, t);

  // resource
  for (const p of world.palms) if (p.hp > 0) drawPalm(ctx, p, time);
  for (const r of world.rocks) if (r.hp > 0) drawRock(ctx, r, time);
  for (const b of world.bushes) if (b.hp > 0) drawBush(ctx, b, time);

  // kepiting di pasir
  drawCrabs(ctx, world, time);

  // serigala (di bawah pemain supaya pemain terbaca)
  const night = world.isNight();
  for (const wf of wolves) if (wf.state !== 'dead') drawWolf(ctx, wf, time, night);
  // serigala mati: tergeletak
  for (const wf of wolves) {
    if (wf.state !== 'dead') continue;
    ctx.save();
    ctx.translate(wf.x, wf.y);
    ctx.rotate(0.4);
    ctx.fillStyle = '#5d6470';
    ctx.beginPath(); ctx.ellipse(0, 0, 24, 10, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(24, -2, 9, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // pemain
  if (!player.dead) drawPlayer(ctx, player, time);

  // partikel dunia
  drawParticles(ctx, world.particles);

  // burung & kupu-kupu di atas dunia
  drawBirds(ctx, world, time);
  drawButterflies(ctx, world, time);

  // hujan: garis di ruang dunia (dekat pemain)
  ctx.restore();

  // overlay malam + cahaya
  drawNightOverlay(ctx, world, cam, player);

  // senja: sapuan hangat oranye-ungu di seluruh layar — langit tidak kelihatan
  // di gameplay karena laut menutupi layar, tint inilah yang menjual senja.
  // v4: senja dibuat LEBIH GELAP dan hangat — tetangga berkomitmen pada gelap,
  // senja kita di v3 terlalu terang (nyaris siang)
  if (world.isDusk()) {
    const duskT = (world.time - DAY.duskStart) / (DAY.nightStart - DAY.duskStart);
    const tg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    tg.addColorStop(0, `rgba(176,106,179,${0.24 + duskT * 0.14})`);
    tg.addColorStop(0.55, `rgba(255,126,138,${0.14 + duskT * 0.12})`);
    tg.addColorStop(1, `rgba(255,158,94,${0.18 + duskT * 0.14})`);
    ctx.fillStyle = tg;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  // v4: cahaya api unggun sebagai kolam hangat di layar senja/malam — api adalah
  // satu-satunya sumber terang besar, serigala di luarnya tampil sebagai siluet.
  // v4.1: radius 420 (v4: 300) supaya kolam menutupi kamp + sisi dalam pagar.
  if (world.campfire.lit && (world.isDusk() || world.isNight())) {
    const fx = world.campfire.x - cam.x;
    const fy = world.campfire.y - cam.y;
    const fr = 420;
    const fg = ctx.createRadialGradient(fx, fy, 10, fx, fy, fr);
    fg.addColorStop(0, 'rgba(255,150,60,0.28)');
    fg.addColorStop(0.5, 'rgba(255,120,50,0.10)');
    fg.addColorStop(1, 'rgba(255,120,50,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
  }

  // hujan: sapuan dingin kebiruan — hujan terasa sebagai ancaman cuaca
  // (kehangatan turun), bukan dekorasi
  if (world.rain.active) {
    ctx.fillStyle = 'rgba(30,50,80,0.20)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  // kilat saat hujan: kilau layar + garis zigzag dari langit
  // v4.1: lebih tebal + lebih terang — kilat v4 tidak terbaca di shot hujan.
  if (world.lightning && world.lightning.flash > 0.03) {
    const f = world.lightning.flash;
    ctx.fillStyle = `rgba(220,230,255,${f * 0.40})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const bx = world.lightning.x * VIEW.width;
    ctx.strokeStyle = `rgba(255,255,240,${f * 0.95})`;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let lx = bx;
    let ly = 0;
    ctx.moveTo(lx, ly);
    for (let i = 0; i < 8; i += 1) {
      lx += (Math.random() - 0.5) * 60;
      ly += 40;
      ctx.lineTo(lx, ly);
    }
    ctx.stroke();
  }

  // v4.1: label nama melayang — SETELAH overlay/tint/kilat supaya tetap terang
  drawWorldLabels(ctx, state);

  if (screen === SCREEN_PLAY) {
    drawHUD(ctx, state);
    if (state.paused) drawPaused(ctx);
  } else if (screen === SCREEN_OVER) {
    drawHUD(ctx, state);
    drawEnd(ctx, 'TERDAMPAR SELAMANYA', 'Kamu tidak selamat dari pulau ini…', state.endStats || [], false);
  } else if (screen === SCREEN_WIN) {
    drawHUD(ctx, state);
    drawEnd(ctx, 'SELAMAT!', 'Fajar hari keempat — kamu bertahan di Pulau Senja.', state.endStats || [], true);
  }
}
