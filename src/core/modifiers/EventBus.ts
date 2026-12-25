import { HookBinding, HookEvent } from '../types';

export interface HookPayload {
  x?: number;
  y?: number;
  angle?: number;
  damage?: number;
  enemyIdx?: number;
  bulletIdx?: number;
  shotNumber?: number;
  isChildProjectile?: boolean;
  elementFlags?: number;
  statusFlag?: number;
  wasFullAmmo?: boolean;
  params: Record<string, number | string | boolean>;
}

export type HookActionHandler = (payload: HookPayload) => void;

export class EventBus {
  private listeners: Map<HookEvent, HookBinding[]> = new Map();
  private actionHandlers: Map<string, HookActionHandler> = new Map();

  public registerAction(actionId: string, handler: HookActionHandler): void {
    this.actionHandlers.set(actionId, handler);
  }

  public clearBindings(): void {
    this.listeners.clear();
  }

  public bindHook(binding: HookBinding): void {
    const list = this.listeners.get(binding.event) ?? [];
    list.push(binding);
    this.listeners.set(binding.event, list);
  }

  public emit(event: HookEvent, context: Omit<HookPayload, 'params'>): void {
    const list = this.listeners.get(event);
    if (!list || list.length === 0) return;

    for (let i = 0; i < list.length; i++) {
      const binding = list[i];
      const handler = this.actionHandlers.get(binding.actionId);
      if (handler) {
        handler({
          ...context,
          params: binding.params,
        });
      }
    }
  }
}
