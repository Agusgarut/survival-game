// PULAU SENJA — craft: semua aturan bangun & masak. Satu resource bisa jadi
// makan, bisa jadi bahan — pilihan yang mengorbankan satu hal demi hal lain.
import { COST, YIELD } from './config.js';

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
  return { ok: true, msg: names[site.stage], done: site.stage >= site.maxStage };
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
  return { ok: true, msg: 'Api unggun menyala! Serigala takut mendekat.' };
}

export function refuelFire(world, player) {
  const fire = world.campfire;
  if (!fire.built || !fire.lit) return { ok: false, why: 'Api belum menyala.' };
  const dist = Math.hypot(player.x - fire.x, player.y - fire.y);
  if (dist > 120) return { ok: false, why: 'Dekati api unggun dulu.' };
  if ((player.inv.wood || 0) < 2) return { ok: false, why: 'Butuh 2 kayu untuk menambah bahan bakar.' };
  player.inv.wood -= 2;
  fire.fuel = Math.min(fire.maxFuel, fire.fuel + 45);
  return { ok: true, msg: 'Kayu ditambahkan — api makin besar!' };
}

export function craftSpear(world, player) {
  if (player.hasSpear) return { ok: false, why: 'Tombak sudah di tangan.' };
  if (!canAfford(player.inv, COST.spear)) {
    return { ok: false, why: `Tombak butuh ${COST.spear.wood} kayu + ${COST.spear.stone} batu.` };
  }
  pay(player.inv, COST.spear);
  player.hasSpear = true;
  return { ok: true, msg: 'Tombak dibuat! Jangkauan serang lebih jauh, damage 2x.' };
}

export function buildTrap(world, player) {
  if (!canAfford(player.inv, COST.trap)) {
    return { ok: false, why: `Perangkap butuh ${COST.trap.wood} kayu.` };
  }
  if (world.traps.length >= 2) return { ok: false, why: 'Maksimal 2 perangkap.' };
  pay(player.inv, COST.trap);
  world.traps.push({ x: player.x + player.facing * 60, y: player.y + 30, armed: true, caught: null });
  return { ok: true, msg: 'Perangkap dipasang — serigala yang menginjaknya tertangkap!' };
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
  return { ok: true, msg: 'Daging dipanggang di api. +1 daging masak!' };
}

// Objektif dinamis: apa yang paling masuk akal dikerjakan sekarang.
export function currentObjective(world, player) {
  const site = world.shelterSite;
  const fire = world.campfire;
  const night = world.isNight();
  if (player.health < 35) return '❤ Darah kritis! Makan buah / daging, berlindung di shelter.';
  if (night) {
    if (fire.lit) return '🌙 MALAM: jaga api tetap menyala — serigala takut cahaya!';
    if (player.hasSpear) return '🌙 MALAM: serigala datang! Bertahan dengan tombakmu.';
    return '🌙 MALAM: serigala datang! Lari ke api / shelter, atau lawan.';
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
  return `${dayLabel} persiapan lengkap. Kumpulkan stok, masak daging, tunggu malam.`;
}
