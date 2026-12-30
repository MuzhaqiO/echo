// Feedback that never touches the rules: star bursts, floating text pops, camera shake and vibration.
import { access } from './access';
import Phaser from 'phaser';
import { SHAKE_INTENSITY, SHAKE_MS } from '../logic/config';
import { FONT, STROKE } from './Hud';
import { SPARK_TEXTURE } from './textures';

const POP_POOL = 6;
const POP_RISE_PX = 46;
const POP_MS = 750;
const BURST_COUNT = 18;

export class Effects {
  private readonly burst: Phaser.GameObjects.Particles.ParticleEmitter;
  /** Pooled text pops, reused oldest first. */
  private readonly pops: Phaser.GameObjects.Text[] = [];
  private nextPop = 0;
  /** Start scale of burst particles, set per burst to fit the arena size. */
  private burstScale = 0.4;

  constructor(private readonly scene: Phaser.Scene) {
    // Idle at (0, 0): explode() takes screen positions.
    this.burst = scene.add
      .particles(0, 0, SPARK_TEXTURE, {
        emitting: false,
        speed: { min: 90, max: 280 },
        lifespan: { min: 450, max: 750 },
        scale: {
          onEmit: () => this.burstScale,
          onUpdate: (_particle: Phaser.GameObjects.Particles.Particle, _key: string, t: number) => this.burstScale * (1 - t),
        },
        alpha: { start: 1, end: 0 },
        rotate: { min: 0, max: 360 },
        maxAliveParticles: 80,
      })
      .setDepth(5);
    for (let i = 0; i < POP_POOL; i++) {
      this.pops.push(
        scene.add
          .text(0, 0, '', { fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: '#ffffff', stroke: STROKE, strokeThickness: 5 })
          .setOrigin(0.5)
          .setDepth(11)
          .setVisible(false),
      );
    }
  }

  /** A shower of little stars at a screen position; `scale` sizes it to the arena. */
  starBurst(x: number, y: number, scale: number): void {
    this.burstScale = scale;
    this.burst.explode(BURST_COUNT, x, y);
  }

  /** Floating text that rises and fades, such as "Quick! +1". */
  pop(text: string, x: number, y: number, color: string): void {
    const label = this.pops[this.nextPop];
    if (!label) return;
    this.nextPop = (this.nextPop + 1) % this.pops.length;
    this.scene.tweens.killTweensOf(label);
    label.setText(text).setColor(color).setPosition(x, y).setAlpha(1).setScale(0.6).setVisible(true);
    this.scene.tweens.add({ targets: label, scale: 1, duration: 140, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: label,
      y: y - POP_RISE_PX,
      alpha: 0,
      duration: POP_MS,
      ease: 'Quad.easeIn',
      onComplete: () => label.setVisible(false),
    });
  }

  shake(): void {
    if (access.reducedMotion) return;
    this.scene.cameras.main.shake(SHAKE_MS, SHAKE_INTENSITY);
  }

  /** Vibrates the phone where the browser allows it. */
  vibrate(ms: number, enabled: boolean): void {
    if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(ms);
    } catch {
      // Some browsers throw when vibration is blocked: a missing buzz is fine.
    }
  }
}
