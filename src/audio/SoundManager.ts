import { SoundCue } from '../core/types';

const CUE_FILES: Record<SoundCue, string> = {
  shoot: '/sfx/shoot.wav',
  reload: '/sfx/reload.wav',
  hit: '/sfx/hit.wav',
  lightning: '/sfx/lightning.wav',
  explosion: '/sfx/explosion.wav',
  xp_pickup: '/sfx/xp_pickup.wav',
  slash: '/sfx/slash.wav',
  skill: '/sfx/skill.wav',
};

const CUE_COOLDOWN_MS: Record<SoundCue, number> = {
  shoot: 45,
  reload: 120,
  hit: 35,
  lightning: 65,
  explosion: 90,
  xp_pickup: 30,
  slash: 55,
  skill: 150,
};

const CUE_GAIN: Record<SoundCue, number> = {
  shoot: 0.34,
  reload: 0.55,
  hit: 0.25,
  lightning: 0.42,
  explosion: 0.55,
  xp_pickup: 0.28,
  slash: 0.42,
  skill: 0.55,
};

export class SoundManager {
  private ctx: AudioContext | null = null;
  private buffers: Partial<Record<SoundCue, AudioBuffer>> = {};
  private lastPlayedMs: Partial<Record<SoundCue, number>> = {};
  public muted = false;

  public async init(): Promise<void> {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();

    const entries = Object.entries(CUE_FILES) as [SoundCue, string][];
    await Promise.all(
      entries.map(async ([cue, url]) => {
        try {
          const resp = await fetch(url);
          const arr = await resp.arrayBuffer();
          if (this.ctx) {
            this.buffers[cue] = await this.ctx.decodeAudioData(arr);
          }
        } catch (err) {
          console.warn(`Failed to load SFX ${url}:`, err);
        }
      })
    );
  }

  public unlock(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public play(cue: SoundCue): void {
    if (this.muted || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = performance.now();
    const last = this.lastPlayedMs[cue] ?? 0;
    if (now - last < CUE_COOLDOWN_MS[cue]) return;
    this.lastPlayedMs[cue] = now;

    const buffer = this.buffers[cue];
    if (!buffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = 0.92 + Math.random() * 0.2;

    const gain = this.ctx.createGain();
    gain.gain.value = CUE_GAIN[cue];

    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }
}
