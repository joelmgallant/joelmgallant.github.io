// Wires the ball to the playground: sizes the canvas to the arena, turns pointer
// presses into nudges, and runs the animation loop while the ball is loose.
import * as physics from './physics.mjs';
import * as render from './render.mjs';
import { scanObstacles } from './obstacles.mjs';
import { createStats } from './stats.mjs';

const NUDGE_GRACE_MS = 500;       // after a nudge, ignore the home zone briefly
const RESIZE_DEBOUNCE_MS = 150;
const CELEBRATION_COLOR = '#FF00FF';

function start() {
  const arena = document.querySelector('[data-ball-arena]');
  const canvas = document.getElementById('ball-canvas');
  if (!arena || !canvas) return;

  const ctx = canvas.getContext('2d');
  const ball = physics.createBall();
  const particles = [];
  const stats = createStats({
    nudgeEl: document.getElementById('ball-nudge-count'),
    returnEl: document.getElementById('ball-return-count'),
  });

  let obstacles = [];
  let rest = { x: 0, y: 0 };
  let running = false;
  let homing = false;
  let docked = false;
  let lastNudgeAt = 0;
  let suppressNextClick = false;    // a press that nudged the ball should not follow a link

  function measure() {
    canvas.width = arena.offsetWidth;
    canvas.height = arena.offsetHeight;
    obstacles = scanObstacles(arena);
    rest = physics.restPosition(canvas.width, ball);
  }

  function drawResting() {
    ball.x = rest.x;
    ball.y = rest.y;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    render.drawSocket(ctx, rest, ball);
    render.drawBall(ctx, ball, 0);
  }

  function sparkImpacts(impacts) {
    for (const impact of impacts) {
      render.spawnImpactParticles(particles, impact.x, impact.y, impact.angle, impact.count, ball.color);
    }
  }

  function celebrateDocking() {
    homing = false;
    docked = true;
    stats.recordReturn();
    render.spawnParticles(particles, rest.x, rest.y, ball.color, 24);
    render.spawnParticles(particles, rest.x, rest.y, CELEBRATION_COLOR, 24);
  }

  function advance() {
    physics.decaySquash(ball);
    const intensity = physics.squashIntensity(ball);
    physics.relaxSpeed(ball);
    physics.move(ball);
    sparkImpacts(physics.collideWalls(ball, canvas.width, canvas.height, intensity));

    const inGrace = Date.now() - lastNudgeAt < NUDGE_GRACE_MS;
    if (!homing && !inGrace && physics.inHomeZone(ball, canvas.width)) homing = true;

    if (homing) {
      if (physics.stepHoming(ball, rest)) celebrateDocking();
      return;
    }
    physics.updatePhasing(ball, obstacles);
    if (!ball.phasing) sparkImpacts(physics.collideRects(ball, obstacles, intensity));
  }

  function frame() {
    if (!docked) advance();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    render.drawSocket(ctx, rest, ball);
    render.drawParticles(ctx, particles);
    render.drawBall(ctx, ball, docked ? 0 : physics.phaseBlend(ball));

    if (docked && particles.length === 0) {
      running = false;
      docked = false;
      return;
    }
    requestAnimationFrame(frame);
  }

  function onPointerDown(event) {
    suppressNextClick = false;
    if (event.button !== 0) return;

    const arenaBox = arena.getBoundingClientRect();
    const wasResting = !running || docked;
    const result = physics.nudge(ball, event.clientX - arenaBox.left, event.clientY - arenaBox.top);
    if (!result) return;

    suppressNextClick = true;
    lastNudgeAt = Date.now();
    homing = false;
    docked = false;
    stats.recordNudge({ ...result, wasResting });

    const sparkCount = 8 + Math.floor(result.force);
    const ballColor = render.lerpColor(ball.color, render.PHASE_COLOR, physics.phaseBlend(ball));
    render.spawnParticles(particles, ball.x, ball.y, ballColor, Math.ceil(sparkCount / 2));
    render.spawnParticles(particles, ball.x, ball.y, CELEBRATION_COLOR, Math.floor(sparkCount / 2));

    if (!running) {
      running = true;
      obstacles = scanObstacles(arena);
      requestAnimationFrame(frame);
    }
  }

  function suppressLinkAfterNudge(event) {
    // Keyboard clicks report detail 0 and never follow a nudging press.
    if (!suppressNextClick || event.detail === 0) return;
    suppressNextClick = false;
    if (event.target.closest('a')) event.preventDefault();
  }

  function onResize() {
    measure();
    if (!running) drawResting();
  }

  measure();
  drawResting();
  stats.load();

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(onResize, RESIZE_DEBOUNCE_MS);
  });
  window.addEventListener('load', onResize);

  // Reduced motion: the ball is drawn docked and the counters show, but it cannot be set loose.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  arena.addEventListener('pointerdown', onPointerDown);
  arena.addEventListener('click', suppressLinkAfterNudge, true);
  arena.addEventListener('pointercancel', () => { suppressNextClick = false; });
  document.addEventListener('keydown', (event) => {
    const plainH = event.key === 'h' && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (plainH && running && !docked) homing = true;
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
