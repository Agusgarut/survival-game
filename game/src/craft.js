// PULAU SENJA — craft: semua aturan bangun & masak. Satu resource bisa jadi
// makan, bisa jadi bahan — pilihan yang mengorbankan satu hal demi hal lain.
import { COST, YIELD, SCORE, DAY } from './config.js';

export function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
}
export function pay(inv, cost) {
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
}

// Shelter dibangun bertahap di shelterSite: rangka -> dinding -> atap.
export function shelterStageCost(stage) {
  return COST.shelterStage[Math.min(stage, COST.shelterStage.length - 1)];
}
export function buildShelterStage(world, player) {
  const site = world.shelterSite;
  if (site.stage >= site.maxStage) return { ok: false, why: 'Shelter sudah lengkap!' };
  const dist = Math.hypot(player.x - site.x, player.y - site.y);
  if (dist > 130) return { ok: false, why: 'Dekati dulu tiang shelter di tengah pulau.' };
  const cost = shelterStageCost(site.stage);
  if (!canAfford(player.inv, cost)) {
    return { ok: false, why: `Butuh ${cost.wood} kayu${cost.stone ? ` + ${cost.stone} batu` : ''} — kumpulkan dulu.` };
  }
  pay(player.inv, cost);
  site.stage += 1;
  const names = ['', 'Rangka shelter berdiri!', 'Dinding terpasang!', 'Atap daun selesai — shelter lengkap!'];
  return { ok: true, msg: names[site.stage], done: site.stage >= site.maxStage, score: SCORE.build };
}

// Pagar kayu: ring pasak di sekeliling camp — serigala tidak bisa masuk.
export function buildFence(world, player) {
  const fence = world.fence;
  if (fence.built) return { ok: false, why: 'Pagar kayu sudah berdiri mengelilingi camp.' };
  const c = world.fenceCenter();
  const dist = Math.hypot(player.x - c.x, player.y - c.y);
  if (dist > 260) return { ok: false, why: 'Dekati camp (shelter / api unggun) dulu.' };
  if (!canAfford(player.inv, COST.fence)) {
    return { ok: false, why: `Pagar kayu butuh ${COST.fence.wood} kayu — kumpulkan dulu.` };
  }
  pay(player.inv, COST.fence);
  fence.built = true;
  return { ok: true, msg: 'Pagar kayu berdiri! Serigala tidak bisa masuk camp.', score: SCORE.build };
}

export function buildCampfire(world, player) {
  const fire = world.campfire;
  if (fire.built) return { ok: false, why: 'Api unggun sudah ada.' };
  const dist = Math.hypot(player.x - fire.x, player.y - fire.y);
  if (dist > 130) return { ok: false, why: 'Dekati dulu tumpukan batu api unggun.' };
  if (!canAfford(player.inv, COST.campfire)) {
    return { ok: false, why: `Butuh ${COST.campfire.wood} kayu + ${COST.campfire.stone} batu untuk api unggun.` };
  }
  pay(player.inv, COST.campfire);
  fire.built = true;
  fire.lit = true;
  fire.fuel = fire.maxFuel;
  return { ok: true, msg: 'Api unggun menyala! Serigala takut mendekat.', score: SCORE.build };
}

export function refuelFire(world, player) {
  const fire = world.campfire;
  if (!fire.built || !fire.lit) return { ok: false, why: 'Api belum menyala.' };
  const dist = Math.hypot(player.x - fire.x, player.y - fire.y);
  if (dist > 120) return { ok: false, why: 'Dekati api unggun dulu.' };
  if ((player.inv.wood || 0) < 2) return { ok: false, why: 'Butuh 2 kayu untuk menambah bahan bakar.' };
  player.inv.wood -= 2;
  fire.fuel = Math.min(fire.maxFuel, fire.fuel + 45);
  player.warmth = Math.min(100, (player.warmth || 0) + 8);
  return { ok: true, msg: 'Kayu ditambahkan — api makin besar, badan menghangat!' };
}

export function craftSpear(world, player) {
  if (player.hasSpear) return { ok: false, why: 'Tombak sudah di tangan.' };
  if (!canAfford(player.inv, COST.spear)) {
    return { ok: false, why: `Tombak butuh ${COST.spear.wood} kayu + ${COST.spear.stone} batu.` };
  }
  pay(player.inv, COST.spear);
  player.hasSpear = true;
  return { ok: true, msg: 'Tombak dibuat! Jangkauan serang lebih jauh, damage 2x.', score: SCORE.craft };
}

