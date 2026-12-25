import runeData from '../data/pre_run_runes.json';
import { MetaProgressionSnapshot, PreRunRune } from './types';

const STORAGE_KEY = 'dawn-survivor-meta-v1';
export const PRE_RUN_RUNES = runeData as PreRunRune[];

const EMPTY_STATE: MetaProgressionSnapshot = {
  souls: 0,
  unlockedRuneIds: [],
  equippedRuneIds: [],
  totalRuns: 0,
  totalKills: 0,
  bestSurvivalSec: 0,
};

const emptyState = (): MetaProgressionSnapshot => ({
  ...EMPTY_STATE,
  unlockedRuneIds: [],
  equippedRuneIds: [],
});

export class MetaProgression {
  private state: MetaProgressionSnapshot;

  constructor() {
    this.state = this.load();
  }

  public getSnapshot(): MetaProgressionSnapshot {
    return {
      ...this.state,
      unlockedRuneIds: [...this.state.unlockedRuneIds],
      equippedRuneIds: [...this.state.equippedRuneIds],
    };
  }

  public getEquippedRunes(): PreRunRune[] {
    return PRE_RUN_RUNES.filter((rune) => this.state.equippedRuneIds.includes(rune.id));
  }

  public unlockRune(id: string): boolean {
    const rune = PRE_RUN_RUNES.find((entry) => entry.id === id);
    if (!rune || this.state.unlockedRuneIds.includes(id) || this.state.souls < rune.cost) {
      return false;
    }
    this.state.souls -= rune.cost;
    this.state.unlockedRuneIds.push(id);
    this.persist();
    return true;
  }

  public toggleRune(id: string): boolean {
    const rune = PRE_RUN_RUNES.find((entry) => entry.id === id);
    if (!rune || !this.state.unlockedRuneIds.includes(id)) return false;

    if (this.state.equippedRuneIds.includes(id)) {
      this.state.equippedRuneIds = this.state.equippedRuneIds.filter((equipped) => equipped !== id);
    } else {
      const sameRowIds = PRE_RUN_RUNES.filter((entry) => entry.row === rune.row).map((entry) => entry.id);
      this.state.equippedRuneIds = this.state.equippedRuneIds.filter((equipped) => !sameRowIds.includes(equipped));
      this.state.equippedRuneIds.push(id);
    }
    this.persist();
    return true;
  }

  public recordRun(earnedSouls: number, kills: number, survivalSec: number): void {
    this.state.souls += Math.max(0, Math.floor(earnedSouls));
    this.state.totalRuns += 1;
    this.state.totalKills += Math.max(0, Math.floor(kills));
    this.state.bestSurvivalSec = Math.max(this.state.bestSurvivalSec, Math.floor(survivalSec));
    this.persist();
  }

  private load(): MetaProgressionSnapshot {
    if (typeof localStorage === 'undefined') return emptyState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      const parsed = JSON.parse(raw) as Partial<MetaProgressionSnapshot>;
      const knownIds = new Set(PRE_RUN_RUNES.map((rune) => rune.id));
      const unlockedRuneIds = Array.isArray(parsed.unlockedRuneIds)
        ? [...new Set(parsed.unlockedRuneIds.filter((id): id is string => typeof id === 'string' && knownIds.has(id)))]
        : [];
      const equipped: string[] = [];
      const occupiedRows = new Set<number>();
      for (const id of Array.isArray(parsed.equippedRuneIds) ? parsed.equippedRuneIds : []) {
        const rune = PRE_RUN_RUNES.find((entry) => entry.id === id);
        if (!rune || !unlockedRuneIds.includes(id) || occupiedRows.has(rune.row)) continue;
        occupiedRows.add(rune.row);
        equipped.push(id);
      }
      return {
        souls: Math.max(0, Math.floor(Number(parsed.souls) || 0)),
        unlockedRuneIds,
        equippedRuneIds: equipped,
        totalRuns: Math.max(0, Math.floor(Number(parsed.totalRuns) || 0)),
        totalKills: Math.max(0, Math.floor(Number(parsed.totalKills) || 0)),
        bestSurvivalSec: Math.max(0, Math.floor(Number(parsed.bestSurvivalSec) || 0)),
      };
    } catch {
      return emptyState();
    }
  }

  private persist(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (error) {
      console.warn('Failed to save Dawn Survivor meta progression:', error);
    }
  }
}
