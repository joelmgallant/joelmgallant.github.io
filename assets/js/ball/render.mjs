// Canvas drawing for the ball, its dock socket, and particles.

export const PHASE_COLOR = '#FFD700';

export function lerpColor(from, to, amount) {
  const channel = (hex, start) => parseInt(hex.slice(start, start + 2), 16);
  const mix = (start) => Math.round(channel(from, start) + (channel(to, start) - channel(from, start)) * amount);
  return `rgb(${mix(1)},${mix(3)},${mix(5)})`;
}

export function spawnParticles(particles, x, y, color, count) {
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.5 + Math.random() * 2;
    particles.push({
      x, y, color,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      decay: 0.015 + Math.random() * 0.02,
      radius: 1.5 + Math.random() * 2.5,
    });
  }
}

// Sparks along the surface the ball hit: perpendicular to the collision normal.
export function spawnImpactParticles(particles, x, y, normalAngle, count, color) {
  const tangent = normalAngle + Math.PI / 2;
  for (let index = 0; index < count; index += 1) {
    const angle = tangent + (Math.random() - 0.5) * 1.2;
    const direction = Math.random() < 0.5 ? 1 : -1;
    const speed = 0.3 + Math.random() * 1.2;
    particles.push({
      x, y, color,
      vx: Math.cos(angle) * speed * direction,
      vy: Math.sin(angle) * speed * direction,
      life: 1,
      decay: 0.03 + Math.random() * 0.03,
      radius: 1 + Math.random() * 1.5,
    });
  }
}

export function drawParticles(ctx, particles) {
  for (let index = particles.length - 1; index >= 0; index -= 1) {
    const particle = particles[index];
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.vx *= 0.98;
    particle.vy *= 0.98;
    particle.life -= particle.decay;
    if (particle.life <= 0) {
      particles.splice(index, 1);
      continue;
    }
    ctx.globalAlpha = Math.min(particle.life * 1.2, 1);
    ctx.shadowColor = particle.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.radius * particle.life, 0, Math.PI * 2);
    ctx.fillStyle = particle.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

// blend: 0 at resting speed (pink) to 1 at phasing speed (gold).
export function drawBall(ctx, ball, blend) {
  const activeColor = lerpColor(ball.color, PHASE_COLOR, blend);
  const fadeColor = activeColor.replace('rgb', 'rgba').replace(')', ',0)');

  // Squash along the collision normal and stretch across it, without rotating.
  const deformation = ball.squash * 0.3;
  const alongNormal = 1 - deformation;
  const acrossNormal = 1 + deformation;
  const cos = Math.cos(ball.squashAngle);
  const sin = Math.sin(ball.squashAngle);
  const scaleX = alongNormal * cos * cos + acrossNormal * sin * sin;
  const scaleY = alongNormal * sin * sin + acrossNormal * cos * cos;
  const skew = (alongNormal - acrossNormal) * sin * cos;

  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.transform(scaleX, skew, skew, scaleY, 0, 0);
  ctx.shadowColor = activeColor;
  ctx.shadowBlur = 10;

  const body = ctx.createRadialGradient(0, 0, 0, 0, 0, ball.drawRadius);
  body.addColorStop(0, activeColor);
  body.addColorStop(0.95, activeColor);
  body.addColorStop(1, fadeColor);
  ctx.beginPath();
  ctx.arc(0, 0, ball.drawRadius, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();

  const highlightOffset = -ball.drawRadius * 0.3;
  const highlight = ctx.createRadialGradient(
    highlightOffset, highlightOffset, 0,
    highlightOffset, highlightOffset, ball.drawRadius * 0.55,
  );
  highlight.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
  highlight.addColorStop(0.5, 'rgba(255, 255, 255, 0.15)');
  highlight.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.beginPath();
  ctx.arc(0, 0, ball.drawRadius, 0, Math.PI * 2);
  ctx.fillStyle = highlight;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.restore();
}

export function drawSocket(ctx, rest, ball) {
  ctx.beginPath();
  ctx.arc(rest.x, rest.y, ball.drawRadius + 3, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(231, 60, 126, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
