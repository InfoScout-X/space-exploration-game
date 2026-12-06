// Keyboard, mouse and touch input, in one place.
// The game reads a plain object each frame — { thrust, turn, brake,
// interact, nav } — plus edge-triggered presses the UI consumes.
export function createInput(canvas, toWorld) {
  const held = new Set();
  const input = {
    thrust: false, turn: 0, brake: false, interact: false, nav: null,
    pressed: new Set(), // edge-triggered keys, consumed by main.js
    touchSteer: null, // {x, y} in screen px while a finger steers
  };

  const KEYMAP = {
    ArrowUp: 'thrust', KeyW: 'thrust',
    ArrowDown: 'brake', KeyS: 'brake',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    KeyE: 'interact', Space: 'interact',
  };

  function refreshHeld() {
    input.thrust = held.has('thrust');
    input.brake = held.has('brake');
    input.interact = held.has('interact');
    input.turn = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const action = KEYMAP[e.code];
    if (action) {
      held.add(action);
      refreshHeld();
      e.preventDefault();
    }
    if (e.code === 'KeyP' || e.code === 'Escape') input.pressed.add('pause');
    if (e.code === 'KeyM') input.pressed.add('mute');
    if (e.code === 'KeyR') input.pressed.add('restart');
    if (e.code === 'Enter') input.pressed.add('confirm');
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) {
      held.delete(action);
      refreshHeld();
    }
  });
  window.addEventListener('blur', () => { held.clear(); refreshHeld(); });

  // Click the sky to set a nav beacon: the ship turns and flies there.
  // Clicking a planet picks its centre; clicking empty space picks the point.
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return; // touch drags to steer instead
    input.nav = toWorld(e.clientX, e.clientY);
    input.pressed.add('nav');
  });

  // Touch: drag anywhere to steer toward the finger and thrust while held.
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    input.touchSteer = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && input.touchSteer) {
      input.touchSteer = { x: e.clientX, y: e.clientY };
    }
  });
  const endTouch = () => { input.touchSteer = null; };
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);

  return input;
}

/** Merge the touch steer into a nav target, from the ship's screen position. */
export function touchNav(input, shipScreen) {
  if (!input.touchSteer) return null;
  const dx = input.touchSteer.x - shipScreen.x;
  const dy = input.touchSteer.y - shipScreen.y;
  if (Math.hypot(dx, dy) < 24) return null;
  return { x: input.touchSteer.x, y: input.touchSteer.y, screen: true };
}
