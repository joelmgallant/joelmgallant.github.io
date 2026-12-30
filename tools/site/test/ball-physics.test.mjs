import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as physics from '../../../assets/js/ball/physics.mjs';

function ballAt(x, y, vx = 0, vy = 0) {
  return Object.assign(physics.createBall(), { x, y, vx, vy });
}

test('createBall starts still, unsquashed and not phasing', () => {
  const ball = physics.createBall();
  assert.equal(physics.speedOf(ball), 0);
  assert.equal(ball.squash, 0);
  assert.equal(ball.phasing, false);
  assert.equal(ball.radius, 8);
});

test('relaxSpeed slows a fast ball and speeds up a slow one toward the default', () => {
  const fast = ballAt(0, 0, 6, 0);
  physics.relaxSpeed(fast);
  assert.ok(fast.vx < 6 && fast.vx > physics.DEFAULT_SPEED);

  const slow = ballAt(0, 0, 0.5, 0);
  physics.relaxSpeed(slow);
  assert.ok(slow.vx > 0.5 && slow.vx < physics.DEFAULT_SPEED);
});

test('relaxSpeed leaves a stationary ball stationary', () => {
  const still = ballAt(10, 10);
  physics.relaxSpeed(still);
  assert.equal(physics.speedOf(still), 0);
});

test('collideWalls clamps to the left wall, reflects, and reports one impact', () => {
  const ball = ballAt(3, 50, -2, 0);
  const impacts = physics.collideWalls(ball, 200, 100, 0.5);
  assert.equal(ball.x, ball.radius);
  assert.equal(ball.vx, 2);
  assert.equal(ball.squash, 0.5);
  assert.equal(impacts.length, 1);
  assert.deepEqual(impacts[0], { x: ball.radius, y: 50, angle: 0, count: 4 });
});

test('collideWalls reflects off the bottom wall', () => {
  const ball = ballAt(50, 98, 0, 3);
  physics.collideWalls(ball, 200, 100, 0.2);
  assert.equal(ball.y, 100 - ball.radius);
  assert.equal(ball.vy, -3);
});

test('collideWalls reports nothing when the ball is clear of every wall', () => {
  assert.deepEqual(physics.collideWalls(ballAt(100, 50, 1, 1), 200, 100, 0.3), []);
});

test('collideRects bounces a ball approaching a rect from the left', () => {
  const rect = { left: 100, top: 0, right: 200, bottom: 100 };
  const ball = ballAt(95, 50, 2, 0);
  const impacts = physics.collideRects(ball, [rect], 0.4);
  assert.ok(ball.vx < 0, 'velocity reversed');
  assert.ok(ball.x < 95, 'pushed back out');
  assert.equal(impacts.length, 1);
});

test('collideRects bounces a ball landing on top of a rect', () => {
  const rect = { left: 0, top: 100, right: 200, bottom: 150 };
  const ball = ballAt(100, 95, 0, 2);
  physics.collideRects(ball, [rect], 0.4);
  assert.ok(ball.vy < 0);
});

test('collideRects ignores rects the ball does not touch', () => {
  const ball = ballAt(10, 10, 1, 1);
  assert.deepEqual(physics.collideRects(ball, [{ left: 100, top: 100, right: 200, bottom: 200 }], 0.4), []);
  assert.equal(ball.vx, 1);
});

test('updatePhasing turns on at speed and stays on until clear of obstacles', () => {
  const rect = { left: 0, top: 0, right: 100, bottom: 100 };
  const ball = ballAt(50, 50, physics.PHASE_THRESHOLD + 1, 0);
  physics.updatePhasing(ball, [rect]);
  assert.equal(ball.phasing, true);

  ball.vx = physics.DEFAULT_SPEED;
  physics.updatePhasing(ball, [rect]);
  assert.equal(ball.phasing, true, 'still inside the rect');

  ball.x = 300;
  physics.updatePhasing(ball, [rect]);
  assert.equal(ball.phasing, false);
});

test('phaseBlend runs from 0 at default speed to 1 at the phase threshold', () => {
  assert.equal(physics.phaseBlend(ballAt(0, 0, physics.DEFAULT_SPEED, 0)), 0);
  assert.equal(physics.phaseBlend(ballAt(0, 0, physics.PHASE_THRESHOLD, 0)), 1);
  const middle = physics.phaseBlend(ballAt(0, 0, (physics.DEFAULT_SPEED + physics.PHASE_THRESHOLD) / 2, 0));
  assert.ok(middle > 0.4 && middle < 0.6);
});

test('restPosition is the upper-right corner inset by the draw radius plus 20', () => {
  const ball = physics.createBall();
  assert.deepEqual(physics.restPosition(400, ball), { x: 400 - 14 - 20, y: 14 + 20 });
});

test('inHomeZone is true only near the upper-right corner', () => {
  assert.equal(physics.inHomeZone(ballAt(380, 30), 400), true);
  assert.equal(physics.inHomeZone(ballAt(200, 30), 400), false);
  assert.equal(physics.inHomeZone(ballAt(380, 200), 400), false);
});

test('stepHoming brings the ball to rest at the dock and reports docking', () => {
  const ball = ballAt(330, 70, 1, -1);
  const rest = physics.restPosition(400, ball);
  let docked = false;
  for (let frame = 0; frame < 600 && !docked; frame += 1) {
    docked = physics.stepHoming(ball, rest);
  }
  assert.equal(docked, true);
  assert.deepEqual({ x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy }, { x: rest.x, y: rest.y, vx: 0, vy: 0 });
});

test('nudge launches the ball away from a nearby point, harder when closer', () => {
  const near = ballAt(100, 100);
  const nearResult = physics.nudge(near, 95, 100);
  assert.ok(near.vx > 0 && near.vy === 0, 'pushed away to the right');

  const far = ballAt(100, 100);
  const farResult = physics.nudge(far, 65, 100);
  assert.ok(nearResult.force > farResult.force);
  assert.equal(nearResult.distance, 5);
});

test('nudge does nothing beyond five radii or exactly on the centre', () => {
  const ball = ballAt(100, 100);
  assert.equal(physics.nudge(ball, 100 + ball.radius * 5, 100), null);
  assert.equal(physics.nudge(ball, 100, 100), null);
  assert.equal(physics.speedOf(ball), 0);
});
