import skillTreesRaw from '../../data/skill_trees.json';
import synergiesRaw from '../../data/synergies.json';
import { ClassDefinition, ClassId, ComputedPlayerStats, ModifierNode } from '../types';
import { EventBus } from './EventBus';

export class ModifierRegistry {
  private allNodes: ModifierNode[];
  private nodeMap: Map<string, ModifierNode> = new Map();
  private acquiredIds: Set<string> = new Set();
  private banishedIds: Set<string> = new Set();
  private activeClassId: ClassId = 'vesper';

  constructor() {
    this.allNodes = [
      ...(skillTreesRaw as ModifierNode[]),
      ...(synergiesRaw as ModifierNode[]),
    ];
    for (const node of this.allNodes) {
      this.nodeMap.set(node.id, node);
    }
  }

  public setActiveClass(classId: ClassId): void {
    this.activeClassId = classId;
  }

  public getSignatureNodesForClass(classId: ClassId): ModifierNode[] {
    return this.allNodes.filter((n) => n.classId === classId);
  }

  public reset(): void {
    this.acquiredIds.clear();
    this.banishedIds.clear();
  }

  public has(id: string): boolean {
    return this.acquiredIds.has(id);
  }

  public getAcquiredModifiers(): ModifierNode[] {
    const result: ModifierNode[] = [];
    for (const id of this.acquiredIds) {
      const node = this.nodeMap.get(id);
      if (node) result.push(node);
    }
    return result;
  }

  public getNodeById(id: string): ModifierNode | undefined {
    return this.nodeMap.get(id);
  }

  public acquire(id: string, eventBus: EventBus): boolean {
    const node = this.nodeMap.get(id);
    if (!node || this.acquiredIds.has(id)) return false;
    this.acquiredIds.add(id);
    this.rebuildEventHooks(eventBus);
    return true;
  }

  public banish(id: string): void {
    this.banishedIds.add(id);
  }

  public rebuildEventHooks(eventBus: EventBus): void {
    eventBus.clearBindings();
    for (const id of this.acquiredIds) {
      const node = this.nodeMap.get(id);
      if (!node || !node.hooks) continue;
      for (const hook of node.hooks) {
        eventBus.bindHook(hook);
      }
    }
  }

  public getEligiblePool(): ModifierNode[] {
    const eligible: ModifierNode[] = [];
    for (const node of this.allNodes) {
      if (this.acquiredIds.has(node.id) || this.banishedIds.has(node.id)) {
        continue;
      }
      // Signature weapon nodes only appear for their matching class
      if (node.classId && node.classId !== this.activeClassId) {
        continue;
      }
      if (node.prerequisites.length === 0) {
        eligible.push(node);
        continue;
      }
      if (node.requireAnyPrerequisite) {
        const anyMet = node.prerequisites.some((req) => this.acquiredIds.has(req));
        if (anyMet) eligible.push(node);
      } else {
        const allMet = node.prerequisites.every((req) => this.acquiredIds.has(req));
        if (allMet) eligible.push(node);
      }
    }
    return eligible;
  }

  public rollDraftChoices(count: number = 5): ModifierNode[] {
    const pool = this.getEligiblePool();
    if (pool.length <= count) return [...pool];

    // Weight synergies and signature weapon nodes slightly higher
    const weighted: ModifierNode[] = [];
    for (const node of pool) {
      const copies = node.tier === 'synergy' ? 2 : node.classId ? 2 : 1;
      for (let i = 0; i < copies; i++) weighted.push(node);
    }

    const picked: ModifierNode[] = [];
    const pickedIds = new Set<string>();

    let guard = 0;
    while (picked.length < count && pickedIds.size < pool.length && guard < 250) {
      guard++;
      const candidate = weighted[Math.floor(Math.random() * weighted.length)];
      if (!pickedIds.has(candidate.id)) {
        pickedIds.add(candidate.id);
        picked.push(candidate);
      }
    }

    const availableSynergies = pool.filter((node) => node.tier === 'synergy');
    if (
      count > 0 &&
      availableSynergies.length > 0 &&
      !picked.some((node) => node.tier === 'synergy')
    ) {
      const synergy = availableSynergies[Math.floor(Math.random() * availableSynergies.length)];
      if (picked.length > 0) picked[picked.length - 1] = synergy;
      else picked.push(synergy);
    }

    return picked;
  }

