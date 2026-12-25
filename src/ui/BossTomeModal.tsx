import React from 'react';
import { BossTome } from '../core/types';

interface BossTomeModalProps {
  choices: BossTome[];
  onSelect: (id: string) => void;
}

export const BossTomeModal: React.FC<BossTomeModalProps> = ({ choices, onSelect }) => (
  <div className="modal-backdrop boss-tome-backdrop">
    <div className="boss-tome-container">
      <div className="boss-tome-header">
        <span className="boss-tome-kicker">FINAL WARDEN DEFEATED</span>
        <h2>CLAIM A BOSS TOME</h2>
        <p>Bind one relic into this run. Its power remains active through dawn.</p>
      </div>

      <div className="boss-tome-grid">
        {choices.map((tome) => (
          <article className={`boss-tome-choice tome-${tome.id}`} key={tome.id}>
            <div className="boss-tome-seal">{tome.aspect.slice(0, 1)}</div>
            <span className="boss-tome-aspect">{tome.aspect}</span>
            <h3>{tome.name}</h3>
            <p>{tome.description}</p>
            <button type="button" className="boss-tome-claim" onClick={() => onSelect(tome.id)}>
              BIND TOME
            </button>
          </article>
        ))}
      </div>
    </div>
  </div>
);
