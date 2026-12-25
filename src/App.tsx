import React, { useEffect, useRef, useState } from 'react';
import { SoundManager } from './audio/SoundManager';
import { CLASSES, GameEngine } from './core/GameEngine';
import { ClassId, GameHudSnapshot } from './core/types';
import { ArenaRenderer } from './render/ArenaRenderer';
import { loadEntityAtlas } from './render/AtlasLoader';
import { ClassSelectModal } from './ui/ClassSelectModal';
import { HudOverlay } from './ui/HudOverlay';
import { LevelUpModal } from './ui/LevelUpModal';
import { BossTomeModal } from './ui/BossTomeModal';
import { CodexModal } from './ui/CodexModal';

const FIXED_DT = 1 / 60;

export const App: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const soundRef = useRef<SoundManager | null>(null);

  const [hud, setHud] = useState<GameHudSnapshot | null>(null);
  const [selectedClass, setSelectedClass] = useState<ClassId>('vesper');
  const [muted, setMuted] = useState(false);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [codexOpen, setCodexOpen] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let renderer: ArenaRenderer | null = null;

    const engine = new GameEngine();
    const sound = new SoundManager();
    engineRef.current = engine;
    soundRef.current = sound;

    engine.onSound = (cue) => sound.play(cue);
    engine.onHudDirty = () => {
      if (!disposed) {
        setHud(engine.getHudSnapshot());
      }
    };

    setHud(engine.getHudSnapshot());

    // Input state
    const keys = new Set<string>();
    let mouseDown = false;
    let mouseClientX = window.innerWidth * 0.5;
    let mouseClientY = window.innerHeight * 0.5;
    const aimWorld = { x: 1, y: 0 };
    let previousGamepadButtons: boolean[] = [];
    let gamepadAimActive = false;
    let mouseAimDirty = true;

    const handleKeyDown = (e: KeyboardEvent) => {
      sound.unlock();
      const code = e.code;
      keys.add(code);
      if (code === 'KeyR') {
        engine.triggerManualReload();
      } else if (code === 'KeyE') {
        engine.triggerActiveSkill();
      } else if (code === 'Space') {
        e.preventDefault();
        engine.toggleAutoAim();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const handleMouseMove = (e: MouseEvent) => {
      mouseClientX = e.clientX;
      mouseClientY = e.clientY;
      mouseAimDirty = true;
    };

    const handleMouseDown = (e: MouseEvent) => {
      sound.unlock();
      if (e.button === 0) {
        mouseDown = true;
      } else if (e.button === 2) {
        engine.triggerActiveSkill();
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button === 0) mouseDown = false;
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleResize = () => {
      if (renderer && container) {
        renderer.resize(container.clientWidth, container.clientHeight);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('resize', handleResize);

    void (async () => {
      try {
        await sound.init();
        const atlas = await loadEntityAtlas();
        if (disposed) return;

        renderer = new ArenaRenderer(container, atlas);
        let lastTime = performance.now();
        let accumulator = 0;

        const loop = (now: number) => {
          if (disposed) return;
          rafId = requestAnimationFrame(loop);

          const frameDelta = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;
          accumulator += frameDelta;

          let moveX = 0;
          let moveY = 0;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
          if (keys.has('KeyW') || keys.has('ArrowUp')) moveY += 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) moveY -= 1;

          if (!gamepadAimActive || mouseAimDirty) {
            renderer!.screenToSimWorld(mouseClientX, mouseClientY, aimWorld);
            gamepadAimActive = false;
          }
          const gamepad = typeof navigator.getGamepads === 'function'
            ? Array.from(navigator.getGamepads()).find((entry): entry is Gamepad => entry !== null) ?? null
            : null;
          const buttons = gamepad?.buttons.map((button) => button.pressed || button.value > 0.55) ?? [];
          const justPressed = (index: number) => Boolean(buttons[index] && !previousGamepadButtons[index]);
          if (gamepad) {
            const leftX = Math.abs(gamepad.axes[0] ?? 0) > 0.22 ? gamepad.axes[0] : 0;
            const leftY = Math.abs(gamepad.axes[1] ?? 0) > 0.22 ? gamepad.axes[1] : 0;
            if (moveX === 0) moveX = leftX;
            if (moveY === 0) moveY = -leftY;

            const rightX = gamepad.axes[2] ?? 0;
            const rightY = gamepad.axes[3] ?? 0;
            if (Math.hypot(rightX, rightY) > 0.28) {
              gamepadAimActive = true;
              aimWorld.x = engine.playerX + rightX * 9;
              aimWorld.y = engine.playerY - rightY * 9;
            }
            if (engine.phase === 'menu') {
              const classIndex = Math.max(0, CLASSES.findIndex((entry) => entry.id === engine.activeClass.id));
              const classDirection = justPressed(15) ? 1 : justPressed(14) ? -1 : 0;
              if (classDirection !== 0) {
                const nextClass = CLASSES[(classIndex + classDirection + CLASSES.length) % CLASSES.length];
                engine.selectClassPreview(nextClass.id);
                setSelectedClass(nextClass.id);
              }
              if (justPressed(0)) engine.startNewRun(engine.activeClass.id);
            } else if (
              engine.phase === 'levelup' ||
              engine.phase === 'bossreward' ||
              engine.phase === 'codex' ||
              engine.phase === 'gameover' ||
              engine.phase === 'victory'
            ) {
              const dialogButtons = Array.from(
                document.querySelectorAll<HTMLButtonElement>('.modal-backdrop button:not([disabled])')
              );
              const direction = justPressed(13) || justPressed(15)
                ? 1
                : justPressed(12) || justPressed(14)
                  ? -1
                  : 0;
              if (direction !== 0 && dialogButtons.length > 0) {
                const current = dialogButtons.indexOf(document.activeElement as HTMLButtonElement);
                const next = current < 0
                  ? (direction > 0 ? 0 : dialogButtons.length - 1)
                  : (current + direction + dialogButtons.length) % dialogButtons.length;
                dialogButtons[next]?.focus();
              }
              if (justPressed(0) && dialogButtons.length > 0) {
                const focused = dialogButtons.find((button) => button === document.activeElement) ?? dialogButtons[0];
                focused.focus();
                focused.click();
              }
              if (justPressed(1) && engine.phase === 'codex') {
                document.querySelector<HTMLButtonElement>('.codex-close')?.click();
              }
            } else {
              if (justPressed(5)) engine.triggerActiveSkill();
              if (justPressed(3)) engine.triggerManualReload();
              if (justPressed(2)) engine.toggleAutoAim();
            }
          }
          if (!gamepad) gamepadAimActive = false;
          mouseAimDirty = false;
          previousGamepadButtons = buttons;
          const attacking = mouseDown || Boolean(gamepad && (gamepad.buttons[7]?.value ?? 0) > 0.28);

          while (accumulator >= FIXED_DT) {
            engine.step(FIXED_DT, moveX, moveY, aimWorld.x, aimWorld.y, attacking);
            accumulator -= FIXED_DT;
          }

          renderer!.render(engine, frameDelta);
        };

        rafId = requestAnimationFrame(loop);
      } catch (err) {
        console.error(err);
        if (!disposed) {
          setLoadingError(err instanceof Error ? err.message : 'Failed to initialize Three.js arena');
        }
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('resize', handleResize);
      renderer?.dispose();
    };
  }, []);

  const handleToggleMute = () => {
    if (!soundRef.current) return;
    soundRef.current.muted = !soundRef.current.muted;
    setMuted(soundRef.current.muted);
  };

  const handleSelectClass = (id: ClassId) => {
    setSelectedClass(id);
    engineRef.current?.selectClassPreview(id);
  };

  const handleStartRun = (id: ClassId) => {
    setSelectedClass(id);
    soundRef.current?.unlock();
    engineRef.current?.startNewRun(id);
  };

  const handleOpenCodex = () => {
    engineRef.current?.openCodex();
    setCodexOpen(true);
  };

  const handleCloseCodex = () => {
    engineRef.current?.closeCodex();
    setCodexOpen(false);
  };

  return (
    <div className="game-viewport">
      <div ref={containerRef} className="three-canvas-host" />

      {loadingError && (
        <div className="modal-backdrop">
          <div className="gameover-card">
            <h2>INITIALIZATION ERROR</h2>
            <p>{loadingError}</p>
          </div>
        </div>
      )}

      {hud && hud.phase === 'menu' && (
        <ClassSelectModal
          classes={CLASSES}
          selectedId={selectedClass}
          onSelectClass={handleSelectClass}
          onStartRun={handleStartRun}
          meta={hud.meta}
          onUnlockRune={(id) => engineRef.current?.unlockPreRunRune(id) ?? false}
          onToggleRune={(id) => { engineRef.current?.togglePreRunRune(id); }}
          onOpenCodex={handleOpenCodex}
        />
      )}

      {hud && (
        <HudOverlay
          hud={hud}
          muted={muted}
          onToggleMute={handleToggleMute}
          onToggleAutoAim={() => engineRef.current?.toggleAutoAim()}
          onManualReload={() => engineRef.current?.triggerManualReload()}
          onTriggerSkill={() => engineRef.current?.triggerActiveSkill()}
          onOpenCodex={handleOpenCodex}
          onRestart={() => engineRef.current?.startNewRun()}
          onChangeClass={() => engineRef.current?.returnToMenu()}
        />
      )}

      {hud && hud.phase === 'levelup' && (
        <LevelUpModal
          level={hud.level}
          choices={hud.draftChoices}
          rerollsLeft={hud.rerollsLeft}
          banishesLeft={hud.banishesLeft}
          onSelect={(id) => engineRef.current?.selectModifier(id)}
          onReroll={() => engineRef.current?.rerollDraft()}
          onBanish={(id) => engineRef.current?.banishModifier(id)}
        />
      )}

      {hud && hud.phase === 'bossreward' && (
        <BossTomeModal
          choices={hud.bossTomeChoices}
          onSelect={(id) => engineRef.current?.selectBossTome(id)}
        />
      )}

      {codexOpen && <CodexModal onClose={handleCloseCodex} />}
    </div>
  );
};
export default App;
