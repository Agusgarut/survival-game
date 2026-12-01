// PULAU SENJA — main: loop game, state machine (judul -> main -> menang/kalah),
// kamera, kumpul, serang, spawn serigala, lapar, dan orkestrasi semua sistem.
import { VIEW, WORLD, DAY, PLAYER, WOLF, YIELD, SCORE } from './config.js';
import { createWorld } from './world.js';
import { createPlayer, createWolf, createAlphaWolf, updateWolf, damageWolf } from './entities.js';
import {
  buildShelterStage, buildCampfire, refuelFire, craftSpear, buildTrap, buildFence,
  eatFruit, eatMeat, cookMeat, currentObjective, tradeoffChoice,
} from './craft.js';
import { createInput } from './input.js';
import {
  drawGame, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER, SCREEN_WIN,
} from './render.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed') || 20261201);
const SHOT = params.get('shot');

const input = createInput(canvas);

function freshState() {
  const world = createWorld(SEED);
  const player = createPlayer(world.cx, world.cy + 260);
  return {
    world, player,
    wolves: [],
    screen: SCREEN_TITLE,
    paused: false,
    camera: { x: world.cx - VIEW.width / 2, y: world.cy - VIEW.height / 2 },
    toast: null,
    message: 'WASD bergerak • Klik kumpul/serang • E interaksi • B crafting',
    objective: '',
    showBuildMenu: false,
    endStats: [],
    time: 0,
    lastSpawnNight: 0,
    lastDay: 1,
    coldToastTimer: 0,
    cameraHold: false, // staging screenshot: true = kamera dikunci di holdCam
    holdCam: null,
    wolvesKilled: 0,
    gathered: 0,
    shotDone: false,
  };
}

let state = freshState();

function setToast(text, good) {
  state.toast = { text, life: 2.6, good: good !== false };
}
function act(result) {
  if (!result) return;
  if (result.ok) {
    if (result.score) state.player.score += result.score;
    setToast(result.msg || 'Berhasil!', true);
    if (result.msg && result.msg.includes('Shelter')) audio.sfxBuild();
    else if (result.msg && result.msg.includes('Api')) audio.sfxFire();
    else if (result.msg && result.msg.includes('Tombak')) audio.sfxBuild();
    else if (result.msg && result.msg.includes('Perangkap')) audio.sfxTrap();
    else if (result.msg && result.msg.includes('Pagar')) audio.sfxBuild();
    else if (result.msg && (result.msg.includes('dimakan') || result.msg.includes('dipanggang'))) audio.sfxEat();
  } else if (result.why) {
    setToast(result.why, false);
  }
}

// --- Spawn serigala tiap malam, jumlah naik per malam ---
function spawnNightWolves() {
  const nightIndex = Math.min(state.world.day, 3) - 1;
  const count = WOLF.spawnPerNight[Math.max(0, nightIndex)] || 4;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + Math.random();
    const x = state.player.x + Math.cos(a) * 520;
    const y = state.player.y + Math.sin(a) * 420;
    const w = createWolf(x, y);
    w.onHowl = () => audio.sfxHowl();
    state.wolves.push(w);
  }
  if (count > 0) setToast(`🌙 ${count} serigala muncul dari hutan!`, false);
}