  public computeStats(classDef: ClassDefinition): ComputedPlayerStats {
    const b = classDef.baseStats;
    const stats: ComputedPlayerStats = {
      baseDamage: b.baseDamage,
      fireRate: b.fireRate,
      reloadDuration: b.reloadDuration,
      maxAmmo: b.maxAmmo,
      projectileCount: b.projectileCount,
      spreadDeg: b.spreadDeg,
      pierceCount: b.pierceCount,
      ricochetRange: 0,
      lightningJumps: 0,
      burnDamageMult: 1.0,
      bonusVsBurnMult: 1.0,
      siegeFreeAmmoChance: 0,
      siegeFireRateMult: 1.0,
      moveSpeed: b.moveSpeed,
      pickupRadius: b.pickupRadius,
      projectileSpeed: b.projectileSpeed,
      projectileLife: b.projectileLife,
      projectileRadius: b.projectileRadius,
      knockback: b.knockback,
      skillCooldownMult: 1.0,
      bonusVsFreezeMult: 1.0,
      freezeDurationMult: 1.0,
    };

    for (const id of this.acquiredIds) {
      const node = this.nodeMap.get(id);
      if (!node || !node.stats) continue;
      const s = node.stats;
      if (s.damageMult !== undefined) stats.baseDamage *= s.damageMult;
      if (s.fireRateMult !== undefined) stats.fireRate *= s.fireRateMult;
      if (s.reloadSpeedMult !== undefined) stats.reloadDuration /= s.reloadSpeedMult;
      if (s.maxAmmoAdd !== undefined) stats.maxAmmo += s.maxAmmoAdd;
      if (s.projectileCountAdd !== undefined) stats.projectileCount += s.projectileCountAdd;
      if (s.spreadDegAdd !== undefined) stats.spreadDeg += s.spreadDegAdd;
      if (s.pierceAdd !== undefined) stats.pierceCount += s.pierceAdd;
      if (s.ricochetRange !== undefined) stats.ricochetRange = Math.max(stats.ricochetRange, s.ricochetRange);
      if (s.lightningJumpsAdd !== undefined) stats.lightningJumps += s.lightningJumpsAdd;
      if (s.burnDamageMult !== undefined) stats.burnDamageMult *= s.burnDamageMult;
      if (s.bonusVsBurnMult !== undefined) stats.bonusVsBurnMult *= s.bonusVsBurnMult;
      if (s.siegeFreeAmmoChance !== undefined) {
        stats.siegeFreeAmmoChance = Math.min(0.85, stats.siegeFreeAmmoChance + s.siegeFreeAmmoChance);
      }
      if (s.siegeFireRateMult !== undefined) stats.siegeFireRateMult *= s.siegeFireRateMult;
      if (s.moveSpeedMult !== undefined) stats.moveSpeed *= s.moveSpeedMult;
      if (s.projectileRadiusMult !== undefined) stats.projectileRadius *= s.projectileRadiusMult;
      if (s.knockbackMult !== undefined) stats.knockback *= s.knockbackMult;
      if (s.pickupRadiusMult !== undefined) stats.pickupRadius *= s.pickupRadiusMult;
      if (s.skillCooldownMult !== undefined) stats.skillCooldownMult *= s.skillCooldownMult;
      if (s.bonusVsFreezeMult !== undefined) stats.bonusVsFreezeMult *= s.bonusVsFreezeMult;
      if (s.freezeDurationMult !== undefined) stats.freezeDurationMult *= s.freezeDurationMult;
    }

    return stats;
  }
}
