import React from 'react';
import { ClassDefinition, ClassId } from '../core/types';

interface ClassSelectModalProps {
  classes: ClassDefinition[];
  selectedId: ClassId;
  onSelectClass: (id: ClassId) => void;
  onStartRun: (id: ClassId) => void;
}

export const ClassSelectModal: React.FC<ClassSelectModalProps> = ({
  classes,
  selectedId,
  onSelectClass,
  onStartRun,
}) => {
  const active = classes.find((c) => c.id === selectedId) ?? classes[0];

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
