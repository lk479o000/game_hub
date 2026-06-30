export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  alpha: number;
  gravity: number;
}

export class ParticleSystem {
  private particles: Particle[] = [];

  emit(x: number, y: number, count: number, color: string, speed = 100, size = 3, life = 0.4) {
    for (let i = 0; i < count && this.particles.length < 150; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.6);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life, maxLife: life,
        size: size * (0.5 + Math.random()),
        color, alpha: 1, gravity: 0,
      });
    }
  }

  hitSpark(x: number, y: number, color = '#ffd700') {
    this.emit(x, y, 5, color, 80, 2, 0.25);
  }

  explode(x: number, y: number, color = '#e74c3c') {
    this.emit(x, y, 15, color, 140, 4, 0.5);
  }

  pickup(x: number, y: number) {
    this.emit(x, y, 10, '#f1c40f', 60, 3, 0.5);
  }

  update(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.alpha = p.life / p.maxLife;
    }
  }

  render(ctx: CanvasRenderingContext2D) {
    this.particles.forEach((p) => {
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  clear() { this.particles = []; }
}