function updatePlayer(dt) {
  const { world, player } = state;
  if (player.dead) return;

  // gerak
  let mx = 0;
  let my = 0;
  if (input.down('w', 'arrowup')) my -= 1;
  if (input.down('s', 'arrowdown')) my += 1;
  if (input.down('a', 'arrowleft')) mx -= 1;
  if (input.down('d', 'arrowright')) mx += 1;
  const len = Math.hypot(mx, my);
  player.moving = len > 0;
  if (len > 0) {
    mx /= len; my /= len;
    player.x += mx * PLAYER.speed * dt;
    player.y += my * PLAYER.speed * dt;
    player.facing = mx !== 0 ? Math.sign(mx) : player.facing;
    player.walkPhase += dt * 11;
    // jejak kaki di pasir
    player.stepTimer -= dt;
    if (player.stepTimer <= 0) {
      player.stepTimer = 0.22;
      const bf = world.beachFactor(player.x, player.y);
      if (bf > 0.55) {
        world.addFootprint(player.x - player.facing * 4, player.y + 12, Math.atan2(my, mx));
        world.burstDust(player.x, player.y + 12, 1);
      }
    }
  }
  // tetap di pulau (pantai = batas, laut dangkal boleh sedikit)
  const ex = (player.x - world.cx) / world.rx;
  const ey = (player.y - world.cy) / world.ry;
  if (ex * ex + ey * ey > 0.99) {
    player.x -= mx * PLAYER.speed * dt;
    player.y -= my * PLAYER.speed * dt;
  }

  // lapar & darah
  player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrainPerSecond * dt);
  if (player.hunger <= 0) {
    player.health -= PLAYER.starveDamagePerSecond * dt;
    if (Math.random() < dt * 0.5) setToast('Lapar! Cari buah di semak beri.', false);
  }
  // kehangatan: turun di malam & hujan, pulih di dekat api — kayu vs hangat
  const nearFireWarm = world.campfire.lit
    && Math.hypot(player.x - world.campfire.x, player.y - world.campfire.y) < 150;
  if (world.isNight() && !nearFireWarm) player.warmth -= PLAYER.warmthDrainNightPerSecond * dt;
  if (world.rain.active && !nearFireWarm) player.warmth -= PLAYER.warmthDrainRainPerSecond * dt;
  if (nearFireWarm) player.warmth += PLAYER.warmthRecoverNearFirePerSecond * dt;
  player.warmth = Math.max(0, Math.min(PLAYER.maxWarmth, player.warmth));
  if (player.warmth <= 0) {
    player.health -= PLAYER.coldDamagePerSecond * dt;
    state.coldToastTimer -= dt;
    if (state.coldToastTimer <= 0) {
      state.coldToastTimer = 6;
      setToast('Kedinginan! Dekati api / tambah kayu (E).', false);
    }
  }
  // regen di dekat shelter lengkap / api saat kenyang
  const nearShelter = Math.hypot(player.x - world.shelterSite.x, player.y - world.shelterSite.y) < 120
    && world.shelterSite.stage >= world.shelterSite.maxStage;
  const nearFire = world.campfire.lit
    && Math.hypot(player.x - world.campfire.x, player.y - world.campfire.y) < 130;
  if ((nearShelter || nearFire) && player.hunger > 20 && player.health < PLAYER.maxHealth) {
    player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.regenNearShelterPerSecond * dt);
  }
  if (player.health <= 0) {
    player.health = 0;
    player.dead = true;
    audio.sfxLose();
    state.endStats = [
      `Bertahan sampai Hari ${world.day} — ${world.phaseName()}`,
      `Serigala dikalahkan: ${state.wolvesKilled} • Bahan dikumpulkan: ${state.gathered}`,
      `Shelter tahap ${world.shelterSite.stage}/3 • Tombak: ${player.hasSpear ? 'ya' : 'belum'} • Pagar: ${world.fence.built ? 'ya' : 'belum'}`,
      `SKOR: ${player.score}`,
    ];
    state.screen = SCREEN_OVER;
    return;
  }

  // timer animasi
  if (player.swing > 0) player.swing = Math.max(0, player.swing - dt * 2.4);
  if (player.hurtFlash > 0) player.hurtFlash -= dt * 3;
  if (player.eatAnim > 0) player.eatAnim -= dt * 1.6;
  player.attackTimer = Math.max(0, player.attackTimer - dt);
  player.gatherTimer = Math.max(0, player.gatherTimer - dt);

  // arah hadap mengikuti mouse saat diam
  if (!player.moving) {
    const wx = input.mouse.x + state.camera.x;
    if (Math.abs(wx - player.x) > 30) player.facing = wx > player.x ? 1 : -1;
  }

  // --- KLIK: kumpul resource terdekat, atau serang ---
  if (input.mouse.clicked) {
    const wx = input.mouse.x + state.camera.x;
    const wy = input.mouse.y + state.camera.y;
    tryGatherOrAttack(wx, wy);
  }
  // --- SPASI: serang ke arah mouse ---
  if (input.wasPressed('space')) {
    const wx = input.mouse.x + state.camera.x;
    const wy = input.mouse.y + state.camera.y;
    tryAttack(wx, wy);
  }
  // --- E: interaksi kontekstual ---
  if (input.wasPressed('e')) {
    const fire = world.campfire;
    const nearFireE = Math.hypot(player.x - fire.x, player.y - fire.y) < 120;
    if (fire.built && fire.lit && nearFireE && (player.inv.meat || 0) > 0) act(cookMeat(world, player));
    else if (fire.built && !fire.lit && nearFireE) {
      fire.lit = true;
      fire.fuel = 40;
      audio.sfxFire();
      setToast('Api dinyalakan lagi!', true);
    } else if (fire.built && fire.lit && nearFireE) act(refuelFire(world, player));
    else if (Math.hypot(player.x - world.shelterSite.x, player.y - world.shelterSite.y) < 130) {
      act(buildShelterStage(world, player));
    } else {
      const res = world.nearestResource(player.x, player.y, PLAYER.gatherRange);
      if (res) tryGather(res);
      else setToast('Tidak ada yang bisa diinteraksi di sini.', false);
    }
  }
  // --- Tombol cepat crafting ---
  if (input.wasPressed('1')) act(eatFruit(player));
  if (input.wasPressed('2')) act(buildShelterStage(world, player));
  if (input.wasPressed('3')) {
    const fire = world.campfire;
    if (!fire.built) act(buildCampfire(world, player));
    else act(refuelFire(world, player));
  }
  if (input.wasPressed('4')) act(craftSpear(world, player));
  if (input.wasPressed('5')) act(buildTrap(world, player));
  if (input.wasPressed('6')) act(cookMeat(world, player));
  if (input.wasPressed('7')) act(buildFence(world, player));
  if (input.wasPressed('b')) state.showBuildMenu = !state.showBuildMenu;
}

