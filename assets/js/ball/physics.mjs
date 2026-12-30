// Ball state and movement. Every function takes a plain ball object and mutates
// it; none touch the DOM, so they run under node:test as they are.

export const DEFAULT_SPEED = 1.2;
export const PHASE_THRESHOLD = DEFAULT_SPEED * 3.125;

const NUDGE_REACH_RADII = 5;
const HOME_ZONE = 90;
const REST_INSET = 20;
const WALL_IMPACT_PARTICLES = 4;
const RECT_IMPACT_PARTICLES = 3;

export function createBall() {
  return {
    x: 0, y: 0, vx: 0, vy: 0,
    radius: 8,        // collision radius
    drawRadius: 14,   // visual radius
    color: '#e73c7e',
    squash: 0,        // 0 = round, 1 = fully squashed
    squashAngle: 0,   // angle of the last collision normal
    phasing: false,   // true while moving fast enough to pass through obstacles
  };
}

export function speedOf(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function squashIntensity(ball) {
  return Math.min(speedOf(ball) / (DEFAULT_SPEED * 4), 1);
}

export function phaseBlend(ball) {
  const linear = (speedOf(ball) - DEFAULT_SPEED) / (PHASE_THRESHOLD - DEFAULT_SPEED);
  const clamped = Math.min(Math.max(linear, 0), 1);
  return clamped * clamped * (3 - 2 * clamped); // smoothstep
}

export function decaySquash(ball) {
  ball.squash *= 0.85;
  if (ball.squash < 0.01) ball.squash = 0;
}

export function relaxSpeed(ball) {
  const speed = speedOf(ball);
  if (speed > DEFAULT_SPEED) {
    ball.vx *= 0.995;
    ball.vy *= 0.995;
  } else if (speed > 0 && speed < DEFAULT_SPEED) {
    const catchUp = 1 + (DEFAULT_SPEED / speed - 1) * 0.01;
    ball.vx *= catchUp;
    ball.vy *= catchUp;
  }
}

export function move(ball) {
  ball.x += ball.vx;
  ball.y += ball.vy;
}

function squashAlong(ball, intensity, angle) {
  ball.squash = intensity;
  ball.squashAngle = angle;
}

export function collideWalls(ball, width, height, intensity) {
  const impacts = [];
  if (ball.x - ball.radius <= 0) {
    ball.x = ball.radius;
    ball.vx = Math.abs(ball.vx);
    squashAlong(ball, intensity, 0);
    impacts.push({ x: ball.radius, y: ball.y, angle: 0, count: WALL_IMPACT_PARTICLES });
  } else if (ball.x + ball.radius >= width) {
    ball.x = width - ball.radius;
    ball.vx = -Math.abs(ball.vx);
    squashAlong(ball, intensity, 0);
    impacts.push({ x: width - ball.radius, y: ball.y, angle: Math.PI, count: WALL_IMPACT_PARTICLES });
  }
  if (ball.y - ball.radius <= 0) {
    ball.y = ball.radius;
    ball.vy = Math.abs(ball.vy);
    squashAlong(ball, intensity, Math.PI / 2);
    impacts.push({ x: ball.x, y: ball.radius, angle: Math.PI / 2, count: WALL_IMPACT_PARTICLES });
  } else if (ball.y + ball.radius >= height) {
    ball.y = height - ball.radius;
    ball.vy = -Math.abs(ball.vy);
    squashAlong(ball, intensity, Math.PI / 2);
    impacts.push({ x: ball.x, y: height - ball.radius, angle: -Math.PI / 2, count: WALL_IMPACT_PARTICLES });
  }
  return impacts;
}

function closestPointOn(rect, ball) {
  return {
    x: Math.max(rect.left, Math.min(ball.x, rect.right)),
    y: Math.max(rect.top, Math.min(ball.y, rect.bottom)),
  };
}

export function collideRects(ball, rects, intensity) {
  const impacts = [];
  for (const rect of rects) {
    const closest = closestPointOn(rect, ball);
    const dx = ball.x - closest.x;
    const dy = ball.y - closest.y;
    const distance = Math.hypot(dx, dy);
    if (distance >= ball.radius || distance === 0) continue;

    const overlapX = ball.radius - Math.abs(dx);
    const overlapY = ball.radius - Math.abs(dy);
    if (overlapX < overlapY) {
      ball.vx = dx > 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
      ball.x += dx > 0 ? overlapX : -overlapX;
      squashAlong(ball, intensity, 0);
      impacts.push({ x: closest.x, y: closest.y, angle: 0, count: RECT_IMPACT_PARTICLES });
    } else {
      ball.vy = dy > 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
      ball.y += dy > 0 ? overlapY : -overlapY;
      squashAlong(ball, intensity, Math.PI / 2);
      impacts.push({ x: closest.x, y: closest.y, angle: Math.PI / 2, count: RECT_IMPACT_PARTICLES });
    }
  }
  return impacts;
}

function touchesAnyRect(ball, rects) {
  return rects.some((rect) => {
    const closest = closestPointOn(rect, ball);
    return Math.hypot(ball.x - closest.x, ball.y - closest.y) < ball.radius;
  });
}

export function updatePhasing(ball, rects) {
  if (speedOf(ball) >= PHASE_THRESHOLD) {
    ball.phasing = true;
  } else if (ball.phasing && !touchesAnyRect(ball, rects)) {
    ball.phasing = false;
  }
}

export function restPosition(width, ball) {
  return { x: width - ball.drawRadius - REST_INSET, y: ball.drawRadius + REST_INSET };
}

export function inHomeZone(ball, width) {
  return ball.x > width - HOME_ZONE && ball.y < HOME_ZONE;
}

export function stepHoming(ball, rest) {
  const startDistance = Math.hypot(ball.x - rest.x, ball.y - rest.y);
  const closeness = 1 - Math.min(startDistance / 200, 1); // 0 far away, 1 at the dock
  const reach = startDistance || 1;

  // Steer toward the dock, with drag.
  ball.vx += ((rest.x - ball.x) / reach) * 0.15;
  ball.vy += ((rest.y - ball.y) / reach) * 0.15;
  ball.vx *= 0.96;
  ball.vy *= 0.96;
  move(ball);

  // A pull that strengthens as the ball gets close, so it settles instead of orbiting.
  ball.x += (rest.x - ball.x) * closeness * 0.2;
  ball.y += (rest.y - ball.y) * closeness * 0.2;

  if (Math.hypot(ball.x - rest.x, ball.y - rest.y) >= 2) return false;
  ball.x = rest.x;
  ball.y = rest.y;
  ball.vx = 0;
  ball.vy = 0;
  return true;
}

export function nudge(ball, x, y) {
  const reach = ball.radius * NUDGE_REACH_RADII;
  const distance = Math.hypot(x - ball.x, y - ball.y);
  if (distance === 0 || distance >= reach) return null;

  const force = 3 + (1 - distance / reach) * 4;
  ball.vx = ((ball.x - x) / distance) * force;
  ball.vy = ((ball.y - y) / distance) * force;
  return { force, distance };
}
