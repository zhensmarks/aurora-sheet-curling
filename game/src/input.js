// Pointer and keyboard capture. Translates raw events into game intents
// and reports pointer position in canvas pixels; main.js decides what
// each intent means for the current phase (charge vs. sweep, etc.).

export function attachInput(canvas, handlers) {
  const pointer = { x: 0, y: 0, inside: false, down: false, type: 'mouse' };

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.inside = true;
    if (event.pointerType) pointer.type = event.pointerType;
  }

  canvas.addEventListener('pointermove', (event) => {
    updatePointer(event);
    handlers.onPointerMove(pointer);
  });

  canvas.addEventListener('pointerdown', (event) => {
    updatePointer(event);
    pointer.down = true;
    canvas.setPointerCapture(event.pointerId);
    handlers.onPress(pointer);
  });

  function release(event) {
    updatePointer(event);
    if (!pointer.down) return;
    pointer.down = false;
    handlers.onRelease(pointer);
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => { pointer.inside = false; });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === ' ' || key.startsWith('arrow')) event.preventDefault();
    if (event.repeat && key === ' ') return;
    handlers.onKeyDown(key, event);
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    if (key === ' ') event.preventDefault();
    handlers.onKeyUp(key, event);
  });

  return pointer;
}