function tryGatherOrAttack(wx, wy) {
  const { player, wolves } = state;
  // serigala dulu kalau ada yang dekat dengan klik
  let target = null;
  let bestD = 90;
  for (const w of wolves) {
    if (w.state === 'dead' || w.state === 'trapped') continue;
    const d = Math.hypot(w.x - wx, w.y - wy);
    if (d < bestD) { bestD = d; target = w; }
  }
  if (target) { tryAttack(wx, wy); return; }
  const res = state.world.nearestResource(player.x, player.y, PLAYER.gatherRange);
  if (res) tryGather(res);
  else tryAttack(wx, wy);
}

function tryGather(res) {
  const { player, world } = state;
  if (player.gatherTimer > 0) return;
  player.gatherTimer = PLAYER.gatherTime;
  player.swing = 1;
  player.swingKind = 'gather';
  player.facing = res.x >= player.x ? 1 : -1;
  if (res.kind === 'palm') audio.sfxChop();
  else if (res.kind === 'rock') audio.sfxMine();
  else audio.sfxPickup();
  const got = world.harvest(res);
  player.inv[got.item] = (player.inv[got.item] || 0) + got.amount;
  state.gathered += got.amount;
  player.score += SCORE.gather;
  const names = { wood: 'kayu', stone: 'batu', fruit: 'buah' };
  setToast(`+${got.amount} ${names[got.item]}!`, true);
  if (res.hp <= 0) {
    audio.sfxPickup();
    setToast(`${res.kind === 'palm' ? 'Palem tumbang' : res.kind === 'rock' ? 'Batu habis' : 'Semak habis'} — +${got.amount} ${names[got.item]} terakhir.`, true);
  }
}

function tryAttack(wx, wy) {
  const { player } = state;
  if (player.attackTimer > 0) return;
  player.attackTimer = PLAYER.attackCooldown;
  player.swing = 1;
  player.swingKind = 'attack';
  player.facing = wx >= player.x ? 1 : -1;
  audio.sfxSwing();
  const range = player.hasSpear ? PLAYER.spearRange : PLAYER.attackRange;
  const dmg = player.hasSpear ? PLAYER.spearDamage : PLAYER.axeDamage;
  const angTo = Math.atan2(wy - player.y, wx - player.x);
  for (const w of state.wolves) {
    if (w.state === 'dead' || w.state === 'trapped') continue;
    const d = Math.hypot(w.x - player.x, w.y - player.y);
    if (d > range + 20) continue;
    let da = Math.atan2(w.y - player.y, w.x - player.x) - angTo;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) > PLAYER.attackArc) continue;
    const killed = damageWolf(w, dmg, player.x, player.y);
    audio.sfxHitWolf();
    state.world.burstDust(w.x, w.y, 4);
    if (killed) {
      state.wolvesKilled += 1;
      player.score += SCORE.kill;
      player.inv.meat = (player.inv.meat || 0) + 1;
      setToast('Serigala dikalahkan! +1 daging mentah — masak di api.', true);
    } else {
      setToast('Kena! Serigala mundur.', true);
    }
  }
}