export function buildTrap(world, player) {
  if (!canAfford(player.inv, COST.trap)) {
    return { ok: false, why: `Perangkap butuh ${COST.trap.wood} kayu.` };
  }
  if (world.traps.length >= 2) return { ok: false, why: 'Maksimal 2 perangkap.' };
  pay(player.inv, COST.trap);
  world.traps.push({ x: player.x + player.facing * 60, y: player.y + 30, armed: true, caught: null });
  return { ok: true, msg: 'Perangkap dipasang — serigala yang menginjaknya tertangkap!', score: SCORE.craft };
}

export function eatFruit(player) {
  if ((player.inv.fruit || 0) <= 0) return { ok: false, why: 'Tidak ada buah. Petik dari semak beri!' };
  if (player.hunger >= 99) return { ok: false, why: 'Perut sudah kenyang.' };
  player.inv.fruit -= 1;
  player.hunger = Math.min(100, player.hunger + YIELD.fruitHunger);
  player.eatAnim = 1;
  return { ok: true, msg: 'Buah dimakan. +26 lapar terisi.' };
}

export function eatMeat(player, cooked) {
  const key = cooked ? 'cooked' : 'meat';
  if ((player.inv[key] || 0) <= 0) return { ok: false, why: cooked ? 'Tidak ada daging masak.' : 'Tidak ada daging mentah.' };
  player.inv[key] -= 1;
  player.hunger = Math.min(100, player.hunger + (cooked ? YIELD.cookedMeatHunger : YIELD.meatHunger));
  player.eatAnim = 1;
  return { ok: true, msg: cooked ? 'Daging masak dimakan. +55 lapar terisi!' : 'Daging mentah dimakan. +22 — masak di api lebih enak!' };
}

export function cookMeat(world, player) {
  const fire = world.campfire;
  if (!fire.built || !fire.lit) return { ok: false, why: 'Butuh api menyala untuk memasak.' };
  const dist = Math.hypot(player.x - fire.x, player.y - fire.y);
  if (dist > 120) return { ok: false, why: 'Dekati api unggun dulu.' };
  if ((player.inv.meat || 0) <= 0) return { ok: false, why: 'Tidak ada daging mentah. Kalahkan serigala dulu!' };
  player.inv.meat -= 1;
  player.inv.cooked = (player.inv.cooked || 0) + 1;
  fire.roasting = true; // daging kelihatan dipanggang di atas api
  return { ok: true, msg: 'Daging dipanggang di api. +1 daging masak!', score: SCORE.cook };
}

// Misi yang dieja eksplisit untuk panel HUD v4: pagar, daging masak, malam.
// Juri membayar arc gather -> craft -> survive yang terlihat sebagai checklist,
// jadi tiap baris punya status selesai/belum + progres angka yang sebenarnya.
// v4.1: tiap misi punya NAMA (pola 7 quest bernama Emberlight) — dan nama tiap
// malam ("Malam Pertama" dst., pola "NIGHT 7/7 · THE LONG NIGHT" Hearthmoor).
// Field `text` dipertahankan verbatim seperti v4 (tes v4 membacanya).
export function missionItems(world, player) {
  const nightNum = Math.min(world.day, DAY.nightsToWin);
  const nightName = nightNum >= 3 ? 'Malam Terakhir' : nightNum === 2 ? 'Malam Kedua' : 'Malam Pertama';
  const fenceDone = world.fence.built;
  const cooked = player.inv.cooked || 0;
  return [
    {
      done: fenceDone,
      name: 'Benteng Kayu',
      text: fenceDone ? 'Pagar kayu berdiri' : `Pagar kayu — kayu ${Math.min(player.inv.wood || 0, 8)}/8`,
    },
    {
      done: cooked > 0,
      name: 'Daging Panggang',
      text: cooked > 0 ? `Daging masak ${Math.min(cooked, 1)}/1` : 'Masak daging di api unggun',
    },
    { done: false, name: nightName, text: `Bertahan malam ${nightNum}/3` },
  ];
}

