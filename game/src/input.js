// Keyboard and mouse input: thrust keys, scan/interact, brake, pause, mute,
// restart, and click-to-navigate (click a planet or station to plot a course).
export function createInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    scanHeld: false,
    brake: false,
    mouseX: 0,
    mouseY: 0,
    clicked: false,
    clickX: 0,
    clickY: 0,
    pressedKeys: new Set(),
  };
}

const KEY_MAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyE: 'scanHeld',
  Space: 'brake',
};

export function attachInput(input, canvas, callbacks) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const field = KEY_MAP[event.code];
    if (field) {
      input[field] = true;
      event.preventDefault();
    }
    input.pressedKeys.add(event.code);
    if (callbacks.onKey) callbacks.onKey(event.code);
  });
  window.addEventListener('keyup', (event) => {
    const field = KEY_MAP[event.code];
    if (field) input[field] = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.clickX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.clickY = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.clicked = true;
    if (callbacks.onClick) callbacks.onClick(input.clickX, input.clickY);
  });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = false;
    input.scanHeld = false;
    input.brake = false;
  });
}

export function consumeClick(input) {
  const was = input.clicked;
  input.clicked = false;
  return was;
}

export function consumeKey(input, code) {
  if (!input.pressedKeys.has(code)) return false;
  input.pressedKeys.delete(code);
  return true;
}
