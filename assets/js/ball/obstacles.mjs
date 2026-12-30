// Scans the arena's DOM and returns the rectangles the ball bounces off, in
// arena coordinates. Elements marked data-ball-solid count as one block; other
// elements contribute their borders and tight boxes around their text.

const MIN_EDGE_THICKNESS = 3; // so a thin border cannot be stepped over in one frame

export function scanObstacles(arena) {
  const arenaBox = arena.getBoundingClientRect();
  const rects = [];

  function addRect(box) {
    if (box.right - box.left <= 2 || box.bottom - box.top <= 2) return;
    rects.push({
      left: box.left - arenaBox.left,
      top: box.top - arenaBox.top,
      right: box.right - arenaBox.left,
      bottom: box.bottom - arenaBox.top,
    });
  }

  function addTextRect(element) {
    const range = document.createRange();
    range.selectNodeContents(element);
    const textBox = range.getBoundingClientRect();
    const elementBox = element.getBoundingClientRect();
    if (textBox.width > 5 && textBox.height > 5) {
      // Text width for a tight horizontal fit; element top and bottom because a
      // range can misreport the vertical position of block-level spans.
      addRect({ left: textBox.left, top: elementBox.top, right: textBox.right, bottom: elementBox.bottom });
    } else {
      addRect(elementBox);
    }
  }

  function addBorderRects(style, box) {
    const top = parseFloat(style.borderTopWidth) || 0;
    const bottom = parseFloat(style.borderBottomWidth) || 0;
    const left = parseFloat(style.borderLeftWidth) || 0;
    const right = parseFloat(style.borderRightWidth) || 0;
    if (top > 0) addRect({ ...edges(box), bottom: box.top + Math.max(top, MIN_EDGE_THICKNESS) });
    if (bottom > 0) addRect({ ...edges(box), top: box.bottom - Math.max(bottom, MIN_EDGE_THICKNESS) });
    if (left > 0) addRect({ ...edges(box), right: box.left + Math.max(left, MIN_EDGE_THICKNESS) });
    if (right > 0) addRect({ ...edges(box), left: box.right - Math.max(right, MIN_EDGE_THICKNESS) });
  }

  function edges(box) {
    return { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
  }

  function visit(element) {
    if (element.tagName === 'CANVAS') return;
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    const box = element.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;

    if (element.hasAttribute('data-ball-solid')) {
      addRect(box);
      return;
    }
    addBorderRects(style, box);
    if (element.tagName === 'IMG' || element.tagName === 'svg') {
      addRect(box);
      return;
    }
    if (element.children.length === 0) {
      if (element.textContent.trim()) addTextRect(element);
      return;
    }
    for (const child of element.children) visit(child);
  }

  for (const child of arena.children) visit(child);
  return rects;
}