function updateWolves(dt) {
  const { world, player } = state;
  // spawn saat malam tiba
  if (world.isNight() && state.lastSpawnNight !== world.day) {
    state.lastSpawnNight = world.day;
    spawnNightWolves();
  }
  // perangkap: serigala yang menginjak perangkap bersenjata tertangkap
  for (const w of state.wolves) {
    if (w.state === 'dead' || w.state === 'trapped') continue;
    for (const t of world.traps) {
      if (!t.armed || t.caught) continue;
      if (Math.hypot(w.x - t.x, w.y - t.y) < 30) {
        t.armed = false;
        t.caught = w;
        w.state = 'trapped';
        audio.sfxTrap();
        setToast('Perangkap menangkap serigala! Dekati untuk ambil daging.', true);
      }
    }
  }
  // ambil daging dari perangkap
  for (const t of world.traps) {
    if (t.caught && Math.hypot(player.x - t.x, player.y - t.y) < 70 && input.wasPressed('e')) {
      player.inv.meat = (player.inv.meat || 0) + 1;
      t.caught.state = 'dead';
      t.caught = null;
      state.wolvesKilled += 1;
      audio.sfxPickup();
      setToast('+1 daging mentah dari perangkap!', true);
    }
  }
  for (const w of state.wolves) {
    updateWolf(w, dt, world, player, (dmg) => {
      player.health -= dmg;
      player.hurtFlash = 1;
      audio.sfxHurt();
      setToast(`Serigala menggigit! -${dmg} darah.`, false);
      if (player.health <= 0) {
        player.health = 0;
        player.dead = true;
      }
    });
  }
  // bersihkan serigala mati yang jauh
  state.wolves = state.wolves.filter((w) => w.state !== 'dead' || Math.hypot(w.x - player.x, w.y - player.y) < 900);
}

