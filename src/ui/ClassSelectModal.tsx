import React from 'react';
import { ClassDefinition, ClassId, MetaProgressionSnapshot } from '../core/types';
import { PRE_RUN_RUNES } from '../core/MetaProgression';

interface ClassSelectModalProps {
  classes: ClassDefinition[];
  selectedId: ClassId;
  onSelectClass: (id: ClassId) => void;
  onStartRun: (id: ClassId) => void;
  meta: MetaProgressionSnapshot;
  onUnlockRune: (id: string) => boolean;
  onToggleRune: (id: string) => void;
  onOpenCodex: () => void;
}

export const ClassSelectModal: React.FC<ClassSelectModalProps> = ({
  classes,
  selectedId,
  onSelectClass,
  onStartRun,
  meta,
  onUnlockRune,
  onToggleRune,
  onOpenCodex,
}) => {
  const active = classes.find((c) => c.id === selectedId) ?? classes[0];
  const runeRows = [1, 2, 3, 4].map((row) => PRE_RUN_RUNES.filter((rune) => rune.row === row));
  const handleRuneAction = (id: string) => {
    if (!meta.unlockedRuneIds.includes(id)) {
      if (onUnlockRune(id)) onToggleRune(id);
      return;
    }
    onToggleRune(id);
  };

  return (
    <div className="modal-backdrop menu-backdrop">
      <div className="class-select-container">
        <div className="menu-header">
          <span className="menu-kicker">DAWN SURVIVOR • VERTICAL SLICE</span>
          <h1>CHOOSE YOUR HUNTER</h1>
          <p className="menu-sub">
            4 Asymmetric Archetypes • Signature Skill Trees • Event-Driven Elemental Synergies
          </p>
        </div>

        <div className="class-grid">
          {classes.map((cls) => {
            const isSelected = cls.id === active.id;
            return (
              <div
                key={cls.id}
                role="button"
                tabIndex={0}
                className={`class-card ${isSelected ? 'selected' : ''}`}
                style={{ '--class-accent': cls.accentColor } as React.CSSProperties}
                onClick={() => onSelectClass(cls.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectClass(cls.id);
                  }
                }}
              >
                <div className="class-card-heading">
                  <div className="class-portrait-frame" aria-hidden="true">
                    <img className="class-portrait" src={`/portraits/${cls.id}.png`} alt="" />
                  </div>
                  <div className="class-card-identity">
                    <div className="class-card-top">
                      <span className="archetype-pill">{cls.archetype.toUpperCase()}</span>
                      <span className="tree-pill">{cls.signatureTreeLabel}</span>
                    </div>
                    <h2 className="class-name">{cls.name}</h2>
                    <div className="class-title">{cls.title}</div>
                  </div>
                </div>
                <div className="class-weapon">Weapon: {cls.weaponName}</div>

                <div className="class-stats-mini">
                  <span>HP {cls.baseStats.maxHp}</span>
                  <span>DMG {cls.baseStats.baseDamage}</span>
                  <span>SPD {cls.baseStats.moveSpeed.toFixed(1)}</span>
                </div>

                <div className="class-trait-box">
                  <div className="trait-label">PASSIVE • {cls.passiveName}</div>
                  <p>{cls.passiveDesc}</p>
                </div>

                <div className="class-trait-box skill">
                  <div className="trait-label">
                    ACTIVE [E / RMB] • {cls.activeSkillName} ({cls.activeCooldown}s)
                  </div>
                  <p>{cls.activeSkillDesc}</p>
                </div>
              </div>
            );
          })}
        </div>

        <section className="pre-run-runes">
          <div className="pre-run-runes-heading">
            <div>
              <span className="runes-kicker">PERMANENT BUILD PATH</span>
              <h2>PRE-RUN RUNES</h2>
              <p>Unlock with Souls, then equip one choice from each row.</p>
            </div>
            <div className="runes-menu-actions">
              <span className="souls-balance">SOULS {meta.souls}</span>
              <button type="button" className="codex-btn" onClick={onOpenCodex}>OPEN CODEX</button>
            </div>
          </div>
          <div className="rune-row-list">
            {runeRows.map((row, index) => (
              <div className="rune-row" key={index + 1}>
                <span className="rune-row-label">ROW {index + 1}</span>
                <div className="rune-row-options">
                  {row.map((rune) => {
                    const unlocked = meta.unlockedRuneIds.includes(rune.id);
                    const equipped = meta.equippedRuneIds.includes(rune.id);
                    return (
                      <button
                        type="button"
                        key={rune.id}
                        className={`rune-option ${rune.branch} ${equipped ? 'equipped' : ''} ${unlocked ? 'unlocked' : 'locked'}`}
                        disabled={!unlocked && meta.souls < rune.cost}
                        onClick={() => handleRuneAction(rune.id)}
                      >
                        <span className="rune-option-top">
                          <strong>{rune.name}</strong>
                          <span>{rune.branch.toUpperCase()}</span>
                        </span>
                        <span className="rune-option-desc">{rune.description}</span>
                        <span className="rune-option-action">
                          {equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `UNLOCK • ${rune.cost} SOULS`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="menu-footer">
          <div className="controls-legend">
            <span>
              <strong>WASD</strong> Move
            </span>
            <span>
              <strong>LMB</strong> Attack
            </span>
            <span>
              <strong>E / RMB</strong> Signature Skill
            </span>
            <span>
              <strong>R</strong> Recover / Reload
            </span>
            <span>
              <strong>SPACE</strong> Auto-Aim
            </span>
            <span>
              <strong>GAMEPAD</strong> LS Move • RS Aim • RT Attack
            </span>
            <span>
              <strong>RB / Y / X</strong> Skill • Reload • Auto-Aim
            </span>
            <span>
              <strong>D-PAD / A</strong> Select Hunter • Start Run
            </span>
          </div>

          <button
            type="button"
            className="start-run-btn"
            style={{ '--class-accent': active.accentColor } as React.CSSProperties}
            onClick={() => onStartRun(active.id)}
          >
            ENTER THE DARK AS {active.name}
          </button>
        </div>
      </div>
    </div>
  );
};
