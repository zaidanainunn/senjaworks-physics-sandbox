// Pointer and keyboard input: canvas coordinates in, tool calls out. The toolbar
// is drawn on the canvas, so clicks on it are hit-tested by the tools, not the DOM.

export function createInput(canvas, world, tools, audio) {
  function toLocal(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    audio.ensure();
    const { x, y } = toLocal(e);
    canvas.setPointerCapture(e.pointerId);
    tools.pointerDown(x, y);
  });
  canvas.addEventListener('pointermove', (e) => {
    const { x, y } = toLocal(e);
    tools.pointerMove(x, y);
  });
  canvas.addEventListener('pointerup', (e) => {
    const { x, y } = toLocal(e);
    tools.pointerUp(x, y);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      audio.ensure();
      tools.select('play');
      return;
    }
    const key = e.key.toLowerCase();
    if (key === 'r') tools.select('reset');
    else if (key === 'g') tools.select('gravity');
    else if (key === 'w') tools.select('wind');
    else if (key === 'escape') tools.select(tools.selected);
    else {
      for (const def of tools.toolbarRects()) {
        if (def.key === key) {
          tools.select(def.id);
          break;
        }
      }
    }
    void world;
  });
}
