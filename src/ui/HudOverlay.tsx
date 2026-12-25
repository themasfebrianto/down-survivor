import React from 'react';
import { GameHudSnapshot } from '../core/types';
import { PRE_RUN_RUNES } from '../core/MetaProgression';

interface HudOverlayProps {
  hud: GameHudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onToggleAutoAim: () => void;
  onManualReload: () => void;
  onTriggerSkill: () => void;
  onOpenCodex: () => void;
  onRestart: () => void;
  onChangeClass: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  muted,
  onToggleMute,
  onToggleAutoAim,
  onManualReload,
  onTriggerSkill,
  onOpenCodex,
  onRestart,
  onChangeClass,
}) => {
  if (hud.phase === 'menu') {
    return null;
  }

  const xpPct = Math.min(100, Math.round((hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const isMelee = hud.archetype === 'melee';
  const skillReady = hud.skillCooldownRemaining <= 0;
  const skillPct = skillReady
    ? 100
    : Math.max(0, Math.min(100, Math.round((1 - hud.skillCooldownRemaining / Math.max(0.1, hud.skillCooldownMax)) * 100)));
  const endingTitle = hud.phase === 'victory'
    ? 'DAWN BREAKS'
    : hud.endReason === 'time'
      ? 'THE WARDEN ENDURED'
      : 'FALLEN IN THE DARK';
  const endingMessage = hud.phase === 'victory'
    ? 'The final Warden fell. The survivors made it to dawn.'
    : hud.endReason === 'time'
      ? 'The final Warden was still standing when the run ended.'
      : 'The darkness caught up with this hunter.';

  return (
    <div className="hud-root">
      {/* Top XP Bar */}
      <div className="xp-bar-container">
        <div className="xp-bar-fill" style={{ width: `${xpPct}%` }} />
        <span className="xp-bar-label">
          LVL {hud.level} — XP {Math.floor(hud.xp)} / {hud.xpToNext}
        </span>
      </div>

      {/* Top Telemetry & Controls */}
      <div className="top-bar">
        <div className="telemetry-group">
          <div className={`timer-box ${hud.finalBossActive ? 'timer-final-boss' : ''}`}>
            {formatTime(hud.elapsedSec)} <span>/ {formatTime(hud.runDurationSec)}</span>
          </div>
          {hud.finalBossActive && <div className="stat-pill final-boss-pill">FINAL WARDEN</div>}
          {hud.finalBossDefeated && hud.elapsedSec < hud.runDurationSec && (
            <div className="stat-pill final-boss-pill cleared">WARDEN DEFEATED • HOLD UNTIL DAWN</div>
          )}
          {hud.bossTomeId && (
            <div className="stat-pill boss-tome-pill">TOME: {hud.bossTomeId.replace(/_/g, ' ').toUpperCase()}</div>
          )}
          <div className="stat-pill class-badge">{hud.classId.toUpperCase()}</div>
          <div className="stat-pill">KILLS: {hud.kills}</div>
          <div className="stat-pill subtle">
            ENTITIES: {hud.activeEnemies}E / {hud.activeProjectiles}B
          </div>
          {hud.activeEnemyProjectiles > 0 && (
            <div className="stat-pill threat-pill">THREATS: {hud.activeEnemyProjectiles}</div>
          )}
          {hud.shrineVisible && (
            <div className="stat-pill shrine-pill">
              SHRINE • CHANNEL {hud.shrineChannelProgress.toFixed(1)} / 3.0s
            </div>
          )}
        </div>

        <div className="control-toggles">
          <button
            type="button"
            className={`toggle-btn ${hud.autoAim ? 'active' : ''}`}
            onClick={onToggleAutoAim}
            title="Toggle Auto-Aim [Space]"
          >
            {hud.autoAim ? 'AUTO-AIM: ON [SPACE]' : 'MANUAL AIM [SPACE]'}
          </button>
          <button type="button" className="toggle-btn" onClick={onToggleMute}>
            {muted ? 'SFX: OFF' : 'SFX: ON'}
          </button>
          <button type="button" className="toggle-btn codex-toggle" onClick={onOpenCodex}>
            CODEX
          </button>
          <button
            type="button"
            className="toggle-btn"
            onClick={onChangeClass}
            title="Return to Hunter Selection"
          >
            HUNTERS
          </button>
        </div>
      </div>

      {/* Bottom Combat HUD */}
      <div className="bottom-bar">
        {/* HP & Stance */}
        <div className="hud-panel">
          <div className="hearts-row">
            {Array.from({ length: hud.maxHp }).map((_, i) => (
              <span key={i} className={`heart ${i < hud.hp ? 'filled' : 'empty'}`}>
                ♥
              </span>
            ))}
          </div>
          <div className="stance-row">
            <span className={`stance-badge ${hud.isStationary ? 'siege' : 'mobile'}`}>
              {hud.isStationary ? 'SIEGE STANCE' : 'RUN & GUN'}
            </span>
            {hud.freshClipTimer > 0 && (
              <span className="buff-badge fire">FRESH CLIP {hud.freshClipTimer.toFixed(1)}s</span>
            )}
            {hud.speedBuffTimer > 0 && (
              <span className="buff-badge shock">SURGE {hud.speedBuffTimer.toFixed(1)}s</span>
            )}
            {hud.shrineBuffTimer > 0 && (
              <span className="buff-badge shrine">SHRINE BLESSING {hud.shrineBuffTimer.toFixed(1)}s</span>
            )}
            {hud.freeFlowCharges > 0 && (
              <span className="buff-badge flow">FLOW x{hud.freeFlowCharges}</span>
            )}
          </div>
        </div>

        {/* Magazine / Stamina & Signature Skill */}
        <div className="hud-panel magazine-panel">
          {hud.isReloading ? (
            <div className="reload-bar-wrap">
              <div
                className="reload-bar-fill"
                style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
              />
              <span className="reload-text">
                {isMelee ? 'RECOVERING STAMINA...' : 'RELOADING...'}
              </span>
            </div>
          ) : (
            <>
              <div className="ammo-pips">
                {Array.from({ length: hud.maxAmmo }).map((_, i) => (
                  <span
                    key={i}
                    className={`ammo-pip ${isMelee ? 'stamina' : ''} ${i < hud.ammo ? 'loaded' : 'spent'}`}
                  />
                ))}
              </div>
              <button type="button" className="reload-hint-btn" onClick={onManualReload}>
                {isMelee ? 'STAMINA' : 'AMMO'} {hud.ammo}/{hud.maxAmmo} [R]
              </button>
            </>
          )}

          <button
            type="button"
            className={`skill-bar-btn ${skillReady ? 'ready' : 'cooldown'}`}
            onClick={onTriggerSkill}
            disabled={!skillReady}
          >
            <span className="skill-bar-fill" style={{ width: `${skillPct}%` }} />
            <span className="skill-bar-label">
              {skillReady
                ? 'SIGNATURE SKILL READY [E / RMB]'
                : `SKILL COOLDOWN ${hud.skillCooldownRemaining.toFixed(1)}s`}
            </span>
          </button>
        </div>

        {/* Acquired Build Chips */}
        <div className="hud-panel build-panel">
          <div className="build-title">
            ACTIVE MODIFIERS ({hud.acquiredModifiers.length}) • RUNES ({hud.meta.equippedRuneIds.length})
          </div>
          <div className="build-chips">
            {hud.meta.equippedRuneIds.map((id) => {
              const rune = PRE_RUN_RUNES.find((entry) => entry.id === id);
              return rune ? <span key={id} className={`rune-chip ${rune.branch}`} title={rune.description}>{rune.name}</span> : null;
            })}
            {hud.acquiredModifiers.length === 0 && hud.meta.equippedRuneIds.length === 0 ? (
              <span className="empty-build">Collect XP gems to unlock Skill Trees</span>
            ) : (
              hud.acquiredModifiers.map((mod) => (
                <span
                  key={mod.id}
                  className={`mod-chip tree-${mod.tree} ${mod.tier === 'synergy' ? 'synergy' : ''} ${mod.classId ? 'signature' : ''}`}
                  title={mod.description}
                >
                  {mod.name}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Run Ending Overlay */}
      {(hud.phase === 'gameover' || hud.phase === 'victory') && (
        <div className="modal-backdrop">
          <div className={`gameover-card ${hud.phase === 'victory' ? 'victory-card' : ''}`}>
            <h2>{endingTitle}</h2>
            <p className="gameover-sub">{endingMessage}</p>
            <p className="gameover-sub">
              {hud.classId.toUpperCase()} • Survived <strong>{formatTime(hud.elapsedSec)}</strong> • Level{' '}
              <strong>{hud.level}</strong> • Kills <strong>{hud.kills}</strong> • Souls <strong>+{Math.floor(hud.runSouls)}</strong> (bank {hud.meta.souls})
            </p>
            <div className="gameover-actions">
              <button type="button" className="primary-btn" onClick={onRestart}>
                PLAY AGAIN
              </button>
              <button type="button" className="reroll-btn" onClick={onChangeClass}>
                CHANGE HUNTER
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