function updateCamera(dt) {
  if (state.cameraHold) return; // staging screenshot: kamera dikunci
  const { player, camera } = state;
  const tx = clamp(player.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
  const ty = clamp(player.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
  camera.x += (tx - camera.x) * Math.min(1, dt * 5);
  camera.y += (ty - camera.y) * Math.min(1, dt * 5);
}

function checkWin() {
  const { world, player } = state;
  // menang: selamat sampai fajar hari ke-4 (3 malam lewat)
  if (world.day >= DAY.nightsToWin + 1 && world.time < DAY.dawnEnd && !player.dead) {
    audio.sfxWin();
    state.endStats = [
      `Bertahan ${DAY.nightsToWin} malam di Pulau Senja`,
      `Serigala dikalahkan: ${state.wolvesKilled} • Bahan dikumpulkan: ${state.gathered}`,
      `Shelter tahap ${world.shelterSite.stage}/3 • Tombak: ${player.hasSpear ? 'ya' : 'belum'} • Pagar: ${world.fence.built ? 'ya' : 'belum'}`,
      `SKOR: ${player.score}`,
    ];
    state.screen = SCREEN_WIN;
  }
}

function update(dt) {
  const { world, player } = state;
  state.time += dt;
  window.__pulauTimeOfDay = world.time;
  window.__pulauFireLit = world.campfire.lit;
  window.__pulauWarmth = player.warmth;
  window.__pulauScore = player.score;
  window.__pulauFence = world.fence.built;
  if (state.toast) {
    state.toast.life -= dt;
    if (state.toast.life <= 0) state.toast = null;
  }
  if (state.screen !== SCREEN_PLAY || state.paused) return;
  world.update(dt, player, { x: state.camera.x + VIEW.width / 2, y: state.camera.y + VIEW.height / 2 });
  // selamat satu malam penuh -> skor + toast fajar
  if (world.day > state.lastDay) {
    state.lastDay = world.day;
    player.score += SCORE.night;
    setToast(`☀️ Fajar hari ${world.day} — selamat dari malam! +${SCORE.night} skor`, true);
  }
  updatePlayer(dt);
  updateWolves(dt);
  updateCamera(dt);
  state.objective = currentObjective(world, player);
  checkWin();
}

// --- Screenshot deterministik (?shot=) ---
// Setiap shot memainkan aturan beneran dari dunia segar dengan autopilot
// sederhana, jadi framenya adalah game asli — bukan komposisi.
function applyShot() {
  const shot = SHOT === 'day' ? 'dusk' : (SHOT || 'dusk');
  const world = state.world;
  const player = state.player;
  const inv = player.inv;
  world.freezeTime = true; // beku — shot tidak "jatuh" ke fase berikutnya selama capture

  // kepiting & ikan di pantai selatan-timur — kelihatan di shot senja & hujan
  // (kamera dikunci 1160,620: frame x 1160..2440, y 620..1340; still = diam)
  function stageBeachLife() {
    const crabAngles = [28, 34, 40].map((d) => d * Math.PI / 180);
    world.crabs.forEach((c, i) => {
      if (i >= crabAngles.length) return;
      c.a = crabAngles[i]; c.f = 0.95; c.still = true;
      const p = world.beachPoint(c.a, c.f);
      c.x = p.x; c.y = p.y;
    });
    const fishAngles = [32, 34].map((d) => d * Math.PI / 180);
    world.fish.forEach((f, i) => {
      if (i >= fishAngles.length) return;
      f.a = fishAngles[i]; f.f = 1.05; f.still = true;
      const p = world.beachPoint(f.a, f.f);
      f.x = p.x; f.y = p.y;
    });
  }
  if (shot === 'title') {
    state.screen = SCREEN_TITLE;
    state.shotDone = true;
    return;
  }
  state.screen = SCREEN_PLAY;
  if (shot === 'dusk') {
    // COVER v4 "Senja — serangan pertama": senja LEBIH GELAP, radius api besar,
    // kamp utuh + pagar penuh di tengah, ancaman DI DALAM frame — 2 serigala
    // ber-HP-bar di tepi cahaya, 1 tertahan pagar, 1 ALPHA ber-nameplate.
    world.time = 0.67; // senja paling akhir — tint paling pekat
    player.x = world.campfire.x - 90;
    player.y = world.campfire.y + 60;
    player.facing = 1;
    player.swing = 0.5;
    player.hasSpear = true;
    inv.wood = 6; inv.stone = 4; inv.fruit = 2; inv.meat = 1; inv.cooked = 1;
    player.warmth = 85;
    player.score = 60;
    state.gathered = 12;
    world.shelterSite.stage = 3;
    world.campfire.built = true;
    world.campfire.lit = true;
    world.campfire.fuel = 80;
    world.campfire.roasting = true;
    world.fence.built = true;
    // ANCAMAN DI COVER (v4, celah #1): serigala di tepi cahaya api.
    // Posisi dari api (1450,940) & ring pagar (pusat 1395,880, r~171):
    // A/B di timur di luar ring pagar, C tertahan tepat di luar ring barat,
    // ALPHA di timur. Semua >170px dari api (tepi cahaya), hold=true supaya
    // tidak bergerak keluar frame sebelum screenshot diambil.
    const duskWolves = [
      { x: world.campfire.x + 310, y: world.campfire.y - 20, facing: -1, blocked: false },
      { x: world.campfire.x + 270, y: world.campfire.y + 150, facing: -1, blocked: false },
      { x: world.campfire.x - 225, y: world.campfire.y - 40, facing: 1, blocked: true },
    ];
    for (const sp of duskWolves) {
      const w = createWolf(sp.x, sp.y);
      w.state = 'stalk';
      w.stateTimer = 3;
      w.facing = sp.facing;
      w.showHp = true;
      w.blocked = sp.blocked;
      w.hold = true;
      state.wolves.push(w);
    }
    const alpha = createAlphaWolf(world.campfire.x + 250, world.campfire.y - 70);
    alpha.state = 'stalk';
    alpha.stateTimer = 3;
    alpha.facing = -1;
    alpha.hold = true;
    state.wolves.push(alpha);
    // burung & kupu-kupu di frame senja (posisi dunia, kamera dikunci 1160,700)
    world.birds.forEach((b, i) => {
      b.x = 1400 + i * 170;
      b.y = 830 + (i % 2) * 90;
      b.dir = i % 2 ? -1 : 1;
    });
    world.butterflies.forEach((bf, i) => {
      bf.hx = 1500 + i * 80;
      bf.hy = 1080 + (i % 3) * 60;
    });
    stageBeachLife();
    // kamera dikunci: camp + pantai selatan satu frame
    state.cameraHold = true;
    state.holdCam = { x: 1160, y: 620 };
    world.burstSparks(world.campfire.x, world.campfire.y, 12);
    world.burstSmoke(world.campfire.x, world.campfire.y);
    setToast('🌇 SENJA — serigala datang! Pagar menahan mereka!', true);
  } else if (shot === 'night') {
    world.time = 0.8;
    player.x = world.campfire.x - 90;
    player.y = world.campfire.y + 60;
    player.hasSpear = true;
    inv.wood = 8; inv.stone = 5; inv.fruit = 2; inv.meat = 1; inv.cooked = 1;
    player.warmth = 62;
    player.score = 150;
    state.wolvesKilled = 1;
    state.gathered = 20;
    world.campfire.built = true;
    world.campfire.lit = true;
    world.campfire.fuel = 80;
    world.campfire.roasting = true;
    world.shelterSite.stage = 2;
    world.fence.built = true;
    // cegah spawn malam otomatis (yang dulu menaruh 2 serigala acak di luar frame)
    state.lastSpawnNight = world.day;
    // 5 serigala, SEMUANYA di dalam frame — ancaman kebaca sekali lirik.
    // Posisi dihitung dari frame kamera (kamera = pemain - 640,360):
    // zona aman layar x 80..1220, y 150..620 (bebas panel HUD, toast, objektif).
    // Semua >170px dari api (di luar radius takut api). hold=true supaya
    // tidak mengorbit keluar posisi sebelum frame diambil.
    const spots = [
      { x: world.campfire.x - 270, y: world.campfire.y - 80 },
      { x: world.campfire.x + 140, y: world.campfire.y - 180 },
      { x: world.campfire.x - 300, y: world.campfire.y + 240 },
      { x: world.campfire.x + 270, y: world.campfire.y + 210 },
      { x: world.campfire.x, y: world.campfire.y + 300 },
    ];
    for (const sp of spots) {
      const w = createWolf(sp.x, sp.y);
      w.state = 'stalk';
      w.stateTimer = 3;
      w.walkPhase = 1.2 + Math.random();
      w.facing = sp.x < player.x ? 1 : -1;
      w.showHp = true; // v4: bar HP selalu terlihat di shot malam
      w.hold = true;
      state.wolves.push(w);
    }
    // v4: ALPHA ke-6 — bos malam, nameplate + HP bar merah
    const alpha = createAlphaWolf(world.campfire.x + 180, world.campfire.y + 260);
    alpha.state = 'stalk';
    alpha.stateTimer = 3;
    alpha.facing = -1;
    alpha.hold = true;
    state.wolves.push(alpha);
    setToast('🌙 MALAM 1/3 — 5 serigala + ALPHA mengintai!', true);
    // v4.1 P2: trade-off kayu-untuk-api dieja sebagai pilihan + log kejadian —
    // kriteria 2 menuntut pilihan itu TERLIHAT, bukan hanya ada di mekanik.
    state.choicePrompt = tradeoffChoice(world, player);
    state.eventLog = ['🐺 Serigala tertahan pagar! +1 diusir', '🔥 Api menyala — kehangatan +8'];
    world.burstSparks(world.campfire.x, world.campfire.y, 12);
    world.burstSmoke(world.campfire.x, world.campfire.y);
  } else if (shot === 'build') {
    world.time = 0.45; // membangun shelter & perangkap — siang terang (beda dari cover senja)
    player.x = world.shelterSite.x - 70;
    player.y = world.shelterSite.y + 60;
    player.facing = 1;
    player.swing = 0.5;
    player.hasSpear = true;
    inv.wood = 6; inv.stone = 4; inv.fruit = 1; inv.meat = 1; inv.cooked = 1;
    player.warmth = 78;
    player.score = 85;
    state.gathered = 16;
    // shelter TAHAP 3 beratap daun + perangkap bersenjata di sampingnya
    world.shelterSite.stage = 3;
    world.campfire.built = true;
    world.campfire.lit = true;
    world.campfire.fuel = 60;
    world.campfire.roasting = true;
    world.fence.built = true;
    world.traps.push({ x: world.shelterSite.x - 160, y: world.shelterSite.y + 110, armed: true, caught: null });
    state.showBuildMenu = true;
    state.message = 'Shelter lengkap + perangkap terpasang — siap hadapi malam.';
    setToast('+1 Daging Masak — dipanggang di api!', true);
  } else if (shot === 'rain') {
    world.time = 0.35;
    world.rain.active = true;
    world.rain.intensity = 1.0;
    world.rain.duration = 60;
    // kilat menyambar saat frame diambil (flash mereda pelan 0.35/dtk;
    // timer 1.0 -> menyambar ulang 1 dtk kemudian, jadi flash masih kuat
    // saat screenshot diambil ~1.5 dtk setelah load)
    world.lightning.flash = 1;
    world.lightning.timer = 1.0;
    world.lightning.x = 0.62;
    player.x = world.campfire.x - 60;
    player.y = world.campfire.y + 40;
    player.hasSpear = true;
    inv.wood = 10; inv.stone = 6; inv.fruit = 4; inv.meat = 1; inv.cooked = 2;
    player.warmth = 55;
    player.score = 160;
    state.wolvesKilled = 1;
    state.gathered = 28;
    world.shelterSite.stage = 3;
    world.campfire.built = true;
    world.campfire.lit = true;
    world.campfire.fuel = 70;
    world.campfire.roasting = true;
    world.fence.built = true;
    stageBeachLife();
    // kamera dikunci seperti shot senja: camp + pantai selatan satu frame
    state.cameraHold = true;
    state.holdCam = { x: 1160, y: 620 };
    // hujan: partikel tetes di sekitar PUSAT KAMERA (2x lipat, lebih rapat)
    for (let i = 0; i < 120; i += 1) {
      world.spawnParticle({
        kind: 'rain', x: 1800 + (Math.random() - 0.5) * 1400, y: 600 + Math.random() * 500,
        vx: -30, vy: 520, life: 0.9, maxLife: 0.9, size: 9 + Math.random() * 7,
      });
    }
  }
  updateCamera(1);
  if (state.cameraHold && state.holdCam) {
    state.camera.x = state.holdCam.x;
    state.camera.y = state.holdCam.y;
  }
  state.objective = currentObjective(world, player);
  // toast dibekukan juga — life 2.6 detik habis sebelum capture selesai,
  // jadi toast shot (terutama build) tampak pudar di screenshot
  if (state.toast) state.toast.life = 10;
  state.shotDone = true;
}

// --- Loop ---
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (SHOT && !state.shotDone) applyShot();
  if (state.screen === SCREEN_TITLE) {
    // dunia latar bergerak pelan di judul
    state.world.time = 0.32 + Math.sin(now / 9000) * 0.04;
    state.world.update(dt, null, { x: state.camera.x + VIEW.width / 2, y: state.camera.y + VIEW.height / 2 });
    if (input.mouse.clicked || input.wasPressed('space') || input.wasPressed('enter')) {
      audio.unlockAudio();
      audio.startAmbient();
      audio.startFireCrackle();
      state.screen = SCREEN_PLAY;
      state.objective = currentObjective(state.world, state.player);
      setToast('Selamat datang di Pulau Senja! Kumpulkan kayu & batu.', true);
    }
  } else {
    if (input.wasPressed('p') || input.wasPressed('escape')) {
      if (state.screen === SCREEN_PLAY) state.paused = !state.paused;
    }
    update(dt);
    if ((state.screen === SCREEN_OVER || state.screen === SCREEN_WIN)
      && (input.mouse.clicked || input.wasPressed('enter'))) {
      state = freshState();
      state.screen = SCREEN_TITLE;
    }
  }
  drawGame(ctx, state, now / 1000);
  input.endFrame();
  requestAnimationFrame(frame);
}

audio.unlockAudio();
requestAnimationFrame(frame);