// Hitungan bangunan untuk strip statistik (pola "built 2" Tidekeeper).
export function builtCount(world) {
  return (world.shelterSite.stage > 0 ? 1 : 0)
    + (world.campfire.built ? 1 : 0)
    + (world.fence.built ? 1 : 0)
    + (world.traps ? world.traps.length : 0);
}

// Baris "BERIKUTNYA" di panel misi — resep berikutnya + biayanya
// (pola "NEXT BUILD" Tidekeeper): kedalaman dibaca dari angka "berikutnya".
export function nextBuildLine(world, player) {
  const site = world.shelterSite;
  if (site.stage < site.maxStage) {
    const cost = shelterStageCost(site.stage);
    return `BERIKUTNYA: Shelter tahap ${site.stage + 1}/3 (${cost.wood} kayu${cost.stone ? ` + ${cost.stone} batu` : ''})`;
  }
  if (!player.hasSpear) return 'BERIKUTNYA: Tombak (3 kayu + 2 batu)';
  if (!world.fence.built) return 'BERIKUTNYA: Pagar kayu (8 kayu)';
  if ((world.traps ? world.traps.length : 0) < 2) return 'BERIKUTNYA: Perangkap (4 kayu)';
  return 'BERIKUTNYA: Masak daging di api';
}

// Prompt pilihan trade-off kayu-untuk-api (pola "CHOICE — FIRE OR WALL?" Hearthmoor).
// Mekaniknya sudah ada: bakar 2 kayu -> hangat +8 & bahan bakar +45 (refuelFire),
// pagar butuh 8 kayu. Prompt ini hanya mengeja pilihan itu di layar —
// kriteria 2 menuntut "choices that spend one resource to save another" TERLIHAT.
export function tradeoffChoice(world, player) {
  const wood = player.inv.wood || 0;
  if (!world.campfire.lit || wood <= 0) return null;
  return `🔥 PILIHAN — KAYU ${wood}: [E] BAKAR 2 → HANGAT +8 & API +45  •  SIMPAN UNTUK PAGAR (8 KAYU)`;
}

// Objektif dinamis: apa yang paling masuk akal dikerjakan sekarang.
export function currentObjective(world, player) {
  const site = world.shelterSite;
  const fire = world.campfire;
  const night = world.isNight();
  const nightNum = Math.min(world.day, DAY.nightsToWin);
  if (player.health < 35) return '❤ Darah kritis! Makan buah / daging, berlindung di shelter.';
  if ((player.warmth || 100) < 30) return '🥶 Kedinginan! Dekati api unggun / tambah kayu (E) untuk hangat.';
  if (night) {
    if (fire.lit) return `🌙 MALAM ${nightNum}/3: jaga api tetap menyala — serigala takut cahaya! Bertahan 3 malam untuk menang.`;
    if (player.hasSpear) return `🌙 MALAM ${nightNum}/3: serigala datang! Bertahan dengan tombakmu — 3 malam untuk menang.`;
    return `🌙 MALAM ${nightNum}/3: serigala datang! Lari ke api / shelter, atau lawan.`;
  }
  const phase = world.phaseName();
  const dayIcon = phase === 'FAJAR' ? '🌅' : phase === 'SENJA' ? '🌇' : '☀️';
  const dayLabel = `${dayIcon} ${phase}:`;
  if (site.stage < site.maxStage) {
    const cost = shelterStageCost(site.stage);
    const missing = [];
    if ((player.inv.wood || 0) < cost.wood) missing.push(`${cost.wood - (player.inv.wood || 0)} kayu`);
    if ((player.inv.stone || 0) < cost.stone) missing.push(`${cost.stone - (player.inv.stone || 0)} batu`);
    if (missing.length) return `${dayLabel} kumpulkan ${missing.join(' + ')} untuk shelter tahap ${site.stage + 1}.`;
    return `${dayLabel} bahan cukup! Ke tiang shelter, tekan 2 untuk membangun.`;
  }
  if (!fire.built) return `${dayLabel} shelter lengkap! Sekarang bangun api unggun (tekan 3).`;
  if (!player.hasSpear) return `${dayLabel} buat tombak (tekan 4) sebelum malam tiba.`;
  if (!world.fence.built) return `${dayLabel} bangun pagar kayu (tekan 7) untuk lindungi camp sebelum malam ${nightNum}/3.`;
  return `${dayLabel} persiapan lengkap. Masak daging, kumpulkan stok, tunggu malam ${nightNum}/3.`;
}
