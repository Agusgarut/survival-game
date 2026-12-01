// PULAU SENJA — input: keyboard + mouse, satu sumber kebenaran untuk semua aksi.
// WASD/panah gerak, klik = kumpul/serang (sesuai konteks), E interaksi, 1-4 aksi
// cepat, Space serang, P/Esc jeda, klik apa pun = mulai dari layar judul.
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false, worldX: 0, worldY: 0 };
  const pressed = new Set(); // tombol yang baru ditekan frame ini (edge-trigger)

  function keyName(e) {
    const k = e.key.toLowerCase();
    if (k === ' ') return 'space';
    return k;
  }

  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k) || k === 'space') e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) { mouse.down = true; mouse.clicked = true; }
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  return {
    keys,
    mouse,
    pressed,
    down(...names) { return names.some((n) => keys.has(n)); },
    wasPressed(name) { return pressed.has(name); },
    // dipanggil tiap akhir frame oleh main loop
    endFrame() { pressed.clear(); mouse.clicked = false; },
  };
}
