import React from 'react';
import { ModifierNode } from '../core/types';

interface LevelUpModalProps {
  level: number;
  choices: ModifierNode[];
  rerollsLeft: number;
  banishesLeft: number;
  onSelect: (id: string) => void;
  onReroll: () => void;
  onBanish: (id: string) => void;
}

export const LevelUpModal: React.FC<LevelUpModalProps> = ({
  level,
  choices,
  rerollsLeft,
  banishesLeft,
  onSelect,
  onReroll,
  onBanish,
}) => {
  return (
    <div className="modal-backdrop">
      <div className="levelup-container">
        <div className="levelup-header">
          <span className="levelup-kicker">LEVEL {level} REACHED</span>
          <h2>CHOOSE A MODIFIER</h2>
        </div>

        <div className="cards-grid">
          {choices.map((card) => {
            const isSynergy = card.tier === 'synergy';
            const isSignature = Boolean(card.classId);
            return (
              <div
                key={card.id}
                className={`upgrade-card tree-${card.tree} ${isSynergy ? 'card-synergy' : ''} ${isSignature ? 'card-signature' : ''}`}
              >
                <div className="card-top-meta">
                  <span className="tree-tag">
                    {isSignature ? `★ ${card.tree.toUpperCase()}` : card.tree.toUpperCase()}
                  </span>
                  <span className="tier-tag">
                    {isSynergy ? 'CROSS-SYNERGY' : isSignature ? `SIGNATURE T${card.tier}` : `TIER ${card.tier}`}
                  </span>
                </div>

                <h3 className="card-title">{card.name}</h3>
                <p className="card-desc">{card.description}</p>

                <div className="card-actions">
                  <button
                    type="button"
                    className="pick-btn"
                    onClick={() => onSelect(card.id)}
                  >
                    EQUIP
                  </button>
                  {banishesLeft > 0 && (
                    <button
                      type="button"
                      className="banish-btn"
                      onClick={() => onBanish(card.id)}
                      title="Remove this modifier from current run pool"
                    >
                      BANISH
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="levelup-footer">
          <button
            type="button"
            className="reroll-btn"
            disabled={rerollsLeft <= 0}
            onClick={onReroll}
          >
            REROLL CHOICES ({rerollsLeft})
          </button>
        </div>
      </div>
    </div>
  );
};
