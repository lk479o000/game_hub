// ============================================
// 粒子系统 - M6视觉特效
// ============================================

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
  decay: number;
  gravity: number;
}

export class ParticleSystem {
  private particles: Particle[] = [];
  private maxParticles = 200;

  emit(config: {
    x: number;
    y: number;
    count: number;
    color: string;
    speed?: number;
    size?: number;
    life?: number;
    spread?: number;
    gravity?: number;
  }) {
    const {
      x, y, count, color,
      speed = 100,
      size = 3,
      life = 0.5,
      spread = Math.PI * 2,
      gravity = 0,
    } = config;

    for (let i = 0; i < count && this.particles.length < this.maxParticles; i++) {
      const angle = Math.random() * spread - spread / 2;
      const spd = speed * (0.5 + Math.random() * 0.5);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life,
        maxLife: life,
        size: size * (0.5 + Math.random() * 0.5),
        color,
        alpha: 1,
        decay: 1 / life,
        gravity,
      });
    }
  }

  // 爆炸效果
  explode(x: number, y: number, color: string, count: number = 12) {
    this.emit({ x, y, count, color, speed: 150, size: 4, life: 0.4 });
  }

  // 击中火花
  hitSpark(x: number, y: number, color: string = '#fff') {
    this.emit({ x, y, count: 6, color, speed: 80, size: 2, life: 0.2 });
  }

  // 死亡粒子
  deathBurst(x: number, y: number) {
    this.emit({ x, y, count: 20, color: '#e74c3c', speed: 120, size: 3, life: 0.6 });
    this.emit({ x, y, count: 10, color: '#f39c12', speed: 80, size: 2, life: 0.4 });
  }

  // 拾取效果
  pickupEffect(x: number, y: number, color: string = '#f1c40f') {
    this.emit({ x, y, count: 8, color, speed: 60, size: 2, life: 0.3, gravity: -100 });
  }

  // 冰冻效果
  freezeEffect(x: number, y: number) {
    this.emit({ x, y, count: 10, color: '#00d4ff', speed: 40, size: 3, life: 0.5, gravity: -50 });
  }

  // 毒液效果
  poisonEffect(x: number, y: number) {
    this.emit({ x, y, count: 8, color: '#9b59b6', speed: 30, size: 2, life: 0.4, gravity: 30 });
  }

  // 燃烧效果
  burnEffect(x: number, y: number) {
    this.emit({ x, y, count: 6, color: '#e74c3c', speed: 50, size: 3, life: 0.3, gravity: -80 });
  }

  // 闪电效果
  chainEffect(x1: number, y1: number, x2: number, y2: number) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.min(Math.floor(dist / 10), 8);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.emit({
        x: x1 + dx * t + (Math.random() - 0.5) * 10,
        y: y1 + dy * t + (Math.random() - 0.5) * 10,
        count: 2,
        color: '#3498db',
        speed: 20,
        size: 2,
        life: 0.15,
      });
    }
  }

  update(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.alpha = p.life / p.maxLife;
      p.vx *= 0.98;
      p.vy *= 0.98;
    }
  }

  render(ctx: CanvasRenderingContext2D) {
    this.particles.forEach(p => {
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.alpha, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  clear() {
    this.particles = [];
  }

  get count(): number {
    return this.particles.length;
  }
}
