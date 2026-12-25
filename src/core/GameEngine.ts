import classesRaw from '../data/classes.json';
import wavesRaw from '../data/waves.json';
import { EventBus } from './modifiers/EventBus';
import { ModifierRegistry } from './modifiers/ModifierRegistry';
import {
  ClassDefinition,
  ClassId,
  BossTome,
  ComputedPlayerStats,
  GameHudSnapshot,
  SoundCue,
  StatusFlag,
} from './types';
import { getWeaponMuzzlePoint } from './weaponPresentation';
import { MetaProgression } from './MetaProgression';

export const CLASSES: ClassDefinition[] = classesRaw as ClassDefinition[];

export const MAX_ENEMIES = 2000;
export const MAX_BULLETS = 1500;
export const MAX_GEMS = 1500;
export const MAX_VFX = 256;
export const MAX_DAMAGE_NUMBERS = 96;
export const MAX_ENEMY_PROJECTILES = 512;
export const RUN_DURATION_SEC = 15 * 60;
export const FINAL_BOSS_AT_SEC = 14 * 60;

export const EnemyType = {
  SWARMER: 0,
  RUSHER: 1,
  BRUTE: 2,
  BOSS_WARDEN: 3,
  RANGED: 4,
  EXPLODER: 5,
} as const;

export const VfxType = {
  SHOCKWAVE: 0,
  LIGHTNING: 1,
  SLASH: 2,
} as const;

export const BOSS_TOMES: BossTome[] = [
  { id: 'ashen_codex', name: 'Ashen Codex', aspect: 'IGNITION', description: '+18% weapon damage, strengthening every direct hit in your build.' },
  { id: 'storm_codex', name: 'Tempest Codex', aspect: 'CONDUCTION', description: '+2 lightning chain jumps and +8% attack speed for faster shock combos.' },
  { id: 'frost_heart', name: 'Glacial Testament', aspect: 'SHATTER', description: '+40% freeze duration and +25% damage against frozen enemies.' },
  { id: 'siegebreaker', name: 'Siegebreaker Folio', aspect: 'IMPACT', description: '+1 projectile pierce and +22% knockback to keep pressure through a crowd.' },
  { id: 'veil_hymn', name: 'Veil Hymn', aspect: 'MOBILITY', description: 'Signature skill cooldown is 22% shorter and movement speed is 10% higher.' },
];

export const BulletKind = {
  PROJECTILE: 0,
  MELEE_SLASH: 1,
  ORBIT_ORB: 2,
  WIND_SLASH: 3,
} as const;

interface WaveWeights {
  swarmer: number;
  rusher: number;
  brute: number;
  ranged?: number;
  exploder?: number;
}

interface WaveConfig {
  startSec: number;
  endSec: number;
  spawnInterval: number;
  batchSize: number;
  weights: WaveWeights;
}

export class GameEngine {
  public readonly eventBus = new EventBus();
  public readonly meta = new MetaProgression();
  public readonly modifiers = new ModifierRegistry();

  // Active Class
  public activeClass: ClassDefinition = CLASSES[0];

  // Player state
  public playerX = 0;
  public playerY = 0;
  public playerAimAngle = 0;
  public playerFacing = 1;
  public playerMoveX = 0;
  public playerMoveY = 0;
  public hp = 6;
  public maxHp = 6;
  public invulnTimer = 0;

  // Combat, Magazine/Stamina, & Signature Skill state
  public stats: ComputedPlayerStats;
  public ammo = 6;
  public fireCooldown = 0;
  public isReloading = false;
  public reloadTimer = 0;
  public muzzleFlashTimer = 0;
  public meleeSwingTimer = 0;
  public meleeSwingDir = 1;
  public shotCounter = 0;
  public stationaryTimer = 0;
  public isStationary = false;
  public autoAim = false;
  public freshClipTimer = 0;
  public speedBuffTimer = 0;
  public freeFlowCharges = 0;
  public skillCooldownRemaining = 0;
  public gemMagnetAllTimer = 0;
  private homingOrbRange = 0;
  private superconductProcActive = false;
  private frostShatterProcActive = false;
  private staticChargeShot = -1;

  // Progression & Run state
  public phase: 'menu' | 'playing' | 'levelup' | 'bossreward' | 'codex' | 'gameover' | 'victory' = 'menu';
  public elapsedSec = 0;
  public endReason: 'death' | 'time' | null = null;
  public finalBossSpawned = false;
  public finalBossDefeated = false;
  public bossTomeId: string | null = null;
  public bossTomeChoices: BossTome[] = [];
  private pendingBossTome = false;
  private hitStopTimer = 0;
  public xp = 0;
  public level = 1;
  public kills = 0;
  public runSouls = 0;
  private runRewardsBanked = false;
  public rerollsLeft = 3;
  public banishesLeft = 2;
  public cameraTrauma = 0;

  private waveSpawnTimer = 0;
  private nextBossSec = 60;
  private waves: WaveConfig[] = wavesRaw as WaveConfig[];

  // Enemy SoA Pools
  public enemyCount = 0;
  public readonly enemyX = new Float32Array(MAX_ENEMIES);
  public readonly enemyY = new Float32Array(MAX_ENEMIES);
  public readonly enemyVx = new Float32Array(MAX_ENEMIES);
  public readonly enemyVy = new Float32Array(MAX_ENEMIES);
  public readonly enemyHp = new Float32Array(MAX_ENEMIES);
  public readonly enemyMaxHp = new Float32Array(MAX_ENEMIES);
  public readonly enemyRadius = new Float32Array(MAX_ENEMIES);
  public readonly enemySpeed = new Float32Array(MAX_ENEMIES);
  public readonly enemyFlash = new Float32Array(MAX_ENEMIES);
  public readonly enemyStatus = new Uint8Array(MAX_ENEMIES);
  public readonly enemyBurnTimer = new Float32Array(MAX_ENEMIES);
  public readonly enemyBurnDps = new Float32Array(MAX_ENEMIES);
  public readonly enemyShockTimer = new Float32Array(MAX_ENEMIES);
  public readonly enemyFreezeTimer = new Float32Array(MAX_ENEMIES);
  public readonly enemyAnimPhase = new Float32Array(MAX_ENEMIES);
  public readonly enemyType = new Uint8Array(MAX_ENEMIES);
  public readonly enemyIsFinalBoss = new Uint8Array(MAX_ENEMIES);
  private readonly enemyDamageNumberCooldown = new Float32Array(MAX_ENEMIES);
  private readonly enemyAttackTimer = new Float32Array(MAX_ENEMIES);

  // Bullet / Melee Hitbox SoA Pools
  public bulletCount = 0;
  public readonly bulletX = new Float32Array(MAX_BULLETS);
  public readonly bulletY = new Float32Array(MAX_BULLETS);
  public readonly bulletVx = new Float32Array(MAX_BULLETS);
  public readonly bulletVy = new Float32Array(MAX_BULLETS);
  public readonly bulletDamage = new Float32Array(MAX_BULLETS);
  public readonly bulletRadius = new Float32Array(MAX_BULLETS);
  public readonly bulletLife = new Float32Array(MAX_BULLETS);
  public readonly bulletPierce = new Int16Array(MAX_BULLETS);
  public readonly bulletIsChild = new Uint8Array(MAX_BULLETS);
  public readonly bulletFlags = new Uint8Array(MAX_BULLETS);
  public readonly bulletLastHit = new Int32Array(MAX_BULLETS);
  public readonly bulletKind = new Uint8Array(MAX_BULLETS);
  public readonly bulletOrbitAngle = new Float32Array(MAX_BULLETS);
  private readonly bulletHitSets: Set<number>[] = Array.from(
    { length: MAX_BULLETS },
    () => new Set<number>()
  );

  // XP Gem SoA Pools
  public gemCount = 0;
  public readonly gemX = new Float32Array(MAX_GEMS);
  public readonly gemY = new Float32Array(MAX_GEMS);
  public readonly gemValue = new Float32Array(MAX_GEMS);
  public readonly gemIsLarge = new Uint8Array(MAX_GEMS);
  public readonly gemAnimPhase = new Float32Array(MAX_GEMS);

  // VFX SoA Pools
  public vfxCount = 0;
  public readonly vfxX = new Float32Array(MAX_VFX);
  public readonly vfxY = new Float32Array(MAX_VFX);
  public readonly vfxAngle = new Float32Array(MAX_VFX);
  public readonly vfxScale = new Float32Array(MAX_VFX);
  public readonly vfxTimer = new Float32Array(MAX_VFX);
  public readonly vfxDuration = new Float32Array(MAX_VFX);
  public readonly vfxType = new Uint8Array(MAX_VFX);
  public readonly vfxR = new Float32Array(MAX_VFX);
  public readonly vfxG = new Float32Array(MAX_VFX);
  public readonly vfxB = new Float32Array(MAX_VFX);

  // Floating damage number ring buffer
  public readonly damageNumberX = new Float32Array(MAX_DAMAGE_NUMBERS);
  public readonly damageNumberY = new Float32Array(MAX_DAMAGE_NUMBERS);
  public readonly damageNumberValue = new Float32Array(MAX_DAMAGE_NUMBERS);
  public readonly damageNumberAge = new Float32Array(MAX_DAMAGE_NUMBERS);
  public readonly damageNumberDuration = new Float32Array(MAX_DAMAGE_NUMBERS);
  public readonly damageNumberIsBoss = new Uint8Array(MAX_DAMAGE_NUMBERS);
  private nextDamageNumber = 0;

  // Enemy projectile SoA pool
  public enemyProjectileCount = 0;
  public readonly enemyProjectileX = new Float32Array(MAX_ENEMY_PROJECTILES);
  public readonly enemyProjectileY = new Float32Array(MAX_ENEMY_PROJECTILES);
  public readonly enemyProjectileVx = new Float32Array(MAX_ENEMY_PROJECTILES);
  public readonly enemyProjectileVy = new Float32Array(MAX_ENEMY_PROJECTILES);
  public readonly enemyProjectileLife = new Float32Array(MAX_ENEMY_PROJECTILES);

  // Shrine channel objective
  public shrineVisible = false;
  public shrineX = 0;
  public shrineY = 0;
  public shrineChannelProgress = 0;
  public shrineBuffTimer = 0;
  private nextShrineSec = 150;

  // Spatial Hash Grid (128x128 buckets of 2.0m covering 256m x 256m)
  private readonly gridHeads = new Int32Array(128 * 128);
  private readonly gridNext = new Int32Array(MAX_ENEMIES);

  // Callbacks to audio / UI
  public onSound?: (cue: SoundCue) => void;
  public onHudDirty?: () => void;
  private hudSyncAccum = 0;

  constructor() {
    this.stats = this.computeRunStats();
    this.registerModifierActions();
    this.setupDemoBackdrop();
  }

