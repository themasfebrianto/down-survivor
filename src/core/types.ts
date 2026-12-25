export type HookEvent =
  | 'OnFire'
  | 'OnHit'
  | 'OnKill'
  | 'OnReloadStart'
  | 'OnReloadEnd'
  | 'OnStatusCombo';

export const StatusFlag = {
  NONE: 0,
  BURN: 1 << 0,
  SHOCK: 1 << 1,
  FREEZE: 1 << 2,
} as const;

export type ClassId = 'vesper' | 'kaelen' | 'thane' | 'mirella';
export type WeaponArchetype = 'ranged' | 'melee';

export type TreeId =
  | 'ballistics'
  | 'lightning'
  | 'fire'
  | 'reload'
  | 'arbalest'
  | 'tempest'
  | 'colossus'
  | 'occult'
  | 'frost';

export interface ClassDefinition {
  id: ClassId;
  name: string;
  title: string;
  inspiration: string;
  weaponName: string;
  weaponSprite: string;
  archetype: WeaponArchetype;
  signatureTree: TreeId;
  signatureTreeLabel: string;
  accentColor: string;
  passiveName: string;
  passiveDesc: string;
  activeSkillName: string;
  activeSkillDesc: string;
  activeCooldown: number;
  baseStats: {
    maxHp: number;
    baseDamage: number;
    fireRate: number;
    reloadDuration: number;
    maxAmmo: number;
    projectileCount: number;
    spreadDeg: number;
    pierceCount: number;
    moveSpeed: number;
    pickupRadius: number;
    projectileSpeed: number;
    projectileLife: number;
    projectileRadius: number;
    knockback: number;
  };
}

export interface HookBinding {
  event: HookEvent;
  actionId: string;
  params: Record<string, number | string | boolean>;
}

export interface ModifierStats {
  damageMult?: number;
  fireRateMult?: number;
  reloadSpeedMult?: number;
  maxAmmoAdd?: number;
  projectileCountAdd?: number;
  spreadDegAdd?: number;
  pierceAdd?: number;
  ricochetRange?: number;
  lightningJumpsAdd?: number;
  burnDamageMult?: number;
  bonusVsBurnMult?: number;
  siegeFreeAmmoChance?: number;
  siegeFireRateMult?: number;
  moveSpeedMult?: number;
  projectileRadiusMult?: number;
  knockbackMult?: number;
  pickupRadiusMult?: number;
  skillCooldownMult?: number;
  bonusVsFreezeMult?: number;
  freezeDurationMult?: number;
}

export interface ModifierNode {
  id: string;
  name: string;
  description: string;
  tree: TreeId;
  tier: 1 | 2 | 3 | 'synergy';
  classId?: ClassId;
  prerequisites: string[];
  requireAnyPrerequisite?: boolean;
  stats?: ModifierStats;
  hooks?: HookBinding[];
}

export interface ComputedPlayerStats {
  baseDamage: number;
  fireRate: number; // attacks per second
  reloadDuration: number; // seconds
  maxAmmo: number;
  projectileCount: number;
  spreadDeg: number;
  pierceCount: number;
  ricochetRange: number;
  lightningJumps: number;
  burnDamageMult: number;
  bonusVsBurnMult: number;
  siegeFreeAmmoChance: number;
  siegeFireRateMult: number;
  moveSpeed: number;
  pickupRadius: number;
  projectileSpeed: number;
  projectileLife: number;
  projectileRadius: number;
  knockback: number;
  skillCooldownMult: number;
  bonusVsFreezeMult: number;
  freezeDurationMult: number;
}

export type SoundCue =
  | 'shoot'
  | 'reload'
  | 'hit'
  | 'lightning'
  | 'explosion'
  | 'xp_pickup'
  | 'slash'
  | 'skill';

export interface BossTome {
  id: string;
  name: string;
  aspect: string;
  description: string;
}

export interface PreRunRuneEffect {
  damageMult?: number;
  fireRateMult?: number;
  maxHpAdd?: number;
  moveSpeedMult?: number;
  pierceAdd?: number;
  freezeDurationAdd?: number;
  burnDamageMult?: number;
  skillCooldownMult?: number;
}

export interface PreRunRune {
  id: string;
  row: number;
  branch: 'sword' | 'shield';
  name: string;
  description: string;
  cost: number;
  effect: PreRunRuneEffect;
}

export interface MetaProgressionSnapshot {
  souls: number;
  unlockedRuneIds: string[];
  equippedRuneIds: string[];
  totalRuns: number;
  totalKills: number;
  bestSurvivalSec: number;
}

export interface GameHudSnapshot {
  phase: 'menu' | 'playing' | 'levelup' | 'bossreward' | 'codex' | 'gameover' | 'victory';
  classId: ClassId;
  archetype: WeaponArchetype;
  weaponName: string;
  elapsedSec: number;
  runDurationSec: number;
  finalBossActive: boolean;
  finalBossDefeated: boolean;
  endReason: 'death' | 'time' | null;
  bossTomeChoices: BossTome[];
  bossTomeId: string | null;
  meta: MetaProgressionSnapshot;
  runSouls: number;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  kills: number;
  activeEnemies: number;
  activeProjectiles: number;
  activeEnemyProjectiles: number;
  shrineVisible: boolean;
  shrineChannelProgress: number;
  shrineBuffTimer: number;
  ammo: number;
  maxAmmo: number;
  isReloading: boolean;
  reloadProgress: number; // 0..1
  isStationary: boolean;
  autoAim: boolean;
  freshClipTimer: number;
  speedBuffTimer: number;
  freeFlowCharges: number;
  skillCooldownRemaining: number;
  skillCooldownMax: number;
  rerollsLeft: number;
  banishesLeft: number;
  draftChoices: ModifierNode[];
  acquiredModifiers: ModifierNode[];
}
