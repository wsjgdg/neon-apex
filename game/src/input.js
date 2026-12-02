// Keyboard to axes, nothing more. The shot mode replaces this whole object with a scripted one,
// which is why the game only ever calls drive() and never looks at a key itself.

const HELD = new Set();

const MAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ShiftLeft: 'nitro',
  ShiftRight: 'nitro',
  Space: 'nitro',
};

function onKey(event, down) {
  const action = MAP[event.code];
  if (!action) return;
  if (down) HELD.add(action);
  else HELD.delete(action);
  // Stop the page scrolling under the canvas while driving.
  if (['up', 'down', 'left', 'right'].includes(action) || event.code === 'Space') {
    event.preventDefault();
  }
}

export function attachKeyboard(target = window) {
  target.addEventListener('keydown', (event) => onKey(event, true), { passive: false });
  target.addEventListener('keyup', (event) => onKey(event, false), { passive: false });
  target.addEventListener('blur', () => HELD.clear());
}

/** The live keyboard, shaped like every other controller the game accepts. */
export function keyboard() {
  return {
    drive() {
      return {
        throttle: HELD.has('up'),
        brake: HELD.has('down'),
        steer: (HELD.has('right') ? 1 : 0) - (HELD.has('left') ? 1 : 0),
        nitro: HELD.has('nitro'),
      };
    },
  };
}

/** A controller that replays a list of frames — used by the four staged screenshots. */
export function scripted(frames) {
  let cursor = 0;
  return {
    drive() {
      const frame = frames[Math.min(cursor, frames.length - 1)] ?? { steer: 0, throttle: false, brake: false, nitro: false };
      cursor += 1;
      return frame;
    },
    get spent() {
      return cursor >= frames.length;
    },
  };
}