  private computeRunStats(): ComputedPlayerStats {
    const stats = this.modifiers.computeStats(this.activeClass);
    switch (this.bossTomeId) {
      case 'ashen_codex':
        stats.baseDamage *= 1.18;
        break;
      case 'storm_codex':
        stats.lightningJumps += 2;
        stats.fireRate *= 1.08;
        break;
      case 'frost_heart':
        stats.freezeDurationMult += 0.4;
        stats.bonusVsFreezeMult += 0.25;
        break;
      case 'siegebreaker':
        stats.pierceCount += 1;
        stats.knockback *= 1.22;
        break;
      case 'veil_hymn':
        stats.skillCooldownMult *= 0.78;
        stats.moveSpeed *= 1.1;
        break;
    }
    for (const rune of this.meta.getEquippedRunes()) {
      const effect = rune.effect;
      if (effect.damageMult) stats.baseDamage *= effect.damageMult;
      if (effect.fireRateMult) stats.fireRate *= effect.fireRateMult;
      if (effect.moveSpeedMult) stats.moveSpeed *= effect.moveSpeedMult;
      if (effect.pierceAdd) stats.pierceCount += effect.pierceAdd;
      if (effect.freezeDurationAdd) stats.freezeDurationMult += effect.freezeDurationAdd;
      if (effect.burnDamageMult) stats.burnDamageMult *= effect.burnDamageMult;
      if (effect.skillCooldownMult) stats.skillCooldownMult *= effect.skillCooldownMult;
    }
    return stats;
  }

  private getRunMaxHp(): number {
    const bonus = this.meta.getEquippedRunes().reduce((total, rune) => total + (rune.effect.maxHpAdd ?? 0), 0);
    return this.activeClass.baseStats.maxHp + bonus;
  }

  private bankRunRewards(): void {
    if (this.runRewardsBanked) return;
    this.meta.recordRun(this.runSouls, this.kills, this.elapsedSec);
    this.runRewardsBanked = true;
  }

  private setupDemoBackdrop(): void {
    this.playerX = 0;
    this.playerY = 0;
    this.enemyCount = 0;
    this.bulletCount = 0;
    this.gemCount = 0;
    this.vfxCount = 0;
    this.spawnWaveBatch(10, { swarmer: 0.7, rusher: 0.3, brute: 0 });
  }

  public unlockPreRunRune(id: string): boolean {
    const unlocked = this.meta.unlockRune(id);
    if (unlocked) this.onHudDirty?.();
    return unlocked;
  }

  public togglePreRunRune(id: string): boolean {
    const changed = this.meta.toggleRune(id);
    if (changed) this.onHudDirty?.();
    return changed;
  }

  public openCodex(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'codex';
    this.onHudDirty?.();
  }

  public closeCodex(): void {
    if (this.phase !== 'codex') return;
    this.phase = 'playing';
    this.onHudDirty?.();
  }

  public selectClassPreview(classId: ClassId): void {
    const found = CLASSES.find((c) => c.id === classId);
    if (!found) return;
    this.activeClass = found;
    this.modifiers.setActiveClass(classId);
    this.stats = this.computeRunStats();
    this.hp = found.baseStats.maxHp;
    this.maxHp = found.baseStats.maxHp;
    this.ammo = found.baseStats.maxAmmo;
    this.onHudDirty?.();
  }

  public returnToMenu(): void {
    this.bankRunRewards();
    this.phase = 'menu';
    this.bossTomeId = null;
    this.bossTomeChoices = [];
    this.pendingBossTome = false;
    this.hitStopTimer = 0;
    this.damageNumberDuration.fill(0);
    this.setupDemoBackdrop();
    this.onHudDirty?.();
  }

  public startNewRun(classId?: ClassId): void {
    if (classId) {
      const found = CLASSES.find((c) => c.id === classId);
      if (found) this.activeClass = found;
    }
    this.modifiers.setActiveClass(this.activeClass.id);
    this.modifiers.reset();
    this.eventBus.clearBindings();
    this.bossTomeId = null;
    this.bossTomeChoices = [];
    this.pendingBossTome = false;
    this.hitStopTimer = 0;
    this.runSouls = 0;
    this.runRewardsBanked = false;
    this.stats = this.computeRunStats();

    this.playerX = 0;
    this.playerY = 0;
    this.playerAimAngle = 0;
    this.playerFacing = 1;
    this.maxHp = this.getRunMaxHp();
    this.hp = this.maxHp;
    this.invulnTimer = 0;

    this.ammo = this.stats.maxAmmo;
    this.fireCooldown = 0;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.muzzleFlashTimer = 0;
    this.meleeSwingTimer = 0;
    this.meleeSwingDir = 1;
    this.shotCounter = 0;
    this.staticChargeShot = -1;
    this.stationaryTimer = 0;
    this.isStationary = false;
    this.freshClipTimer = 0;
    this.speedBuffTimer = 0;
    this.freeFlowCharges = 0;
    this.skillCooldownRemaining = 0;
    this.gemMagnetAllTimer = 0;
    this.homingOrbRange = 0;

    this.phase = 'playing';
    this.elapsedSec = 0;
    this.endReason = null;
    this.finalBossSpawned = false;
    this.finalBossDefeated = false;
    this.xp = 0;
    this.level = 1;
    this.kills = 0;
    this.rerollsLeft = 3;
    this.banishesLeft = 2;
    this.cameraTrauma = 0;
    this.waveSpawnTimer = 0;
    this.nextBossSec = 60;
    this.nextShrineSec = 150;
    this.shrineVisible = false;
    this.shrineChannelProgress = 0;
    this.shrineBuffTimer = 0;

    this.enemyCount = 0;
    this.enemyProjectileCount = 0;
    this.bulletCount = 0;
    this.gemCount = 0;
    this.vfxCount = 0;
    this.damageNumberDuration.fill(0);
    this.nextDamageNumber = 0;

    // Spawn initial skirmish wave immediately
    this.spawnWaveBatch(7, { swarmer: 0.85, rusher: 0.15, brute: 0 });
    this.onHudDirty?.();
  }

  public getSkillCooldownMax(): number {
    return this.activeClass.activeCooldown * this.stats.skillCooldownMult;
  }

  public getXpToNext(): number {
    return Math.floor(14 + 8 * this.level + 1.35 * this.level * this.level);
  }

  public triggerManualReload(): void {
    if (this.phase !== 'playing' || this.isReloading || this.ammo >= this.stats.maxAmmo) {
      return;
    }
    this.startReload();
  }

  public toggleAutoAim(): void {
    this.autoAim = !this.autoAim;
    this.onHudDirty?.();
  }

  public triggerActiveSkill(): void {
    if (this.phase !== 'playing' || this.skillCooldownRemaining > 0) return;

    this.skillCooldownRemaining = this.getSkillCooldownMax();
    this.onSound?.('skill');
    const aim = this.playerAimAngle;
    const cls = this.activeClass.id;

    if (cls === 'vesper') {
      // Shrapnel Volley: 7-bolt explosive fan
      const count = 7;
      const spread = (68 * Math.PI) / 180;
      const dmg = this.stats.baseDamage * 1.0;
      const muzzle = getWeaponMuzzlePoint(
        this.playerX,
        this.playerY,
        this.playerFacing,
        aim,
        this.activeClass.id
      );
      const mx = muzzle.x;
      const my = muzzle.y;
      for (let i = 0; i < count; i++) {
        const a = aim + (i / (count - 1) - 0.5) * spread;
        this.spawnBullet(
          mx,
          my,
          a,
          20.5,
          dmg,
          1.15,
          this.stats.pierceCount + 2,
          false,
          0,
          -1,
          0.32,
          BulletKind.PROJECTILE
        );
      }
      this.muzzleFlashTimer = 0.12;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
      this.spawnVfx(VfxType.SHOCKWAVE, mx, my, 0, 2.2, 0.25, 0.35, 0.85, 1.0);
    } else if (cls === 'kaelen') {
      // Tempest Step: Dash forward with brief invulnerability & storm slash
      const hasMove = Math.hypot(this.playerMoveX, this.playerMoveY) > 0.01;
      const dashAngle = hasMove ? Math.atan2(this.playerMoveY, this.playerMoveX) : aim;
      const dashDist = 4.2;
      this.spawnVfx(VfxType.SHOCKWAVE, this.playerX, this.playerY, 0, 2.4, 0.26, 0.25, 0.9, 1.0);

      this.playerX += Math.cos(dashAngle) * dashDist;
      this.playerY += Math.sin(dashAngle) * dashDist;
      this.invulnTimer = Math.max(this.invulnTimer, 0.6);
      this.speedBuffTimer = Math.max(this.speedBuffTimer, 1.5);
      this.meleeSwingTimer = 0.2;
      this.meleeSwingDir *= -1;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.32);

      // Giant storm slash + lightning chain at destination
      const sx = this.playerX + Math.cos(aim) * 1.1;
      const sy = this.playerY + Math.sin(aim) * 1.1;
      this.spawnBullet(
        sx,
        sy,
        aim,
        6.0,
        this.stats.baseDamage * 1.35,
        0.22,
        99,
        false,
        StatusFlag.SHOCK,
        -1,
        1.85,
        BulletKind.MELEE_SLASH
      );
      this.spawnVfx(VfxType.SLASH, sx, sy, aim, 2.6, 0.22, 0.28, 0.95, 1.0);
      this.spawnVfx(VfxType.SHOCKWAVE, this.playerX, this.playerY, 0, 3.0, 0.3, 0.3, 0.95, 1.0);
      const nearest = this.findNearestEnemy(this.playerX, this.playerY, 6.5, -1);
      if (nearest !== -1) {
        this.triggerLightningChain(nearest, this.stats.baseDamage * 0.85, 2);
      }
    } else if (cls === 'thane') {
      // Seismic Rend: Heavy ground slam + 3 forward molten fissures
      this.meleeSwingTimer = 0.24;
      this.meleeSwingDir *= -1;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55);
      this.onSound?.('explosion');

      const slamX = this.playerX + Math.cos(aim) * 1.5;
      const slamY = this.playerY + Math.sin(aim) * 1.5;
      this.spawnVfx(VfxType.SHOCKWAVE, slamX, slamY, 0, 4.4, 0.38, 1.0, 0.48, 0.14);
      this.spawnVfx(VfxType.SLASH, slamX, slamY, aim, 2.8, 0.24, 1.0, 0.55, 0.18);

