// PULAU SENJA — world: pulau tropis, siklus siang-malam, cuaca hujan, partikel,
// jejak kaki, ombak, dan semua resource yang bisa dikumpulkan.
import { WORLD, DAY, YIELD } from './config.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;

function makeRng(seed) { return mulberry32(seed || 20261201); }

export function createWorld(seed) {
  const rng = makeRng(seed);
  const cx = WORLD.width / 2;
  const cy = WORLD.height / 2;
  const rx = WORLD.width / 2 - 60;
  const ry = WORLD.height / 2 - 60;

  const onIsland = (x, y) => {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return dx * dx + dy * dy < 0.92;
  };
  const beachFactor = (x, y) => {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return Math.sqrt(dx * dx + dy * dy); // 0 tengah, ~1 tepi pantai
  };
  const scatter = (count, minEdge, maxEdge) => {
    const pts = [];
    let guard = 0;
    while (pts.length < count && guard < count * 40) {
      guard += 1;
      const x = 120 + rng() * (WORLD.width - 240);
      const y = 120 + rng() * (WORLD.height - 240);
      const f = beachFactor(x, y);
      if (f < minEdge || f > maxEdge) continue;
      if (pts.some((p) => Math.hypot(p.x - x, p.y - y) < 110)) continue;
      pts.push({ x, y });
    }
    return pts;
  };

  // --- Resource ---
  const palms = scatter(26, 0.15, 0.88).map((p, i) => ({
    id: `palm${i}`, kind: 'palm', x: p.x, y: p.y, hp: 3, maxHp: 3,
    lean: (rng() - 0.5) * 0.35, sway: rng() * TAU, coconuts: 2 + Math.floor(rng() * 2),
    shake: 0, swayPhase: rng() * TAU,
  }));
  const rocks = scatter(16, 0.1, 0.85).map((p, i) => ({
    id: `rock${i}`, kind: 'rock', x: p.x, y: p.y, hp: 3, maxHp: 3,
    size: 26 + rng() * 18, shake: 0, sparkle: rng() * TAU,
  }));
  const bushes = scatter(15, 0.1, 0.85).map((p, i) => ({
    id: `bush${i}`, kind: 'bush', x: p.x, y: p.y, hp: 3, maxHp: 3,
    berries: 3, shake: 0, bloom: rng() * TAU,
  }));

  // --- Dekorasi: bunga, rumput, kerang, bintang laut, rumput laut di tepi ---
  const flowers = scatter(70, 0.05, 0.9).map((p) => ({
    x: p.x, y: p.y, hue: ['#ff7eb6', '#ffd23e', '#ff9e5e', '#c77dff'][Math.floor(rng() * 4)],
    phase: rng() * TAU,
  }));
  const tufts = scatter(110, 0.05, 0.92).map((p) => ({ x: p.x, y: p.y, phase: rng() * TAU, s: 0.7 + rng() * 0.6 }));
  const shells = scatter(18, 0.86, 0.99).map((p) => ({
    x: p.x, y: p.y, kind: rng() < 0.5 ? 'shell' : 'star', rot: rng() * TAU,
  }));

  // --- Titik bangun shelter: dataran dekat tengah, ditandai tiang + tali ---
  const shelterSite = { x: cx + 40, y: cy - 30, stage: 0, maxStage: 3 };
  const campfire = { x: cx + 150, y: cy + 90, built: false, lit: false, fuel: 0, maxFuel: 100, flicker: 0, roasting: false };
  const traps = []; // {x, y, armed, caught}
  // pagar kayu: ring pasak di sekeliling camp (tengah shelter <-> api)
  const fence = { built: false };
  const fenceCenter = () => ({ x: (shelterSite.x + campfire.x) / 2, y: (shelterSite.y + campfire.y) / 2 });
  const fenceRadius = () => Math.hypot(shelterSite.x - campfire.x, shelterSite.y - campfire.y) / 2 + 90;
  // kehidupan pantai: kepiting merah di pasir + ikan di air dangkal
  // (a = sudut mengelilingi pulau, f = jarak relatif: 0.95 pasir, ~1.03 laut dangkal)
  const beachPoint = (a, f) => ({ x: cx + Math.cos(a) * rx * f, y: cy + Math.sin(a) * ry * f });
  const crabs = Array.from({ length: 6 }, (_, i) => {
    const a = rng() * TAU;
    const p = beachPoint(a, 0.95);
    return { a, f: 0.95, x: p.x, y: p.y, dir: rng() < 0.5 ? 1 : -1, speed: 0.02 + rng() * 0.02, phase: rng() * TAU };
  });
  const fish = Array.from({ length: 5 }, (_, i) => {
    const a = rng() * TAU;
    const f = 1.01 + rng() * 0.05;
    const p = beachPoint(a, f);
    return { a, f, x: p.x, y: p.y, dir: rng() < 0.5 ? 1 : -1, speed: 0.03 + rng() * 0.03, phase: rng() * TAU, hue: ['#7fb8d8', '#a8c8d8', '#6aa8c8'][i % 3] };
  });

  return {
    seed, rng, cx, cy, rx, ry,
    palms, rocks, bushes, flowers, tufts, shells,
    shelterSite, campfire, traps, fence, fenceCenter, fenceRadius, beachPoint,
    crabs, fish,
    // kehidupan siang: burung terbang + kupu-kupu di sekitar bunga
    birds: Array.from({ length: 5 }, (_, i) => ({
      x: cx - 500 + rng() * 1000, y: cy - 350 + rng() * 700,
      phase: rng() * TAU, speed: 42 + rng() * 28, dir: rng() < 0.5 ? 1 : -1,
      size: 0.8 + rng() * 0.5,
    })),
    butterflies: Array.from({ length: 7 }, (_, i) => {
      const f = flowers[Math.floor(rng() * flowers.length)] || { x: cx, y: cy };
      return {
        hx: f.x, hy: f.y, x: f.x, y: f.y, phase: rng() * TAU,
        hue: ['#ff9e5e', '#ffd23e', '#c77dff', '#ff7eb6'][Math.floor(rng() * 4)],
      };
    }),
    // kilat saat hujan: flash (0..1) + timer + posisi x layar (0..1)
    lightning: { flash: 0, timer: 4 + rng() * 4, x: 0.5 },
    onIsland, beachFactor,
    time: 0.06, // mulai pagi hari 1
    day: 1,
    freezeTime: false, // true = jam dibekukan (shot staging — applyShot)
    rain: { active: false, intensity: 0, timer: 90 + rng() * 60, duration: 0 },
    particles: [],
    footprints: [],
    ripples: [],
    wavePhase: 0,
    message: null,

    // --- Waktu ---
    phaseName() {
      const t = this.time;
      if (t < DAY.dawnEnd) return 'FAJAR';
      if (t < DAY.duskStart) return 'SIANG';
      if (t < DAY.nightStart) return 'SENJA';
      if (t < DAY.nightEnd) return 'MALAM';
      return 'FAJAR';
    },
    isNight() { const t = this.time; return t >= DAY.nightStart && t < DAY.nightEnd; },
    isDusk() { const t = this.time; return t >= DAY.duskStart && t < DAY.nightStart; },
    // 0 = siang terang, 1 = malam paling gelap
    // v4.1: kurva digelapkan — tetangga terkuat ~85% hitam di luar cahaya api,
    // sementara v4 hanya ~0.47 alpha di malam (shot malam terbaca seperti siang).
    darkness() {
      const t = this.time;
      if (t < DAY.duskStart) return 0;
      if (t < DAY.nightStart) return (t - DAY.duskStart) / (DAY.nightStart - DAY.duskStart) * 0.78;
      if (t < DAY.nightEnd) return 0.78 + (t - DAY.nightStart) / (DAY.nightEnd - DAY.nightStart) * 0.20;
      return 0.98 - (t - DAY.nightEnd) / (1 - DAY.nightEnd) * 0.98;
    },
    sunPosition() {
      // matahari melengkung dari timur ke barat sepanjang siang
      const f = Math.min(1, this.time / DAY.nightStart);
      return { angle: Math.PI * (1 - f), height: Math.sin(Math.PI * f) };
    },

    // --- Partikel ---
    spawnParticle(p) { if (this.particles.length < 420) this.particles.push(p); },
    addFootprint(x, y, angle) {
      this.footprints.push({ x, y, angle, life: 1 });
      if (this.footprints.length > 90) this.footprints.shift();
    },
    burstLeaves(x, y, n) {
      for (let i = 0; i < n; i += 1) {
        this.spawnParticle({
          kind: 'leaf', x: x + (Math.random() - 0.5) * 40, y: y - 20 - Math.random() * 30,
          vx: (Math.random() - 0.5) * 24, vy: 18 + Math.random() * 22,
          rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 3, life: 2.2 + Math.random(), maxLife: 2.2,
          color: Math.random() < 0.5 ? '#3f9e4d' : '#7cc24a', size: 5 + Math.random() * 4,
        });
      }
    },
    burstSparks(x, y, n) {
      for (let i = 0; i < n; i += 1) {
        this.spawnParticle({
          kind: 'spark', x: x + (Math.random() - 0.5) * 22, y: y - 4,
          vx: (Math.random() - 0.5) * 18, vy: -(28 + Math.random() * 46),
          life: 0.5 + Math.random() * 0.5, maxLife: 1,
          color: Math.random() < 0.6 ? '#ffb347' : '#ffe08a', size: 2 + Math.random() * 2.5,
        });
      }
    },
    burstSmoke(x, y) {
      this.spawnParticle({
        kind: 'smoke', x: x + (Math.random() - 0.5) * 10, y: y - 26,
        vx: (Math.random() - 0.5) * 8, vy: -(22 + Math.random() * 10),
        life: 1.6, maxLife: 1.6, size: 6 + Math.random() * 6,
      });
    },
    burstDust(x, y, n) {
      for (let i = 0; i < n; i += 1) {
        this.spawnParticle({
          kind: 'dust', x: x + (Math.random() - 0.5) * 16, y: y + 10,
          vx: (Math.random() - 0.5) * 20, vy: -(6 + Math.random() * 12),
          life: 0.5, maxLife: 0.5, color: '#e8d5a8', size: 2 + Math.random() * 2,
        });
      }
    },
    burstSplash(x, y, n) {
      for (let i = 0; i < n; i += 1) {
        this.spawnParticle({
          kind: 'splash', x: x + (Math.random() - 0.5) * 10, y,
          vx: (Math.random() - 0.5) * 30, vy: -(20 + Math.random() * 40),
          life: 0.4, maxLife: 0.4, color: '#bfe6f7', size: 2 + Math.random() * 2,
        });
      }
    },

    // --- Update dunia tiap frame ---
    update(dt, player, center) {
      // freezeTime: shot staging (applyShot) membekukan jam supaya screenshot
      // deterministik — senja tidak "jatuh" ke malam selama capture.
      if (!this.freezeTime) {
        this.time += dt / DAY.lengthSeconds;
        if (this.time >= 1) { this.time -= 1; this.day += 1; }
      }
      this.wavePhase += dt;

      // hujan: datang sesekali, lebih sering malam
      const rain = this.rain;
      if (!rain.active) {
        rain.timer -= dt;
        if (rain.timer <= 0) {
          rain.active = true;
          rain.duration = 16 + Math.random() * 14;
          rain.intensity = 0.5 + Math.random() * 0.5;
        }
      } else {
        rain.duration -= dt;
        if (rain.duration <= 0) {
          rain.active = false;
          rain.timer = 70 + Math.random() * 90;
        }
        // tetes hujan jadi partikel di sekitar PUSAT KAMERA (bukan pemain,
        // supaya hujan menutupi seluruh frame walau kamera dikunci staging)
        const cc = center || (player ? { x: player.x, y: player.y } : null);
        if (cc) {
          const drops = Math.round(3 + rain.intensity * 5);
          for (let i = 0; i < drops; i += 1) {
            this.spawnParticle({
              kind: 'rain', x: cc.x + (Math.random() - 0.5) * 1400, y: cc.y - 400 + Math.random() * 80,
              vx: -30, vy: 520 + Math.random() * 120, life: 0.9, maxLife: 0.9, size: 9 + Math.random() * 7,
            });
          }
        }
      }

      // api unggun: bahan bakar habis pelan, hujan mempercepat
      if (this.campfire.lit) {
        this.campfire.fuel -= dt * (rain.active ? 1.6 : 0.8);
        this.campfire.flicker = Math.random();
        if (Math.random() < dt * 6) this.burstSparks(this.campfire.x, this.campfire.y, 1);
        if (Math.random() < dt * 2) this.burstSmoke(this.campfire.x, this.campfire.y);
        if (this.campfire.fuel <= 0) { this.campfire.lit = false; this.campfire.fuel = 0; this.campfire.roasting = false; }
      }

      // kepiting menyusuri pasir, ikan berenang di air dangkal (mengelilingi pulau)
      // still=true (staging screenshot) = diam di tempat, jangan pakai dir=0
      // karena dir juga dipakai sebagai arah hadap saat menggambar ikan
      for (const c of this.crabs) {
        c.a += (c.still ? 0 : c.dir) * c.speed * dt;
        const p = this.beachPoint(c.a, c.f);
        c.x = p.x; c.y = p.y;
      }
      for (const f of this.fish) {
        f.a += (f.still ? 0 : f.dir) * f.speed * dt;
        const p = this.beachPoint(f.a, f.f);
        f.x = p.x; f.y = p.y + Math.sin(this.time * 50 + f.phase) * 4;
      }

      // daun jatuh dari palem sesekali
      if (Math.random() < dt * 0.8 && this.palms.length) {
        const p = this.palms[Math.floor(Math.random() * this.palms.length)];
        if (p.hp > 0) this.burstLeaves(p.x, p.y, 1);
      }
      // ombak: cincin di garis pantai
      if (Math.random() < dt * 1.4) {
        const a = Math.random() * TAU;
        this.ripples.push({
          x: this.cx + Math.cos(a) * this.rx * 1.02, y: this.cy + Math.sin(a) * this.ry * 1.02,
          r: 8, life: 1.6, maxLife: 1.6,
        });
      }

      // partikel
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.x += (p.vx || 0) * dt;
        p.y += (p.vy || 0) * dt;
        if (p.kind === 'leaf') { p.vy += 6 * dt; p.rot += p.vr * dt; p.x += Math.sin(p.life * 6 + p.rot) * 14 * dt; }
        if (p.kind === 'smoke') { p.size += 14 * dt; p.vy -= 4 * dt; }
        if (p.kind === 'spark') { p.vy += 30 * dt; }
        if (p.kind === 'splash') { p.vy += 160 * dt; }
        if (p.kind === 'rain') { p.vy += 60 * dt; }
      }
      for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
        const r = this.ripples[i];
        r.life -= dt;
        r.r += 26 * dt;
        if (r.life <= 0) this.ripples.splice(i, 1);
      }
      for (let i = this.footprints.length - 1; i >= 0; i -= 1) {
        this.footprints[i].life -= dt * 0.12;
        if (this.footprints[i].life <= 0) this.footprints.splice(i, 1);
      }
      // kilat: saat hujan, timer habis -> flash + posisi acak, lalu mereda pelan.
      // freezeTime (staging shot) membekukan kilat juga — kilat yang dipentaskan
      // harus tetap menyambar saat screenshot diambil, bukan mereda duluan
      // (v4: flash 1 mereda 0.35/dtk dan hilang sebelum capture ~2-3 dtk).
      const L = this.lightning;
      if (this.rain.active && !this.freezeTime) {
        L.timer -= dt;
        if (L.timer <= 0) {
          L.flash = 1;
          L.x = 0.15 + Math.random() * 0.7;
          L.timer = 4 + Math.random() * 6;
        }
      }
      if (L.flash > 0 && !this.freezeTime) L.flash = Math.max(0, L.flash - dt * 0.35);
      // burung terbang melintasi pulau, kupu-kupu berputar di sekitar bunga
      for (const b of this.birds) {
        b.x += b.dir * b.speed * dt;
        b.y += Math.sin(this.time * 40 + b.phase) * 12 * dt;
        if (b.x < this.cx - this.rx) { b.x = this.cx - this.rx; b.dir = 1; }
        if (b.x > this.cx + this.rx) { b.x = this.cx + this.rx; b.dir = -1; }
      }
      for (const bf of this.butterflies) {
        const t = this.time * 60 + bf.phase;
        bf.x = bf.hx + Math.sin(t * 0.9) * 46 + Math.sin(t * 2.3) * 10;
        bf.y = bf.hy + Math.cos(t * 1.1) * 26 + Math.sin(t * 1.7) * 8;
      }
      // goyangan resource mereda
      for (const list of [this.palms, this.rocks, this.bushes]) {
        for (const r of list) if (r.shake > 0) r.shake = Math.max(0, r.shake - dt * 3);
      }
    },

    // resource terdekat dalam jangkauan dari (x, y)
    nearestResource(x, y, range) {
      let best = null;
      let bestD = range;
      for (const list of [this.palms, this.rocks, this.bushes]) {
        for (const r of list) {
          if (r.hp <= 0) continue;
          const d = Math.hypot(r.x - x, r.y - y);
          if (d < bestD) { bestD = d; best = r; }
        }
      }
      return best;
    },
    harvest(resource) {
      resource.hp -= 1;
      resource.shake = 1;
      if (resource.kind === 'palm') {
        this.burstLeaves(resource.x, resource.y, 5);
        this.burstDust(resource.x, resource.y + 30, 3);
        if (resource.hp <= 0) this.burstLeaves(resource.x, resource.y, 12);
        return { item: 'wood', amount: YIELD.palmWood };
      }
      if (resource.kind === 'rock') {
        this.burstDust(resource.x, resource.y + 14, 5);
        return { item: 'stone', amount: YIELD.rockStone };
      }
      this.burstLeaves(resource.x, resource.y, 4);
      return { item: 'fruit', amount: YIELD.bushFruit };
    },
  };
}
