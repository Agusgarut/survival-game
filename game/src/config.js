// PULAU SENJA — config: semua angka tuning, palet senja, dan konstanta dunia.
// Satu-satunya tempat angka-angka game tinggal, supaya tuning tidak tersebar.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2600, height: 1700 };

// Waktu: satu hari penuh 150 detik. Siang panjang, senja pendek, malam menegangkan.
export const DAY = {
  lengthSeconds: 150,
  dawnEnd: 0.08, // 0..1 fase hari: 0.00 fajar, 0.08 pagi penuh
  duskStart: 0.55, // senja mulai
  nightStart: 0.68, // malam mulai
  nightEnd: 0.97, // fajar berikutnya
  nightsToWin: 3,
};

export const PLAYER = {
  radius: 20,
  speed: 235,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  hungerDrainPerSecond: 0.55, // ~3 menit tanpa makan dari penuh
  starveDamagePerSecond: 2.2,
  // kehangatan: habis di malam & hujan, pulih di dekat api — trade-off kayu vs hangat
  warmthDrainNightPerSecond: 1.1, // semalam (~43 dtk) tanpa api: -47
  warmthDrainRainPerSecond: 0.7,
  warmthRecoverNearFirePerSecond: 5,
  warmthRefuelBonus: 8, // tambah kayu ke api langsung menghangatkan
  coldDamagePerSecond: 1.5, // kehangatan 0 -> darah berkurang
  regenNearShelterPerSecond: 1.6,
  attackRange: 62,
  attackArc: 1.35,
  attackCooldown: 0.42,
  gatherRange: 78,
  gatherTime: 0.55, // detik per ayunan
  axeDamage: 1,
  spearDamage: 2,
  spearRange: 92,
};

export const WOLF = {
  radius: 22,
  stalkDistance: 260, // jarak mengendap
  attackRange: 46,
  attackCooldown: 1.1,
  biteDamage: 12,
  hp: 3,
  // ALPHA: serigala bos v4 — lebih besar, lebih gelap, bermata merah, ber-nameplate
  alphaHp: 6,
  alphaScale: 1.35,
  speedDay: 95,
  speedNight: 165,
  fearFireRadius: 170, // serigala tidak mau masuk radius api menyala
  spawnPerNight: [2, 3, 4], // malam 1, 2, 3+
};

// Biaya crafting — pilihan yang mengorbankan satu resource demi resource lain.
export const COST = {
  shelterStage: [
    { wood: 6, stone: 0 }, // rangka
    { wood: 6, stone: 4 }, // dinding
    { wood: 4, stone: 4 }, // atap daun
  ],
  campfire: { wood: 5, stone: 3 },
  spear: { wood: 3, stone: 2 },
  trap: { wood: 4, stone: 0 },
  fence: { wood: 8, stone: 0 }, // pagar kayu: ring pasak di sekeliling camp
};

// Skor: naik saat kumpul/bangun/usir serigala/selamat semalam — win arc kebaca.
export const SCORE = {
  gather: 2, // per kumpul resource
  build: 25, // tiap bangunan selesai (shelter tahap, api, pagar)
  craft: 15, // tombak / perangkap
  cook: 10, // tiap daging dipanggang
  kill: 30, // tiap serigala dikalahkan
  night: 50, // selamat satu malam penuh
};

export const YIELD = {
  palmWood: 3, // kayu per pohon palem
  rockStone: 3,
  bushFruit: 3,
  fruitHunger: 26,
  meatHunger: 22,
  cookedMeatHunger: 55,
};

// Palet senja: hangat, terang, oranye/pink — bukan malam gelap.
export const PALETTE = {
  skyDay: ['#7ec8f2', '#bfe6f7', '#ffe9b8'],
  skyDusk: ['#ff9e5e', '#ff7e8a', '#b06ab3'],
  skyNight: ['#1d2a52', '#2c3e70', '#4a4a86'],
  seaDay: ['#2fa8a0', '#57c4b8'],
  seaDusk: ['#e0785a', '#c95f7e'],
  seaNight: ['#16243d', '#1f3355'],
  sand: '#f2d49b',
  sandWet: '#dfc084',
  grass: '#8fc25e',
  grassDry: '#c9b458',
  leaf: '#3f9e4d',
  leafDark: '#2c7a38',
  trunk: '#8a5a33',
  trunkDark: '#6e4525',
  rock: '#9aa0a8',
  rockDark: '#6f757e',
  berry: '#e2455a',
  woodPanel: '#5a3d24',
  parchment: '#fff3d6',
  ink: '#3a2a18',
  health: '#e84545',
  hunger: '#f2a541',
  warmth: '#ff7a3d',
  warmthCold: '#ff3b30',
  fire: '#ffb347',
  fireCore: '#ffe08a',
};
