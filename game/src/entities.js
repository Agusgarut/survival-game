// PULAU SENJA — entities: pemain (beranimasi, beralat) dan serigala (AI mengendap,
// menyerang, takut api, mundur saat dipukul). Semua angka dari config.js.
import { PLAYER, WOLF } from './config.js';

export function createPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0,
    facing: 1, // 1 kanan, -1 kiri
    moving: false,
    walkPhase: 0,
    swing: 0, // 0..1 animasi ayun alat
    swingKind: null,
    hurtFlash: 0,
    eatAnim: 0,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    warmth: PLAYER.maxWarmth,
    score: 0,
    inv: { wood: 0, stone: 0, fruit: 2, meat: 0, cooked: 0 },
    hasSpear: false,
    attackTimer: 0,
    gatherTimer: 0,
    gatherTarget: null,
    stepTimer: 0,
    dead: false,
    daysSurvived: 0,
  };
}

export function createWolf(x, y, hp) {
  const h = hp || WOLF.hp;
  return {
    x, y, vx: 0, vy: 0,
    hp: h,
    maxHp: h, // bar HP digambar dari hp/maxHp — selalu konsisten walau hp awal beda
    alpha: false, // serigala bos: lebih besar, lebih gelap, bermata merah
    showHp: false, // true = bar HP selalu terlihat (staging screenshot v4)
    blocked: false, // true = tampak tertahan pagar (staging screenshot v4)
    state: 'stalk', // stalk | approach | attack | flee | trapped | dead
    stateTimer: 1 + Math.random() * 2,
    facing: -1,
    walkPhase: Math.random() * 6,
    lunge: 0,
    hurtFlash: 0,
    attackTimer: 0,
    howled: false,
    hold: false, // staging screenshot: true = diam di tempat
    targetX: x, targetY: y,
  };
}

// Serigala ALPHA v4: HP 6, selalu tampil dengan nameplate + bar HP.
export function createAlphaWolf(x, y) {
  const w = createWolf(x, y, WOLF.alphaHp);
  w.alpha = true;
  w.showHp = true;
  return w;
}

// --- AI serigala: kebaca dari geraknya ---
// mengendap di kejauhan -> mendekat berputar -> menyerang saat dekat ->
// mundur kalau kena pukul / kalau api menyala di dekatnya.
export function updateWolf(wolf, dt, world, player, onBite) {
  if (wolf.state === 'dead' || wolf.state === 'trapped') return;
  if (wolf.hold) return; // staging: diam di tempat (untuk screenshot)
  wolf.stateTimer -= dt;
  wolf.attackTimer = Math.max(0, wolf.attackTimer - dt);
  if (wolf.hurtFlash > 0) wolf.hurtFlash -= dt * 4;

  const dx = player.x - wolf.x;
  const dy = player.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 1;
  const fire = world.campfire;
  const fireDist = fire.lit ? Math.hypot(fire.x - wolf.x, fire.y - wolf.y) : Infinity;
  const fireRadius = WOLF.fearFireRadius * (world.rain.active ? 0.6 : 1);

  // takut api: kalau api menyala dan serigala masuk radius takut -> mundur
  if (fire.lit && fireDist < fireRadius && wolf.state !== 'flee') {
    wolf.state = 'flee';
    wolf.stateTimer = 1.6 + Math.random();
  }

  let speed = 0;
  let tx = wolf.x;
  let ty = wolf.y;

  if (wolf.state === 'stalk') {
    // mengendap: bergerak melingkar di jarak stalk, sesekali melolong
    const angle = Math.atan2(dy, dx) + Math.PI / 2;
    tx = player.x + Math.cos(angle) * WOLF.stalkDistance;
    ty = player.y + Math.sin(angle) * WOLF.stalkDistance * 0.8;
    speed = WOLF.speedNight * 0.55;
    if (wolf.stateTimer <= 0) {
      wolf.state = 'approach';
      wolf.stateTimer = 2 + Math.random() * 2;
    }
    if (!wolf.howled && world.isDusk()) {
      wolf.howled = true;
      if (wolf.onHowl) wolf.onHowl();
    }
  } else if (wolf.state === 'approach') {
    tx = player.x; ty = player.y;
    speed = WOLF.speedNight;
    if (dist < WOLF.attackRange + 14) {
      wolf.state = 'attack';
      wolf.stateTimer = 0.5;
    } else if (wolf.stateTimer <= 0) {
      wolf.state = 'stalk';
      wolf.stateTimer = 1.5 + Math.random() * 2;
    }
  } else if (wolf.state === 'attack') {
    // menerjang: lunge cepat ke pemain
    wolf.lunge = Math.min(1, wolf.lunge + dt * 4);
    tx = player.x; ty = player.y;
    speed = WOLF.speedNight * 1.7;
    if (dist < WOLF.attackRange) {
      if (wolf.attackTimer <= 0) {
        wolf.attackTimer = WOLF.attackCooldown;
        onBite(WOLF.biteDamage);
      }
      wolf.state = 'approach';
      wolf.stateTimer = 0.8 + Math.random();
      wolf.lunge = 0;
    } else if (wolf.stateTimer <= 0) {
      wolf.state = 'approach';
      wolf.stateTimer = 1;
      wolf.lunge = 0;
    }
  } else if (wolf.state === 'flee') {
    // lari menjauh dari pemain (dan dari api)
    tx = wolf.x - dx; ty = wolf.y - dy;
    speed = WOLF.speedNight * 1.15;
    if (wolf.stateTimer <= 0) {
      wolf.state = 'stalk';
      wolf.stateTimer = 2 + Math.random() * 3;
    }
  }

  const mx = tx - wolf.x;
  const my = ty - wolf.y;
  const m = Math.hypot(mx, my);
  if (m > 4) {
    wolf.vx = (mx / m) * speed;
    wolf.vy = (my / m) * speed;
    wolf.facing = mx >= 0 ? 1 : -1;
    wolf.walkPhase += dt * (speed / 26);
  } else {
    wolf.vx = 0; wolf.vy = 0;
  }
  wolf.x += wolf.vx * dt;
  wolf.y += wolf.vy * dt;
  // tetap di pulau
  const ex = (wolf.x - world.cx) / world.rx;
  const ey = (wolf.y - world.cy) / world.ry;
  if (ex * ex + ey * ey > 0.95) {
    wolf.x -= wolf.vx * dt * 2;
    wolf.y -= wolf.vy * dt * 2;
  }
  // pagar kayu: serigala tidak bisa masuk ring camp — dipaksa mundur ke tepi
  if (world.fence && world.fence.built) {
    const c = world.fenceCenter();
    const r = world.fenceRadius();
    const dxf = wolf.x - c.x;
    const dyf = wolf.y - c.y;
    const df = Math.hypot(dxf, dyf) || 1;
    if (df < r - 6) {
      wolf.x = c.x + (dxf / df) * (r - 6);
      wolf.y = c.y + (dyf / df) * (r - 6);
      if (wolf.state === 'approach' || wolf.state === 'attack') {
        wolf.state = 'stalk';
        wolf.stateTimer = 2 + Math.random() * 2;
      }
    }
  }
}

export function damageWolf(wolf, dmg, fromX, fromY) {
  wolf.hp -= dmg;
  wolf.hurtFlash = 1;
  // terpental menjauh dari pemukul
  const dx = wolf.x - fromX;
  const dy = wolf.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  wolf.x += (dx / d) * 26;
  wolf.y += (dy / d) * 26;
  if (wolf.hp <= 0) {
    wolf.state = 'dead';
    return true;
  }
  wolf.state = 'flee';
  wolf.stateTimer = 1.2;
  return false;
}