      const dmg = this.stats.baseDamage * 1.3;
      for (let step = 1; step <= 3; step++) {
        const fx = this.playerX + Math.cos(aim) * (step * 1.85);
        const fy = this.playerY + Math.sin(aim) * (step * 1.85);
        this.spawnVfx(VfxType.SHOCKWAVE, fx, fy, 0, 2.4, 0.32, 1.0, 0.42, 0.12);
        this.spawnBullet(
          fx,
          fy,
          aim,
          2.0,
          dmg,
          0.25,
          99,
          false,
          StatusFlag.BURN,
          -1,
          1.45,
          BulletKind.MELEE_SLASH
        );
      }
    } else if (cls === 'mirella') {
      // Abyssal Nova: Soul-fire ring + ignite + pull all XP gems
      const radius = 5.4;
      const r2 = radius * radius;
      const dmg = this.stats.baseDamage * 1.35;
      this.gemMagnetAllTimer = 2.0;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.4);
      this.spawnVfx(VfxType.SHOCKWAVE, this.playerX, this.playerY, 0, radius * 1.15, 0.42, 0.78, 0.36, 1.0);

      let i = 0;
      while (i < this.enemyCount) {
        const dx = this.enemyX[i] - this.playerX;
        const dy = this.enemyY[i] - this.playerY;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) {
          const d = Math.sqrt(d2) || 0.001;
          const countBefore = this.enemyCount;
          this.applyStatus(i, StatusFlag.BURN, 3.0, 16);
          this.damageEnemy(i, dmg, (dx / d) * 5.5, (dy / d) * 5.5);
          if (this.enemyCount < countBefore) continue;
        }
        i++;
      }
    }

    this.onHudDirty?.();
  }

  public selectBossTome(id: string): void {
    if (this.phase !== 'bossreward' || !this.pendingBossTome) return;
    const tome = this.bossTomeChoices.find((choice) => choice.id === id);
    if (!tome) return;
    this.bossTomeId = tome.id;
    this.pendingBossTome = false;
    this.bossTomeChoices = [];
    this.stats = this.computeRunStats();
    this.phase = 'playing';
    this.onHudDirty?.();
  }

  public selectModifier(id: string): void {
    if (this.phase !== 'levelup') return;
    if (this.modifiers.acquire(id, this.eventBus)) {
      const prevMaxAmmo = this.stats.maxAmmo;
      this.stats = this.computeRunStats();
      if (this.stats.maxAmmo > prevMaxAmmo) {
        this.ammo += this.stats.maxAmmo - prevMaxAmmo;
      }
      this.phase = this.pendingBossTome ? 'bossreward' : 'playing';
      this.onHudDirty?.();
    }
  }

  public rerollDraft(): void {
    if (this.phase !== 'levelup' || this.rerollsLeft <= 0) return;
    this.rerollsLeft--;
    this.onHudDirty?.();
  }

  public banishModifier(id: string): void {
    if (this.phase !== 'levelup' || this.banishesLeft <= 0) return;
    this.banishesLeft--;
    this.modifiers.banish(id);
    this.onHudDirty?.();
  }

  public getHudSnapshot(): GameHudSnapshot {
    return {
      phase: this.phase,
      classId: this.activeClass.id,
      archetype: this.activeClass.archetype,
      weaponName: this.activeClass.weaponName,
      elapsedSec: this.elapsedSec,
      runDurationSec: RUN_DURATION_SEC,
      finalBossActive: this.finalBossSpawned && !this.finalBossDefeated,
      finalBossDefeated: this.finalBossDefeated,
      endReason: this.endReason,
      bossTomeChoices: this.bossTomeChoices,
      bossTomeId: this.bossTomeId,
      meta: this.meta.getSnapshot(),
      runSouls: this.runSouls,
      hp: this.hp,
      maxHp: this.maxHp,
      xp: this.xp,
      xpToNext: this.getXpToNext(),
      level: this.level,
      kills: this.kills,
      activeEnemies: this.enemyCount,
      activeProjectiles: this.bulletCount,
      activeEnemyProjectiles: this.enemyProjectileCount,
      shrineVisible: this.shrineVisible,
      shrineChannelProgress: this.shrineChannelProgress,
      shrineBuffTimer: this.shrineBuffTimer,
      ammo: this.ammo,
      maxAmmo: this.stats.maxAmmo,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading
        ? Math.min(1, 1 - this.reloadTimer / Math.max(0.1, this.stats.reloadDuration))
        : 1,
      isStationary: this.isStationary,
      autoAim: this.autoAim,
      freshClipTimer: this.freshClipTimer,
      speedBuffTimer: this.speedBuffTimer,
      freeFlowCharges: this.freeFlowCharges,
      skillCooldownRemaining: this.skillCooldownRemaining,
      skillCooldownMax: this.getSkillCooldownMax(),
      rerollsLeft: this.rerollsLeft,
      banishesLeft: this.banishesLeft,
      draftChoices: this.phase === 'levelup' ? this.modifiers.rollDraftChoices(5) : [],
      acquiredModifiers: this.modifiers.getAcquiredModifiers(),
    };
  }

  // ---------------------------------------------------------------------------
  // Fixed-Timestep Simulation Update (dt = 1/60s)
  // ---------------------------------------------------------------------------

  public step(
    dt: number,
    moveX: number,
    moveY: number,
    aimWorldX: number,
    aimWorldY: number,
    isFiringInput: boolean
  ): void {
    if (this.phase === 'menu') {
      this.elapsedSec += dt;
      this.playerAimAngle = Math.sin(this.elapsedSec * 0.7) * 0.45;
      this.playerFacing = Math.cos(this.playerAimAngle) >= 0 ? 1 : -1;
      return;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      if (this.hitStopTimer === 0 && this.pendingBossTome && this.phase === 'playing') {
        this.phase = 'bossreward';
        this.onHudDirty?.();
      }
      return;
    }
    if (this.phase !== 'playing') return;

    this.elapsedSec = Math.min(RUN_DURATION_SEC, this.elapsedSec + dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.muzzleFlashTimer > 0) this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
    if (this.meleeSwingTimer > 0) this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt);
    if (this.freshClipTimer > 0) this.freshClipTimer = Math.max(0, this.freshClipTimer - dt);
    if (this.speedBuffTimer > 0) this.speedBuffTimer = Math.max(0, this.speedBuffTimer - dt);
    if (this.shrineBuffTimer > 0) this.shrineBuffTimer = Math.max(0, this.shrineBuffTimer - dt);
    if (this.skillCooldownRemaining > 0) {
      this.skillCooldownRemaining = Math.max(0, this.skillCooldownRemaining - dt);
    }
    if (this.gemMagnetAllTimer > 0) {
      this.gemMagnetAllTimer = Math.max(0, this.gemMagnetAllTimer - dt);
    }
    if (this.cameraTrauma > 0) this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.8);

    // 1. Player Movement & Stance Detection
    const len = Math.hypot(moveX, moveY);
    if (len > 0.001) {
      const nx = moveX / len;
      const ny = moveY / len;
      const speedMult = this.speedBuffTimer > 0 ? 1.25 : 1.0;
      this.playerX += nx * this.stats.moveSpeed * speedMult * dt;
      this.playerY += ny * this.stats.moveSpeed * speedMult * dt;
      this.playerMoveX = nx;
      this.playerMoveY = ny;
      this.stationaryTimer = 0;
      this.isStationary = false;
    } else {
      this.playerMoveX = 0;
      this.playerMoveY = 0;
      this.stationaryTimer += dt;
      this.isStationary = this.stationaryTimer >= 0.35;
    }

    // 2. Aiming (Manual Mouse vs Auto-Aim Nearest Enemy)
    if (this.autoAim) {
      const scanRange = this.activeClass.archetype === 'melee' ? 9.5 : 18.0;
      const nearestIdx = this.findNearestEnemy(this.playerX, this.playerY, scanRange, -1);
      if (nearestIdx !== -1) {
        this.playerAimAngle = Math.atan2(
          this.enemyY[nearestIdx] - this.playerY,
          this.enemyX[nearestIdx] - this.playerX
        );
      }
    } else {
      this.playerAimAngle = Math.atan2(aimWorldY - this.playerY, aimWorldX - this.playerX);
    }
    this.playerFacing = Math.cos(this.playerAimAngle) >= 0 ? 1 : -1;

    // 3. Magazine / Stamina, Reload / Recovery, & Primary Attack
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.ammo = this.stats.maxAmmo;
        this.onSound?.('reload');
        this.eventBus.emit('OnReloadEnd', {
          x: this.playerX,
          y: this.playerY,
          angle: this.playerAimAngle,
        });
      }
    } else {
      if (this.fireCooldown > 0) this.fireCooldown -= dt;
      const wantsFire = this.autoAim ? this.enemyCount > 0 : isFiringInput;
      if (wantsFire && this.fireCooldown <= 0) {
        if (this.ammo <= 0) {
          this.startReload();
        } else {
          this.fireWeapon();
        }
      }
    }

    // 4. Wave Spawner, Final Boss, and Run End
    this.updateWaves(dt);
    if (this.phase !== 'playing') return;
    this.updateShrine(dt);

    // 5. Build Spatial Grid & Move Enemies
    this.rebuildSpatialGrid();
    this.updateEnemies(dt);
    if (this.phase !== 'playing') return;
    this.updateEnemyProjectiles(dt);
    if (this.phase !== 'playing') return;

    // 6. Move Projectiles & Melee Slash Hitboxes & Resolve Collisions
    this.updateBullets(dt);

    // 7. Update XP Gems & Magnet Pickup
    this.updateGems(dt);

    // 8. Update VFX & floating damage lifetimes
    this.updateVfx(dt);
    for (let i = 0; i < MAX_DAMAGE_NUMBERS; i++) {
      if (this.damageNumberDuration[i] <= 0) continue;
      this.damageNumberAge[i] += dt;
      if (this.damageNumberAge[i] >= this.damageNumberDuration[i]) {
        this.damageNumberDuration[i] = 0;
      }
    }

    // Throttled HUD sync (~15Hz)
    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.066) {
      this.hudSyncAccum = 0;
      this.onHudDirty?.();
    }
  }

  private startReload(): void {
    this.isReloading = true;
    this.reloadTimer = this.stats.reloadDuration;
    this.eventBus.emit('OnReloadStart', {
      x: this.playerX,
      y: this.playerY,
      angle: this.playerAimAngle,
    });
  }

  private fireWeapon(): void {
    this.shotCounter++;
    const cls = this.activeClass.id;
    const isMelee = this.activeClass.archetype === 'melee';
    const wasFullAmmo = this.ammo >= this.stats.maxAmmo;

    let effectiveFireRate = this.stats.fireRate;
    if (this.isStationary) {
      effectiveFireRate *= this.stats.siegeFireRateMult;
      if (cls === 'vesper') effectiveFireRate *= 1.25; // Vesper passive: Anchored Precision
    }
    if (this.freshClipTimer > 0) effectiveFireRate *= 1.55;
    if (this.freeFlowCharges > 0) effectiveFireRate *= 1.5;
    this.fireCooldown = 1.0 / Math.max(0.5, effectiveFireRate);

    // Ammo / Stamina consumption roll
    if (this.freeFlowCharges > 0) {
      this.freeFlowCharges--;
    } else {
      const passiveFreeChance = cls === 'vesper' && this.isStationary ? 0.2 : 0;
      const freeChance = Math.min(0.85, this.stats.siegeFreeAmmoChance + passiveFreeChance);
      const consumeAmmo = !(this.isStationary && Math.random() < freeChance);
      if (consumeAmmo) {
        this.ammo = Math.max(0, this.ammo - 1);
      }
    }

    const count = Math.max(1, this.stats.projectileCount);
    const totalSpreadRad = (this.stats.spreadDeg * Math.PI) / 180;

    if (isMelee) {
      // Melee Crescent Cleave (Kaelen & Thane)
      this.meleeSwingTimer = cls === 'thane' ? 0.24 : 0.2;
      this.meleeSwingDir *= -1;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + (cls === 'thane' ? 0.14 : 0.08));
      this.onSound?.('slash');

      const reach = this.stats.projectileRadius * 0.95;
      const slashSpread = count > 1 ? Math.max(0.35, totalSpreadRad) : 0;

      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0 : i / (count - 1) - 0.5;
        const angle = this.playerAimAngle + t * slashSpread;
        const sx = this.playerX + Math.cos(angle) * reach;
        const sy = this.playerY + Math.sin(angle) * reach;

        this.spawnBullet(
          sx,
          sy,
          angle,
          this.stats.projectileSpeed,
          this.stats.baseDamage,
          this.stats.projectileLife,
          99,
          false,
          0,
          -1,
          this.stats.projectileRadius,
          BulletKind.MELEE_SLASH
        );

        if (cls === 'kaelen') {
          this.spawnVfx(
            VfxType.SLASH,
            sx,
            sy,
            angle,
            this.stats.projectileRadius * 1.45,
            0.17,
            0.25,
            0.94,
            1.0
          );
        } else {
          this.spawnVfx(
            VfxType.SLASH,
            sx,
            sy,
            angle,
            this.stats.projectileRadius * 1.45,
            0.21,
            1.0,
            0.52,
            0.16
          );
        }
      }

      // Kaelen passive: Gale Footwork — every 3rd swing zaps nearest enemy
      if (cls === 'kaelen' && this.shotCounter % 3 === 0) {
        const target = this.findNearestEnemy(
          this.playerX + Math.cos(this.playerAimAngle) * 1.4,
          this.playerY + Math.sin(this.playerAimAngle) * 1.4,
          5.5,
          -1
        );
        if (target !== -1) {
          this.triggerLightningChain(target, this.stats.baseDamage * 0.75, 1);
        }
      }

      const mx = this.playerX + Math.cos(this.playerAimAngle) * reach;
      const my = this.playerY + Math.sin(this.playerAimAngle) * reach;
      this.eventBus.emit('OnFire', {
        x: mx,
        y: my,
        angle: this.playerAimAngle,
        shotNumber: this.shotCounter,
        wasFullAmmo,
      });
    } else {
      // Ranged Projectile Fire (Vesper & Mirella)
      const muzzle = getWeaponMuzzlePoint(
        this.playerX,
        this.playerY,
        this.playerFacing,
        this.playerAimAngle,
        this.activeClass.id
      );
      const mx = muzzle.x;
      const my = muzzle.y;

      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0 : i / (count - 1) - 0.5;
        const jitter = (Math.random() - 0.5) * 0.035;
        const angle = this.playerAimAngle + t * totalSpreadRad + jitter;
        this.spawnBullet(
          mx,
          my,
          angle,
          this.stats.projectileSpeed,
          this.stats.baseDamage,
          this.stats.projectileLife,
          this.stats.pierceCount,
          false,
          0,
          -1,
          this.stats.projectileRadius,
          BulletKind.PROJECTILE
        );
      }

      this.muzzleFlashTimer = 0.06;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.08);
      this.onSound?.('shoot');

      this.eventBus.emit('OnFire', {
        x: mx,
        y: my,
        angle: this.playerAimAngle,
        shotNumber: this.shotCounter,
        wasFullAmmo,
      });
    }

    if (this.ammo === 0) {
      this.startReload();
    }
  }

  public spawnBullet(
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    life: number,
    pierce: number,
    isChild: boolean,
    elementFlags: number,
    ignoreEnemyIdx: number = -1,
    radiusOverride?: number,
    kind: number = BulletKind.PROJECTILE,
    orbitAngle: number = 0
  ): number {
    if (this.bulletCount >= MAX_BULLETS) return -1;
    const idx = this.bulletCount++;
    this.bulletX[idx] = x;
    this.bulletY[idx] = y;
    this.bulletVx[idx] = Math.cos(angle) * speed;
    this.bulletVy[idx] = Math.sin(angle) * speed;
    this.bulletDamage[idx] = damage;
    this.bulletRadius[idx] = radiusOverride ?? (isChild ? 0.16 : 0.24);
    this.bulletLife[idx] = life;
    this.bulletPierce[idx] = pierce;
    this.bulletIsChild[idx] = isChild ? 1 : 0;
    this.bulletFlags[idx] = elementFlags;
    this.bulletLastHit[idx] = ignoreEnemyIdx;
    this.bulletKind[idx] = kind;
    this.bulletOrbitAngle[idx] = orbitAngle;
    this.bulletHitSets[idx].clear();
    if (ignoreEnemyIdx >= 0) {
      this.bulletHitSets[idx].add(ignoreEnemyIdx);
    }
    return idx;
  }

  public spawnVfx(
    type: number,
    x: number,
    y: number,
    angle: number,
    scale: number,
    duration: number,
    r: number,
    g: number,
    b: number
  ): void {
    if (this.vfxCount >= MAX_VFX) return;
    const idx = this.vfxCount++;
    this.vfxType[idx] = type;
    this.vfxX[idx] = x;
    this.vfxY[idx] = y;
    this.vfxAngle[idx] = angle;
    this.vfxScale[idx] = scale;
    this.vfxTimer[idx] = 0;
    this.vfxDuration[idx] = duration;
    this.vfxR[idx] = r;
    this.vfxG[idx] = g;
    this.vfxB[idx] = b;
  }

  private updateWaves(dt: number): void {
    if (!this.finalBossSpawned && this.nextBossSec < FINAL_BOSS_AT_SEC && this.elapsedSec >= this.nextBossSec) {
      this.nextBossSec += 90;
      this.spawnEnemy(EnemyType.BOSS_WARDEN);
    }

    if (!this.finalBossSpawned && this.elapsedSec >= FINAL_BOSS_AT_SEC) {
      const finalBossIndex = this.spawnEnemy(EnemyType.BOSS_WARDEN, true);
      if (finalBossIndex >= 0) {
        this.finalBossSpawned = true;
        this.onHudDirty?.();
      }
    }

    if (this.elapsedSec >= RUN_DURATION_SEC) {
      if (this.finalBossDefeated) {
        this.phase = 'victory';
        this.endReason = null;
      } else {
        this.phase = 'gameover';
        this.endReason = 'time';
      }
      this.bankRunRewards();
      this.onHudDirty?.();
      return;
    }

    if (this.finalBossSpawned || this.elapsedSec >= FINAL_BOSS_AT_SEC) return;

    let activeWave = this.waves[this.waves.length - 1];
    for (const w of this.waves) {
      if (this.elapsedSec >= w.startSec && this.elapsedSec < w.endSec) {
        activeWave = w;
        break;
      }
    }

    this.waveSpawnTimer -= dt;
    if (this.waveSpawnTimer <= 0) {
      this.waveSpawnTimer = activeWave.spawnInterval;
      this.spawnWaveBatch(activeWave.batchSize, activeWave.weights);
    }
  }

  private updateShrine(dt: number): void {
    if (!this.shrineVisible && this.elapsedSec >= this.nextShrineSec && this.elapsedSec < FINAL_BOSS_AT_SEC) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 5.2 + Math.random() * 1.4;
      this.shrineX = this.playerX + Math.cos(angle) * distance;
      this.shrineY = this.playerY + Math.sin(angle) * distance;
      this.shrineVisible = true;
      this.shrineChannelProgress = 0;
      this.nextShrineSec += 210;
      this.onHudDirty?.();
    }
    if (!this.shrineVisible) return;

    const distanceToShrine = Math.hypot(this.playerX - this.shrineX, this.playerY - this.shrineY);
    if (distanceToShrine <= 2.1) {
      this.shrineChannelProgress = Math.min(3, this.shrineChannelProgress + dt);
    } else {
      this.shrineChannelProgress = Math.max(0, this.shrineChannelProgress - dt * 0.75);
    }

    if (this.shrineChannelProgress >= 3) {
      this.shrineVisible = false;
      this.shrineChannelProgress = 0;
      this.shrineBuffTimer = 14;
      this.speedBuffTimer = Math.max(this.speedBuffTimer, 14);
      this.hp = Math.min(this.maxHp, this.hp + 1);
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.28);
      this.spawnVfx(VfxType.SHOCKWAVE, this.shrineX, this.shrineY, 0, 2.8, 0.42, 1.0, 0.68, 0.22);
      this.onSound?.('skill');
      this.onHudDirty?.();
    }
  }

  private spawnWaveBatch(count: number, weights: WaveWeights): void {
    const swarmerEnd = weights.swarmer;
    const rusherEnd = swarmerEnd + weights.rusher;
    const bruteEnd = rusherEnd + weights.brute;
    const rangedEnd = bruteEnd + (weights.ranged ?? 0);
    for (let i = 0; i < count; i++) {
      const roll = Math.random();
      let type: number = EnemyType.EXPLODER;
      if (roll < swarmerEnd) type = EnemyType.SWARMER;
      else if (roll < rusherEnd) type = EnemyType.RUSHER;
      else if (roll < bruteEnd) type = EnemyType.BRUTE;
      else if (roll < rangedEnd) type = EnemyType.RANGED;
      this.spawnEnemy(type);
    }
  }

  public spawnEnemy(type: number, isFinalBoss: boolean = false): number {
    if (this.enemyCount >= MAX_ENEMIES) return -1;
    const idx = this.enemyCount++;
    const spawnAngle = Math.random() * Math.PI * 2;
    const spawnDist = 14.5 + Math.random() * 4.5;
    this.enemyX[idx] = this.playerX + Math.cos(spawnAngle) * spawnDist;
    this.enemyY[idx] = this.playerY + Math.sin(spawnAngle) * spawnDist;
    this.enemyVx[idx] = 0;
    this.enemyVy[idx] = 0;
    this.enemyFlash[idx] = 0;
    this.enemyStatus[idx] = StatusFlag.NONE;
    this.enemyBurnTimer[idx] = 0;
    this.enemyBurnDps[idx] = 0;
    this.enemyShockTimer[idx] = 0;
    this.enemyFreezeTimer[idx] = 0;
    this.enemyAnimPhase[idx] = Math.random() * 10;
    this.enemyType[idx] = type;
    this.enemyIsFinalBoss[idx] = isFinalBoss ? 1 : 0;
    this.enemyDamageNumberCooldown[idx] = 0;
    this.enemyAttackTimer[idx] = 1.2 + Math.random() * 1.2;

    const timeScale = 1 + this.elapsedSec / 180;
    if (type === EnemyType.SWARMER) {
      this.enemyMaxHp[idx] = 28 * timeScale;
      this.enemyRadius[idx] = 0.34;
      this.enemySpeed[idx] = 2.65;
    } else if (type === EnemyType.RUSHER) {
      this.enemyMaxHp[idx] = 22 * timeScale;
      this.enemyRadius[idx] = 0.32;
      this.enemySpeed[idx] = 4.35;
    } else if (type === EnemyType.BRUTE) {
      this.enemyMaxHp[idx] = 115 * timeScale;
      this.enemyRadius[idx] = 0.52;
      this.enemySpeed[idx] = 1.65;
    } else if (type === EnemyType.RANGED) {
      this.enemyMaxHp[idx] = 34 * timeScale;
      this.enemyRadius[idx] = 0.37;
      this.enemySpeed[idx] = 2.0;
    } else if (type === EnemyType.EXPLODER) {
      this.enemyMaxHp[idx] = 40 * timeScale;
      this.enemyRadius[idx] = 0.4;
      this.enemySpeed[idx] = 3.0;
    } else {
      // BOSS_WARDEN
      this.enemyMaxHp[idx] = 950 * timeScale;
      this.enemyRadius[idx] = 0.95;
      this.enemySpeed[idx] = 1.9;
    }
    this.enemyHp[idx] = this.enemyMaxHp[idx];
    return idx;
  }

  private spawnEnemyProjectile(x: number, y: number, angle: number): void {
    if (this.enemyProjectileCount >= MAX_ENEMY_PROJECTILES) return;
    const i = this.enemyProjectileCount++;
    const speed = 4.25;
    this.enemyProjectileX[i] = x;
    this.enemyProjectileY[i] = y;
    this.enemyProjectileVx[i] = Math.cos(angle) * speed;
    this.enemyProjectileVy[i] = Math.sin(angle) * speed;
    this.enemyProjectileLife[i] = 4.5;
  }

  private gridCellIndex(x: number, y: number): number {
    const gx = Math.max(0, Math.min(127, Math.floor((x + 128) * 0.5)));
    const gy = Math.max(0, Math.min(127, Math.floor((y + 128) * 0.5)));
    return gy * 128 + gx;
  }

  private rebuildSpatialGrid(): void {
    this.gridHeads.fill(-1);
    for (let i = 0; i < this.enemyCount; i++) {
      const cell = this.gridCellIndex(this.enemyX[i], this.enemyY[i]);
      this.gridNext[i] = this.gridHeads[cell];
      this.gridHeads[cell] = i;
    }
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemyCount - 1; i >= 0; i--) {
      this.enemyAnimPhase[i] += dt * 8.0;
      this.enemyDamageNumberCooldown[i] = Math.max(0, this.enemyDamageNumberCooldown[i] - dt);
      if (this.enemyFlash[i] > 0) {
        this.enemyFlash[i] = Math.max(0, this.enemyFlash[i] - dt * 7.5);
      }

      // Tick status effects
      if (this.enemyBurnTimer[i] > 0) {
        this.enemyBurnTimer[i] -= dt;
        this.enemyHp[i] -= this.enemyBurnDps[i] * this.stats.burnDamageMult * dt;
        if (this.enemyBurnTimer[i] <= 0) {
          this.enemyStatus[i] &= ~StatusFlag.BURN;
        }
      }
      if (this.enemyShockTimer[i] > 0) {
        this.enemyShockTimer[i] -= dt;
        if (this.enemyShockTimer[i] <= 0) {
          this.enemyStatus[i] &= ~StatusFlag.SHOCK;
        }
      }
      if (this.enemyFreezeTimer[i] > 0) {
        this.enemyFreezeTimer[i] -= dt;
        if (this.enemyFreezeTimer[i] <= 0) {
          this.enemyFreezeTimer[i] = 0;
          this.enemyStatus[i] &= ~StatusFlag.FREEZE;
        }
      }

      if (this.enemyHp[i] <= 0) {
        this.killEnemy(i);
        continue;
      }

      // Seek player + local crowd separation via spatial grid
      const ex = this.enemyX[i];
      const ey = this.enemyY[i];
      const toPx = this.playerX - ex;
      const toPy = this.playerY - ey;
      const distP = Math.hypot(toPx, toPy) || 0.001;

      let steerX = toPx / distP;
      let steerY = toPy / distP;
      if (this.enemyType[i] === EnemyType.RANGED) {
        if (distP < 6.2) {
          steerX = -toPx / distP;
          steerY = -toPy / distP;
        } else if (distP < 9.2) {
          steerX = 0;
          steerY = 0;
        }
        this.enemyAttackTimer[i] -= dt;
        if (this.enemyAttackTimer[i] <= 0) {
          if (distP < 14) {
            this.spawnEnemyProjectile(ex, ey, Math.atan2(toPy, toPx));
          }
          this.enemyAttackTimer[i] = 2.0 + Math.random() * 0.45;
        }
      }

      const gx = Math.max(1, Math.min(126, Math.floor((ex + 128) * 0.5)));
      const gy = Math.max(1, Math.min(126, Math.floor((ey + 128) * 0.5)));
      const myR = this.enemyRadius[i];

      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          let other = this.gridHeads[(gy + oy) * 128 + (gx + ox)];
          while (other !== -1) {
            if (other !== i) {
              const dx = ex - this.enemyX[other];
              const dy = ey - this.enemyY[other];
              const minSep = myR + this.enemyRadius[other];
              const d2 = dx * dx + dy * dy;
              if (d2 > 0.0001 && d2 < minSep * minSep) {
                const d = Math.sqrt(d2);
                const push = ((minSep - d) / minSep) * 1.4;
                steerX += (dx / d) * push;
                steerY += (dy / d) * push;
              }
            }
            other = this.gridNext[other];
          }
        }
      }

      const slowMult = (this.enemyStatus[i] & StatusFlag.FREEZE) !== 0 ? 0.55 : 1.0;
      const spd = this.enemySpeed[i] * slowMult;
      this.enemyVx[i] = this.enemyVx[i] * 0.85 + steerX * spd * 0.15;
      this.enemyVy[i] = this.enemyVy[i] * 0.85 + steerY * spd * 0.15;
      this.enemyX[i] += this.enemyVx[i] * dt;
      this.enemyY[i] += this.enemyVy[i] * dt;

      // Player contact damage
      const hitDist = myR + 0.36;
      if (distP < hitDist && this.damagePlayer()) return;
    }
  }

  private damagePlayer(): boolean {
    if (this.phase !== 'playing' || this.invulnTimer > 0) return false;
    this.hp = Math.max(0, this.hp - 1);
    this.invulnTimer = 0.85;
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55);
    this.onSound?.('hit');
    this.onHudDirty?.();
    if (this.hp <= 0) {
      this.phase = 'gameover';
      this.endReason = 'death';
      this.bankRunRewards();
      this.onHudDirty?.();
      return true;
    }
    return false;
  }

  private updateEnemyProjectiles(dt: number): void {
    for (let i = this.enemyProjectileCount - 1; i >= 0; i--) {
      this.enemyProjectileLife[i] -= dt;
      this.enemyProjectileX[i] += this.enemyProjectileVx[i] * dt;
      this.enemyProjectileY[i] += this.enemyProjectileVy[i] * dt;
      const dx = this.enemyProjectileX[i] - this.playerX;
      const dy = this.enemyProjectileY[i] - this.playerY;
      const hitPlayer = dx * dx + dy * dy <= 0.56 * 0.56;
      const expired = this.enemyProjectileLife[i] <= 0;
      if (hitPlayer || expired) {
        const last = this.enemyProjectileCount - 1;
        if (i !== last) {
          this.enemyProjectileX[i] = this.enemyProjectileX[last];
          this.enemyProjectileY[i] = this.enemyProjectileY[last];
          this.enemyProjectileVx[i] = this.enemyProjectileVx[last];
          this.enemyProjectileVy[i] = this.enemyProjectileVy[last];
          this.enemyProjectileLife[i] = this.enemyProjectileLife[last];
        }
        this.enemyProjectileCount--;
        if (hitPlayer && this.damagePlayer()) return;
      }
    }
  }

  private updateBullets(dt: number): void {
    for (let b = this.bulletCount - 1; b >= 0; b--) {
      this.bulletLife[b] -= dt;
      if (this.bulletLife[b] <= 0) {
        this.removeBullet(b);
        continue;
      }

      const kind = this.bulletKind[b];

      if (kind === BulletKind.ORBIT_ORB) {
        // Revolve around player
        this.bulletOrbitAngle[b] += dt * 4.8;
        const orbR = 2.15;
        const ox = this.playerX + Math.cos(this.bulletOrbitAngle[b]) * orbR;
        const oy = this.playerY + Math.sin(this.bulletOrbitAngle[b]) * orbR;
        this.bulletVx[b] = (ox - this.bulletX[b]) / Math.max(0.001, dt);
        this.bulletVy[b] = (oy - this.bulletY[b]) / Math.max(0.001, dt);
        this.bulletX[b] = ox;
        this.bulletY[b] = oy;
      } else {
        // Optional homing curve (Mirella's Seeking Wisps)
        if (
          kind === BulletKind.PROJECTILE &&
          this.homingOrbRange > 0 &&
          this.bulletIsChild[b] === 0
        ) {
          const target = this.findNearestEnemy(
            this.bulletX[b],
            this.bulletY[b],
            this.homingOrbRange,
            this.bulletLastHit[b]
          );
          if (target !== -1) {
            const spd = Math.hypot(this.bulletVx[b], this.bulletVy[b]);
            const curAng = Math.atan2(this.bulletVy[b], this.bulletVx[b]);
            const desAng = Math.atan2(
              this.enemyY[target] - this.bulletY[b],
              this.enemyX[target] - this.bulletX[b]
            );
            let diff = desAng - curAng;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const newAng = curAng + Math.max(-5.5 * dt, Math.min(5.5 * dt, diff));
            this.bulletVx[b] = Math.cos(newAng) * spd;
            this.bulletVy[b] = Math.sin(newAng) * spd;
          }
        }

        this.bulletX[b] += this.bulletVx[b] * dt;
        this.bulletY[b] += this.bulletVy[b] * dt;
      }

      const bx = this.bulletX[b];
      const by = this.bulletY[b];
      const br = this.bulletRadius[b];
      const isSweepHitbox =
        kind === BulletKind.MELEE_SLASH ||
        kind === BulletKind.WIND_SLASH ||
        kind === BulletKind.ORBIT_ORB;

      const cellSpan = Math.max(1, Math.ceil((br + 1.0) * 0.5));
      const gx = Math.max(cellSpan, Math.min(127 - cellSpan, Math.floor((bx + 128) * 0.5)));
      const gy = Math.max(cellSpan, Math.min(127 - cellSpan, Math.floor((by + 128) * 0.5)));

      const hitSet = this.bulletHitSets[b];
      let hitEnemy = -1;

      for (let oy = -cellSpan; oy <= cellSpan; oy++) {
        for (let ox = -cellSpan; ox <= cellSpan; ox++) {
          let e = this.gridHeads[(gy + oy) * 128 + (gx + ox)];
          while (e !== -1) {
            if (e !== this.bulletLastHit[b] && !hitSet.has(e) && this.enemyHp[e] > 0) {
              const dx = bx - this.enemyX[e];
              const dy = by - this.enemyY[e];
              const rSum = br + this.enemyRadius[e];
              if (dx * dx + dy * dy <= rSum * rSum) {
                hitEnemy = e;
                hitSet.add(e);

                const bAngle = Math.atan2(this.bulletVy[b], this.bulletVx[b]);
                let dmg = this.bulletDamage[b];
                if ((this.enemyStatus[e] & StatusFlag.BURN) !== 0) {
                  dmg *= this.stats.bonusVsBurnMult;
                }
                if ((this.enemyStatus[e] & StatusFlag.FREEZE) !== 0) {
                  dmg *= this.stats.bonusVsFreezeMult;
                }

                const kb = this.stats.knockback;
                const isChild = this.bulletIsChild[b] === 1;
                const exPos = this.enemyX[e];
                const eyPos = this.enemyY[e];

                // Apply intrinsic bullet element flags (e.g. Cinder Nova, Storm Volley, Seismic Rend)
                if ((this.bulletFlags[b] & StatusFlag.BURN) !== 0) {
                  this.applyStatus(e, StatusFlag.BURN, 3.0, 15);
                }
                if ((this.bulletFlags[b] & StatusFlag.SHOCK) !== 0) {
                  this.applyStatus(e, StatusFlag.SHOCK, 2.5);
                }

                this.damageEnemy(e, dmg, Math.cos(bAngle) * kb, Math.sin(bAngle) * kb);

                this.eventBus.emit('OnHit', {
                  x: exPos,
                  y: eyPos,
                  angle: bAngle,
                  damage: dmg,
                  enemyIdx: e,
                  bulletIdx: b,
                  shotNumber: this.shotCounter,
                  isChildProjectile: isChild,
                });

                if (!isSweepHitbox) {
                  break;
                }
              }
            }
            e = this.gridNext[e];
          }
          if (!isSweepHitbox && hitEnemy !== -1) break;
        }
        if (!isSweepHitbox && hitEnemy !== -1) break;
      }

      if (!isSweepHitbox && hitEnemy !== -1) {
        if (this.bulletPierce[b] > 0) {
          this.bulletPierce[b]--;
          this.bulletLastHit[b] = hitEnemy;
          if (this.stats.ricochetRange > 0) {
            const nextTarget = this.findNearestEnemy(
              this.enemyX[hitEnemy],
              this.enemyY[hitEnemy],
              this.stats.ricochetRange,
              hitEnemy
            );
            if (nextTarget !== -1) {
              const spd = Math.hypot(this.bulletVx[b], this.bulletVy[b]);
              const newAngle = Math.atan2(
                this.enemyY[nextTarget] - this.enemyY[hitEnemy],
                this.enemyX[nextTarget] - this.enemyX[hitEnemy]
              );
              this.bulletVx[b] = Math.cos(newAngle) * spd;
              this.bulletVy[b] = Math.sin(newAngle) * spd;
            }
          }
        } else {
          this.removeBullet(b);
        }
      }
    }
  }

  public damageEnemy(idx: number, amount: number, knockX: number = 0, knockY: number = 0): void {
    if (idx < 0 || idx >= this.enemyCount || this.enemyHp[idx] <= 0) return;
    if (this.enemyDamageNumberCooldown[idx] <= 0) {
      this.spawnDamageNumber(idx, Math.min(this.enemyHp[idx], amount));
      this.enemyDamageNumberCooldown[idx] = this.enemyType[idx] === EnemyType.BOSS_WARDEN ? 0.12 : 0.09;
    }
    this.enemyHp[idx] -= amount;
    this.enemyFlash[idx] = 1.0;
    const kbResist = this.enemyType[idx] === EnemyType.BOSS_WARDEN ? 0.15 : 1.0;
    this.enemyVx[idx] += knockX * kbResist;
    this.enemyVy[idx] += knockY * kbResist;

    if (this.enemyHp[idx] <= 0) {
      this.killEnemy(idx);
    }
  }

  private spawnDamageNumber(enemyIdx: number, amount: number): void {
    const i = this.nextDamageNumber;
    this.nextDamageNumber = (i + 1) % MAX_DAMAGE_NUMBERS;
    this.damageNumberX[i] = this.enemyX[enemyIdx];
    this.damageNumberY[i] = this.enemyY[enemyIdx];
    this.damageNumberValue[i] = Math.max(1, Math.round(amount));
    this.damageNumberAge[i] = 0;
    this.damageNumberDuration[i] = 0.68;
    this.damageNumberIsBoss[i] = this.enemyType[enemyIdx] === EnemyType.BOSS_WARDEN ? 1 : 0;
  }

  private rollBossTomeChoices(): BossTome[] {
    const pool = [...BOSS_TOMES];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 3);
  }

  public applyStatus(idx: number, flag: number, duration: number, dps: number = 0): void {
    if (idx < 0 || idx >= this.enemyCount || this.enemyHp[idx] <= 0) return;
    const prevFlags = this.enemyStatus[idx];
    this.enemyStatus[idx] |= flag;

    if (flag === StatusFlag.BURN) {
      this.enemyBurnTimer[idx] = Math.max(this.enemyBurnTimer[idx], duration);
      this.enemyBurnDps[idx] = Math.max(this.enemyBurnDps[idx], dps);
    } else if (flag === StatusFlag.SHOCK) {
      this.enemyShockTimer[idx] = Math.max(this.enemyShockTimer[idx], duration);
    } else if (flag === StatusFlag.FREEZE) {
      this.enemyFreezeTimer[idx] = Math.max(
        this.enemyFreezeTimer[idx],
        duration * this.stats.freezeDurationMult
      );
    }

    const addedStatus = this.enemyStatus[idx] & ~prevFlags;
    if ((addedStatus & StatusFlag.FREEZE) !== 0) {
      this.spawnVfx(VfxType.SHOCKWAVE, this.enemyX[idx], this.enemyY[idx], 0, 0.9, 0.2, 0.42, 0.95, 0.9);
    }

    const comboFlags = this.enemyStatus[idx] & (StatusFlag.BURN | StatusFlag.SHOCK | StatusFlag.FREEZE);
    if (addedStatus !== 0 && (comboFlags & (comboFlags - 1)) !== 0) {
      this.eventBus.emit('OnStatusCombo', {
        x: this.enemyX[idx],
        y: this.enemyY[idx],
        enemyIdx: idx,
        elementFlags: comboFlags,
        statusFlag: addedStatus,
      });
    }
  }

  private killEnemy(idx: number): void {
    const ex = this.enemyX[idx];
    const ey = this.enemyY[idx];
    const type = this.enemyType[idx];
    const isFinalBoss = this.enemyIsFinalBoss[idx] === 1;
    const statusAtDeath = this.enemyStatus[idx];

    this.kills++;
    this.runSouls += type === EnemyType.BOSS_WARDEN ? 12 : type === EnemyType.BRUTE ? 1 : 0.25;
    this.onSound?.('hit');

    // Thane Passive: Cinder Momentum — kills restore +1 Stamina
    if (this.activeClass.id === 'thane' && !this.isReloading && this.ammo < this.stats.maxAmmo) {
      this.ammo = Math.min(this.stats.maxAmmo, this.ammo + 1);
    }

    // Drop XP Gem
    if (this.gemCount < MAX_GEMS) {
      const g = this.gemCount++;
      this.gemX[g] = ex;
      this.gemY[g] = ey;
      const isBossOrBrute = type === EnemyType.BRUTE || type === EnemyType.BOSS_WARDEN;
      this.gemIsLarge[g] = isBossOrBrute ? 1 : 0;
      this.gemValue[g] = type === EnemyType.BOSS_WARDEN ? 45 : type === EnemyType.BRUTE ? 8 : 3;
      this.gemAnimPhase[g] = Math.random() * 6;
    }

    if (type === EnemyType.BOSS_WARDEN) {
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);
    }
    if (isFinalBoss) {
      this.finalBossDefeated = true;
      this.pendingBossTome = true;
      this.bossTomeChoices = this.rollBossTomeChoices();
      this.onHudDirty?.();
    }

    if (type === EnemyType.EXPLODER) {
      this.spawnVfx(VfxType.SHOCKWAVE, ex, ey, 0, 2.6, 0.32, 1.0, 0.34, 0.08);
    }
    if (type === EnemyType.BOSS_WARDEN) {
      this.spawnVfx(VfxType.SHOCKWAVE, ex, ey, 0, 4.5, 0.45, 0.78, 0.45, 1.0);
      this.cameraTrauma = 1.0;
      this.onSound?.('explosion');
    }

    // Swap-remove before dispatching kill hooks so chained AoE kills cannot corrupt this removal.

    const last = this.enemyCount - 1;
    if (idx !== last) {
      this.enemyX[idx] = this.enemyX[last];
      this.enemyY[idx] = this.enemyY[last];
      this.enemyVx[idx] = this.enemyVx[last];
      this.enemyVy[idx] = this.enemyVy[last];
      this.enemyHp[idx] = this.enemyHp[last];
      this.enemyMaxHp[idx] = this.enemyMaxHp[last];
      this.enemyRadius[idx] = this.enemyRadius[last];
      this.enemySpeed[idx] = this.enemySpeed[last];
      this.enemyFlash[idx] = this.enemyFlash[last];
      this.enemyStatus[idx] = this.enemyStatus[last];
      this.enemyBurnTimer[idx] = this.enemyBurnTimer[last];
      this.enemyBurnDps[idx] = this.enemyBurnDps[last];
      this.enemyShockTimer[idx] = this.enemyShockTimer[last];
      this.enemyFreezeTimer[idx] = this.enemyFreezeTimer[last];
      this.enemyAnimPhase[idx] = this.enemyAnimPhase[last];
      this.enemyType[idx] = this.enemyType[last];
      this.enemyIsFinalBoss[idx] = this.enemyIsFinalBoss[last];
      this.enemyDamageNumberCooldown[idx] = this.enemyDamageNumberCooldown[last];
      this.enemyAttackTimer[idx] = this.enemyAttackTimer[last];
    }
    this.enemyCount--;
    if (type === EnemyType.EXPLODER && Math.hypot(this.playerX - ex, this.playerY - ey) <= 2.8) {
      this.damagePlayer();
    }
    this.eventBus.emit('OnKill', {
      x: ex,
      y: ey,
      elementFlags: statusAtDeath,
    });
  }

  private removeBullet(idx: number): void {
    const last = this.bulletCount - 1;
    if (idx !== last) {
      this.bulletX[idx] = this.bulletX[last];
      this.bulletY[idx] = this.bulletY[last];
      this.bulletVx[idx] = this.bulletVx[last];
      this.bulletVy[idx] = this.bulletVy[last];
      this.bulletDamage[idx] = this.bulletDamage[last];
      this.bulletRadius[idx] = this.bulletRadius[last];
      this.bulletLife[idx] = this.bulletLife[last];
      this.bulletPierce[idx] = this.bulletPierce[last];
      this.bulletIsChild[idx] = this.bulletIsChild[last];
      this.bulletFlags[idx] = this.bulletFlags[last];
      this.bulletLastHit[idx] = this.bulletLastHit[last];
      this.bulletKind[idx] = this.bulletKind[last];
      this.bulletOrbitAngle[idx] = this.bulletOrbitAngle[last];
      const tempSet = this.bulletHitSets[idx];
      this.bulletHitSets[idx] = this.bulletHitSets[last];
      this.bulletHitSets[last] = tempSet;
    }
    this.bulletHitSets[last].clear();
    this.bulletCount--;
  }

  private updateGems(dt: number): void {
    const effectiveRadius =
      this.gemMagnetAllTimer > 0 ? 60.0 : this.stats.pickupRadius;
    const magnetR2 = effectiveRadius * effectiveRadius;
    for (let i = this.gemCount - 1; i >= 0; i--) {
      this.gemAnimPhase[i] += dt * 6;
      const dx = this.playerX - this.gemX[i];
      const dy = this.playerY - this.gemY[i];
      const d2 = dx * dx + dy * dy;

      if (d2 < magnetR2) {
        const d = Math.sqrt(d2) || 0.001;
        const pullSpeed = this.gemMagnetAllTimer > 0 ? 18.0 : 11.5;
        this.gemX[i] += (dx / d) * pullSpeed * dt;
        this.gemY[i] += (dy / d) * pullSpeed * dt;

        if (d < 0.48) {
          this.xp += this.gemValue[i];
          this.onSound?.('xp_pickup');

          const last = this.gemCount - 1;
          if (i !== last) {
            this.gemX[i] = this.gemX[last];
            this.gemY[i] = this.gemY[last];
            this.gemValue[i] = this.gemValue[last];
            this.gemIsLarge[i] = this.gemIsLarge[last];
            this.gemAnimPhase[i] = this.gemAnimPhase[last];
          }
          this.gemCount--;

          const needed = this.getXpToNext();
          if (this.xp >= needed) {
            this.xp -= needed;
            this.level++;
            const choices = this.modifiers.rollDraftChoices(5);
            if (choices.length > 0) {
              this.phase = 'levelup';
              this.onHudDirty?.();
              return;
            }
          }
        }
      }
    }
  }

  private updateVfx(dt: number): void {
    for (let i = this.vfxCount - 1; i >= 0; i--) {
      this.vfxTimer[i] += dt;
      if (this.vfxTimer[i] >= this.vfxDuration[i]) {
        const last = this.vfxCount - 1;
        if (i !== last) {
          this.vfxType[i] = this.vfxType[last];
          this.vfxX[i] = this.vfxX[last];
          this.vfxY[i] = this.vfxY[last];
          this.vfxAngle[i] = this.vfxAngle[last];
          this.vfxScale[i] = this.vfxScale[last];
          this.vfxTimer[i] = this.vfxTimer[last];
          this.vfxDuration[i] = this.vfxDuration[last];
          this.vfxR[i] = this.vfxR[last];
          this.vfxG[i] = this.vfxG[last];
          this.vfxB[i] = this.vfxB[last];
        }
        this.vfxCount--;
      }
    }
  }

  public findNearestEnemy(x: number, y: number, maxRange: number, excludeIdx: number): number {
    let bestIdx = -1;
    let bestD2 = maxRange * maxRange;
    for (let i = 0; i < this.enemyCount; i++) {
      if (i === excludeIdx || this.enemyHp[i] <= 0) continue;
      const dx = this.enemyX[i] - x;
      const dy = this.enemyY[i] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  private triggerLightningChain(
    startEnemyIdx: number,
    baseDamage: number,
    extraJumps: number
  ): void {
    let currentIdx = startEnemyIdx;
    const visited = new Set<number>([startEnemyIdx]);
    const totalTargets = 1 + extraJumps + this.stats.lightningJumps;

    for (let hop = 0; hop < totalTargets; hop++) {
      if (currentIdx < 0 || currentIdx >= this.enemyCount || this.enemyHp[currentIdx] <= 0) break;
      const tx = this.enemyX[currentIdx];
      const ty = this.enemyY[currentIdx];
      this.spawnVfx(VfxType.LIGHTNING, tx, ty + 0.65, 0, 1.35, 0.22, 0.45, 0.88, 1.0);
      this.applyStatus(currentIdx, StatusFlag.SHOCK, 2.5);
      this.damageEnemy(currentIdx, baseDamage * Math.pow(0.82, hop));

      let nextIdx = -1;
      let bestD2 = 4.2 * 4.2;
      for (let i = 0; i < this.enemyCount; i++) {
        if (visited.has(i) || this.enemyHp[i] <= 0) continue;
        const dx = this.enemyX[i] - tx;
        const dy = this.enemyY[i] - ty;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          nextIdx = i;
        }
      }
      if (nextIdx === -1) break;
      visited.add(nextIdx);
      currentIdx = nextIdx;
    }

    this.onSound?.('lightning');
  }

  private registerModifierActions(): void {
    // Ballistics: Splinter
    this.eventBus.registerAction('SPAWN_SPLINTERS', (p) => {
      if (p.isChildProjectile || p.x === undefined || p.y === undefined || p.angle === undefined)
        return;
      const count = Number(p.params.count ?? 2);
      const ratio = Number(p.params.damageRatio ?? 0.5);
      const spread = (Number(p.params.spreadDeg ?? 40) * Math.PI) / 180;
      const dmg = (p.damage ?? this.stats.baseDamage) * ratio;

      for (let i = 0; i < count; i++) {
        const offset = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread;
        this.spawnBullet(p.x, p.y, p.angle + offset, 15.0, dmg, 0.42, 0, true, 0, p.enemyIdx ?? -1);
      }
    });

    // Ballistics: Fusillade 360 Nova
    this.eventBus.registerAction('EVERY_NTH_NOVA', (p) => {
      const nth = Number(p.params.nth ?? 3);
      if (!p.shotNumber || p.shotNumber % nth !== 0 || p.x === undefined || p.y === undefined)
        return;
      const count = Number(p.params.count ?? 8);
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 0.65);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        this.spawnBullet(p.x, p.y, a, 14.5, dmg, 0.75, 0, true, 0);
      }
    });

    // Lightning: Static Charge
    this.eventBus.registerAction('NTH_SHOT_LIGHTNING', (p) => {
      if (p.isChildProjectile || p.enemyIdx === undefined) return;
      const nth = Number(p.params.nth ?? 4);
      const shotNumber = Number(p.shotNumber ?? 0);
      if (!shotNumber || shotNumber % nth !== 0 || shotNumber === this.staticChargeShot) return;
      this.staticChargeShot = shotNumber;
      this.triggerLightningChain(
        p.enemyIdx,
        this.stats.baseDamage * Number(p.params.damageRatio ?? 0.8),
        Number(p.params.jumps ?? 0)
      );
    });

    // Lightning: Thunderhead
    this.eventBus.registerAction('CHANCE_LIGHTNING_STRIKE', (p) => {
      if (p.enemyIdx === undefined) return;
      const chance = Number(p.params.chance ?? 0.25);
      if (Math.random() < chance) {
        this.triggerLightningChain(
          p.enemyIdx,
          this.stats.baseDamage * Number(p.params.damageRatio ?? 0.8),
          0
        );
      }
    });

    // Lightning: Energized Recovery
    this.eventBus.registerAction('RELOAD_LIGHTNING_SURGE', (p) => {
      this.speedBuffTimer = Number(p.params.speedBuffDuration ?? 1.8);
      const targets = Number(p.params.targets ?? 3);
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 0.75);
      const hitSet = new Set<number>();
      for (let t = 0; t < targets; t++) {
        let best = -1;
        let bestD2 = 7.5 * 7.5;
        for (let i = 0; i < this.enemyCount; i++) {
          if (hitSet.has(i) || this.enemyHp[i] <= 0) continue;
          const dx = this.enemyX[i] - this.playerX;
          const dy = this.enemyY[i] - this.playerY;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = i;
          }
        }
        if (best === -1) break;
        hitSet.add(best);
        this.triggerLightningChain(best, dmg, 0);
      }
    });

    // Fire: Ignition
    this.eventBus.registerAction('APPLY_BURN', (p) => {
      if (p.enemyIdx === undefined || p.enemyIdx >= this.enemyCount || this.enemyHp[p.enemyIdx] <= 0) return;
      if (
        p.x !== undefined &&
        p.y !== undefined &&
        Math.hypot(this.enemyX[p.enemyIdx] - p.x, this.enemyY[p.enemyIdx] - p.y) > this.enemyRadius[p.enemyIdx] + 0.1
      ) return;
      this.applyStatus(
        p.enemyIdx,
        StatusFlag.BURN,
        Number(p.params.duration ?? 3.0),
        Number(p.params.dps ?? 14)
      );
    });

    // Frost: Frostbite
    this.eventBus.registerAction('CHANCE_FREEZE', (p) => {
      if (p.enemyIdx === undefined || p.isChildProjectile || p.enemyIdx >= this.enemyCount) return;
      if (this.enemyHp[p.enemyIdx] <= 0) return;
      if (
        p.x !== undefined &&
        p.y !== undefined &&
        Math.hypot(this.enemyX[p.enemyIdx] - p.x, this.enemyY[p.enemyIdx] - p.y) > this.enemyRadius[p.enemyIdx] + 0.1
      ) return;
      if (Math.random() < Number(p.params.chance ?? 0.28)) {
        this.applyStatus(
          p.enemyIdx,
          StatusFlag.FREEZE,
          Number(p.params.duration ?? 1.1)
        );
      }
    });

    // Frost: Rime Burst
    this.eventBus.registerAction('RIME_BURST', (p) => {
      const radius = Number(p.params.radius ?? 3.0);
      const radiusSq = radius * radius;
      const duration = Number(p.params.duration ?? 1.0);
      this.spawnVfx(VfxType.SHOCKWAVE, this.playerX, this.playerY, 0, radius, 0.32, 0.48, 0.96, 0.85);
      let i = 0;
      while (i < this.enemyCount) {
        const dx = this.enemyX[i] - this.playerX;
        const dy = this.enemyY[i] - this.playerY;
        if (dx * dx + dy * dy <= radiusSq) {
          const countBefore = this.enemyCount;
          this.applyStatus(i, StatusFlag.FREEZE, duration);
          if (this.enemyCount < countBefore) continue;
        }
        i++;
      }
    });

    // Frost: Glacial Rupture
    this.eventBus.registerAction('SHATTER_FROZEN_KILL', (p) => {
      if (this.frostShatterProcActive) return;
      if (((p.elementFlags ?? 0) & StatusFlag.FREEZE) === 0 || p.x === undefined || p.y === undefined) return;
      const radius = Number(p.params.radius ?? 2.7);
      const radiusSq = radius * radius;
      const damage = this.stats.baseDamage * Number(p.params.damageRatio ?? 1.15);
      this.spawnVfx(VfxType.SHOCKWAVE, p.x, p.y, 0, radius * 1.15, 0.3, 0.42, 0.96, 0.9);
      this.frostShatterProcActive = true;
      try {
        let i = 0;
        while (i < this.enemyCount) {
          const dx = this.enemyX[i] - p.x;
          const dy = this.enemyY[i] - p.y;
          if (dx * dx + dy * dy <= radiusSq) {
            const distance = Math.hypot(dx, dy) || 1;
            const countBefore = this.enemyCount;
            this.damageEnemy(i, damage, (dx / distance) * 2.5, (dy / distance) * 2.5);
            if (this.enemyCount < countBefore) continue;
          }
          i++;
        }
      } finally {
        this.frostShatterProcActive = false;
      }
    });

    // Fire: Wildfire
    this.eventBus.registerAction('SPREAD_BURN_ON_KILL', (p) => {
      if (p.x === undefined || p.y === undefined) return;
      if (((p.elementFlags ?? 0) & StatusFlag.BURN) === 0) return;
      const r = Number(p.params.radius ?? 3.2);
      const r2 = r * r;
      const dps = Number(p.params.dps ?? 16);
      const dur = Number(p.params.duration ?? 3.0);
      this.spawnVfx(VfxType.SHOCKWAVE, p.x, p.y, 0, r * 0.9, 0.28, 1.0, 0.45, 0.12);
      let i = 0;
      while (i < this.enemyCount) {
        const dx = this.enemyX[i] - p.x;
        const dy = this.enemyY[i] - p.y;
        if (dx * dx + dy * dy <= r2) {
          const countBefore = this.enemyCount;
          this.applyStatus(i, StatusFlag.BURN, dur, dps);
          if (this.enemyCount < countBefore) continue;
        }
        i++;
      }
    });

    // Fire: Cinder Nova
    this.eventBus.registerAction('CINDER_RING', (p) => {
      const count = Number(p.params.count ?? 10);
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 0.6);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        this.spawnBullet(this.playerX, this.playerY, a, 12.5, dmg, 0.65, 0, true, StatusFlag.BURN);
      }
    });

    // Reload: Fresh Momentum
    this.eventBus.registerAction('FRESH_CLIP_BUFF', (p) => {
      this.freshClipTimer = Number(p.params.duration ?? 2.2);
    });

    // Reload: Shockwave Burst
    this.eventBus.registerAction('RELOAD_SHOCKWAVE', (p) => {
      const radius = Number(p.params.radius ?? 3.6);
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 0.8);
      const kb = Number(p.params.knockback ?? 6.0);
      const r2 = radius * radius;
      this.spawnVfx(
        VfxType.SHOCKWAVE,
        this.playerX,
        this.playerY,
        0,
        radius * 1.1,
        0.34,
        0.72,
        0.88,
        1.0
      );
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
      this.onSound?.('explosion');

      let i = 0;
      while (i < this.enemyCount) {
        const dx = this.enemyX[i] - this.playerX;
        const dy = this.enemyY[i] - this.playerY;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) {
          const d = Math.sqrt(d2) || 0.001;
          const countBefore = this.enemyCount;
          this.damageEnemy(i, dmg, (dx / d) * kb, (dy / d) * kb);
          if (this.enemyCount < countBefore) continue;
        }
        i++;
      }
    });

    // Cross-Synergy: OVERLOAD
    this.eventBus.registerAction('OVERLOAD_DETONATION', (p) => {
      if (p.statusFlag === undefined || p.x === undefined || p.y === undefined) return;
      if (p.statusFlag !== StatusFlag.BURN && p.statusFlag !== StatusFlag.SHOCK) return;
      if (((p.elementFlags ?? 0) & (StatusFlag.BURN | StatusFlag.SHOCK)) !== (StatusFlag.BURN | StatusFlag.SHOCK)) return;
      const radius = Number(p.params.radius ?? 3.4);
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 1.35);
      const r2 = radius * radius;
      this.spawnVfx(VfxType.SHOCKWAVE, p.x, p.y, 0, radius * 1.25, 0.38, 0.35, 0.92, 1.0);
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.45);
      this.onSound?.('explosion');

      let i = 0;
      while (i < this.enemyCount) {
        const dx = this.enemyX[i] - p.x;
        const dy = this.enemyY[i] - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) {
          const d = Math.sqrt(d2) || 1;
          const countBefore = this.enemyCount;
          this.damageEnemy(i, dmg, (dx / d) * 4.0, (dy / d) * 4.0);
          if (this.enemyCount < countBefore) continue;
        }
        i++;
      }
    });

    // Cross-Synergy: THERMAL SHATTER
    this.eventBus.registerAction('THERMAL_SHATTER', (p) => {
      if (p.statusFlag === undefined || p.x === undefined || p.y === undefined) return;
      if (p.statusFlag !== StatusFlag.BURN && p.statusFlag !== StatusFlag.FREEZE) return;
      if (((p.elementFlags ?? 0) & (StatusFlag.BURN | StatusFlag.FREEZE)) !== (StatusFlag.BURN | StatusFlag.FREEZE)) return;
      const x = p.x;
      const y = p.y;
      const radius = Number(p.params.radius ?? 3.0);
      const radiusSq = radius * radius;
      const damage = this.stats.baseDamage * Number(p.params.damageRatio ?? 1.15);
      this.spawnVfx(VfxType.SHOCKWAVE, x, y, 0, radius * 1.2, 0.34, 0.65, 0.98, 0.95);
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.12);
      let i = 0;
      while (i < this.enemyCount) {
        const dx = this.enemyX[i] - x;
        const dy = this.enemyY[i] - y;
        if (dx * dx + dy * dy <= radiusSq) {
          const distance = Math.hypot(dx, dy) || 1;
          const countBefore = this.enemyCount;
          this.damageEnemy(i, damage, (dx / distance) * 3.4, (dy / distance) * 3.4);
          if (this.enemyCount < countBefore) continue;
        }
        i++;
      }
    });

    // Cross-Synergy: SUPERCONDUCT
    this.eventBus.registerAction('SUPERCONDUCT_CHAIN', (p) => {
      if (this.superconductProcActive || p.statusFlag === undefined || p.x === undefined || p.y === undefined) return;
      if (p.statusFlag !== StatusFlag.SHOCK && p.statusFlag !== StatusFlag.FREEZE) return;
      if (((p.elementFlags ?? 0) & (StatusFlag.SHOCK | StatusFlag.FREEZE)) !== (StatusFlag.SHOCK | StatusFlag.FREEZE)) return;
      const hitTargetStillPresent =
        p.enemyIdx !== undefined &&
        p.enemyIdx < this.enemyCount &&
        this.enemyHp[p.enemyIdx] > 0 &&
        Math.hypot(this.enemyX[p.enemyIdx] - p.x, this.enemyY[p.enemyIdx] - p.y) <=
          this.enemyRadius[p.enemyIdx] + 0.1;
      const target = hitTargetStillPresent
        ? p.enemyIdx!
        : this.findNearestEnemy(p.x, p.y, 2.2, -1);
      if (target === -1) return;
      this.superconductProcActive = true;
      try {
        this.triggerLightningChain(
          target,
          this.stats.baseDamage * Number(p.params.damageRatio ?? 0.75),
          Number(p.params.extraJumps ?? 2)
        );
      } finally {
        this.superconductProcActive = false;
      }
    });

    // Cross-Synergy: STORM VOLLEY
    this.eventBus.registerAction('STORM_VOLLEY_NOVA', (p) => {
      const count = Number(p.params.count ?? 12);
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 0.85);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        this.spawnBullet(this.playerX, this.playerY, a, 16.0, dmg, 0.9, 1, false, StatusFlag.SHOCK);
      }
    });

    // Cross-Synergy: HELLFIRE MAGAZINE
    this.eventBus.registerAction('HELLFIRE_POST_RELOAD_HIT', (p) => {
      if (this.freshClipTimer <= 0 || p.isChildProjectile) return;
      if (p.enemyIdx !== undefined) {
        this.applyStatus(p.enemyIdx, StatusFlag.BURN, 2.6, 14);
      }
      if (p.x !== undefined && p.y !== undefined && p.angle !== undefined) {
        const count = Number(p.params.splinterCount ?? 2);
        const dmg = (p.damage ?? this.stats.baseDamage) * Number(p.params.damageRatio ?? 0.55);
        for (let i = 0; i < count; i++) {
          const a = p.angle + (i === 0 ? -0.35 : 0.35);
          this.spawnBullet(
            p.x,
            p.y,
            a,
            15.5,
            dmg,
            0.45,
            0,
            true,
            StatusFlag.BURN,
            p.enemyIdx ?? -1
          );
        }
      }
    });

    // -----------------------------------------------------------------------
    // Signature Class Weapon Tree Actions (16 Nodes)
    // -----------------------------------------------------------------------

    // Vesper: Split-String Burst (Last Bolt Volley)
    this.eventBus.registerAction('LAST_AMMO_VOLLEY', (p) => {
      if (this.ammo !== 0 || p.x === undefined || p.y === undefined || p.angle === undefined) return;
      const count = Number(p.params.count ?? 5);
      const spread = (Number(p.params.spreadDeg ?? 44) * Math.PI) / 180;
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 0.75);
      for (let i = 0; i < count; i++) {
        const offset = (i / (count - 1) - 0.5) * spread;
        this.spawnBullet(
          p.x,
          p.y,
          p.angle + offset,
          18.5,
          dmg,
          0.95,
          this.stats.pierceCount,
          true,
          0
        );
      }
    });

    // Vesper: Rail-Bolt Overdrive
    this.eventBus.registerAction('RAIL_BOLT_NTH', (p) => {
      const nth = Number(p.params.nth ?? 3);
      if (!p.shotNumber || p.shotNumber % nth !== 0 || p.x === undefined || p.y === undefined || p.angle === undefined)
        return;
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 1.8);
      const pierce = Number(p.params.pierce ?? 4);
      this.spawnBullet(
        p.x,
        p.y,
        p.angle,
        26.0,
        dmg,
        1.1,
        pierce,
        true,
        StatusFlag.SHOCK,
        -1,
        0.42,
        BulletKind.PROJECTILE
      );
      this.spawnVfx(VfxType.SHOCKWAVE, p.x, p.y, 0, 1.4, 0.18, 0.4, 0.9, 1.0);
    });

    // Kaelen: Wind Slash Wave
    this.eventBus.registerAction('LAUNCH_WIND_SLASH', (p) => {
      if (p.x === undefined || p.y === undefined || p.angle === undefined) return;
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 0.65);
      const spd = Number(p.params.speed ?? 15.5);
      const life = Number(p.params.life ?? 0.65);
      this.spawnBullet(
        p.x,
        p.y,
        p.angle,
        spd,
        dmg,
        life,
        99,
        true,
        0,
        -1,
        0.65,
        BulletKind.WIND_SLASH
      );
    });

    // Kaelen: Flow State
    this.eventBus.registerAction('GRANT_FLOW_STATE', (p) => {
      this.freeFlowCharges = Number(p.params.charges ?? 3);
    });

    // Kaelen: Thousand Cuts (Phantom Echo Slash)
    this.eventBus.registerAction('PHANTOM_ECHO_SLASH', (p) => {
      const nth = Number(p.params.nth ?? 4);
      if (!p.shotNumber || p.shotNumber % nth !== 0 || p.x === undefined || p.y === undefined || p.angle === undefined)
        return;
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 0.95);
      const ex = this.playerX + Math.cos(p.angle) * (this.stats.projectileRadius * 1.25);
      const ey = this.playerY + Math.sin(p.angle) * (this.stats.projectileRadius * 1.25);
      this.spawnBullet(
        ex,
        ey,
        p.angle,
        9.0,
        dmg,
        0.18,
        99,
        true,
        StatusFlag.SHOCK,
        -1,
        this.stats.projectileRadius * 1.25,
        BulletKind.MELEE_SLASH
      );
      this.spawnVfx(
        VfxType.SLASH,
        ex,
        ey,
        p.angle,
        this.stats.projectileRadius * 1.85,
        0.22,
        0.45,
        0.95,
        1.0
      );
    });

    // Thane: Unstoppable Advance (Kill Speed Surge)
    this.eventBus.registerAction('KILL_SPEED_SURGE', (p) => {
      const dur = Number(p.params.duration ?? 1.8);
      this.speedBuffTimer = Math.max(this.speedBuffTimer, dur);
    });

    // Thane: Cataclysmic Swing (Full Stamina Seismic Quake)
    this.eventBus.registerAction('FULL_STAMINA_QUAKE', (p) => {
      if (!p.wasFullAmmo || p.x === undefined || p.y === undefined) return;
      const radius = Number(p.params.radius ?? 3.2);
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 1.0);
      const r2 = radius * radius;
      this.spawnVfx(VfxType.SHOCKWAVE, p.x, p.y, 0, radius * 1.1, 0.32, 1.0, 0.45, 0.12);
      this.onSound?.('explosion');
      let i = 0;
      while (i < this.enemyCount) {
        const dx = this.enemyX[i] - p.x;
        const dy = this.enemyY[i] - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) {
          const d = Math.sqrt(d2) || 1;
          const countBefore = this.enemyCount;
          this.damageEnemy(i, dmg, (dx / d) * 8.0, (dy / d) * 8.0);
          if (this.enemyCount < countBefore) continue;
        }
        i++;
      }
    });

    // Mirella: Seeking Wisps
    this.eventBus.registerAction('ENABLE_HOMING_ORBS', (p) => {
      this.homingOrbRange = Number(p.params.range ?? 5.5);
    });

    // Mirella: Grave Detonation
    this.eventBus.registerAction('GRAVE_BLAST', (p) => {
      if (p.x === undefined || p.y === undefined) return;
      const radius = Number(p.params.radius ?? 2.5);
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 0.75);
      const r2 = radius * radius;
      this.spawnVfx(VfxType.SHOCKWAVE, p.x, p.y, 0, radius * 1.05, 0.28, 0.82, 0.38, 1.0);
      let i = 0;
      while (i < this.enemyCount) {
        const dx = this.enemyX[i] - p.x;
        const dy = this.enemyY[i] - p.y;
        if (dx * dx + dy * dy <= r2) {
          const countBefore = this.enemyCount;
          this.damageEnemy(i, dmg);
          if (this.enemyCount < countBefore) continue;
        }
        i++;
      }
    });

    // Mirella: Astral Orbit
    this.eventBus.registerAction('SUMMON_ORBIT_ORBS', (p) => {
      const count = Number(p.params.count ?? 5);
      const duration = Number(p.params.duration ?? 3.2);
      const dmg = this.stats.baseDamage * Number(p.params.damageRatio ?? 0.7);
      for (let i = 0; i < count; i++) {
        const startAng = (i / count) * Math.PI * 2;
        const ox = this.playerX + Math.cos(startAng) * 2.15;
        const oy = this.playerY + Math.sin(startAng) * 2.15;
        this.spawnBullet(
          ox,
          oy,
          startAng,
          0,
          dmg,
          duration,
          99,
          true,
          StatusFlag.BURN,
          -1,
          0.38,
          BulletKind.ORBIT_ORB,
          startAng
        );
      }
    });
  }
}
