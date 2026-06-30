// ============================================
// 屏幕震动系统 - M6视觉特效
// ============================================

export class ScreenShake {
  private intensity = 0;
  private duration = 0;
  private timer = 0;
  private offsetX = 0;
  private offsetY = 0;

  shake(intensity: number, duration: number) {
    this.intensity = Math.max(this.intensity, intensity);
    this.duration = Math.max(this.duration, duration);
    this.timer = 0;
  }

  update(dt: number): { x: number; y: number } {
    if (this.timer >= this.duration) {
      this.intensity = 0;
      this.offsetX = 0;
      this.offsetY = 0;
      return { x: 0, y: 0 };
    }

    this.timer += dt;
    const progress = this.timer / this.duration;
    const currentIntensity = this.intensity * (1 - progress);

    this.offsetX = (Math.random() - 0.5) * 2 * currentIntensity;
    this.offsetY = (Math.random() - 0.5) * 2 * currentIntensity;

    return { x: this.offsetX, y: this.offsetY };
  }

  getOffset(): { x: number; y: number } {
    return { x: this.offsetX, y: this.offsetY };
  }

  reset() {
    this.intensity = 0;
    this.duration = 0;
    this.timer = 0;
    this.offsetX = 0;
    this.offsetY = 0;
  }
}
