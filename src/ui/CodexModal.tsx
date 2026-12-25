import React, { useState } from 'react';
import classesRaw from '../data/classes.json';
import skillTreesRaw from '../data/skill_trees.json';
import synergiesRaw from '../data/synergies.json';
import { BOSS_TOMES, EnemyType } from '../core/GameEngine';
import { ClassDefinition, ModifierNode } from '../core/types';

interface CodexModalProps {
  onClose: () => void;
}

type CodexTab = 'hunters' | 'trees' | 'synergies' | 'bestiary' | 'tomes';

const classes = classesRaw as ClassDefinition[];
const skillNodes = skillTreesRaw as ModifierNode[];
const synergyNodes = synergiesRaw as ModifierNode[];
const prereqNames = new Map([...skillNodes, ...synergyNodes].map((node) => [node.id, node.name]));

const bestiary = [
  { id: EnemyType.SWARMER, name: 'Ash Swarm', role: 'MOB', detail: 'Fast, fragile pack hunters that crowd the arena.' },
  { id: EnemyType.RUSHER, name: 'Dusk Rusher', role: 'DIVER', detail: 'A quick flanker that closes gaps before your reload ends.' },
  { id: EnemyType.BRUTE, name: 'Iron Brute', role: 'ELITE', detail: 'Slow armor, heavy contact pressure, and a larger XP cache.' },
  { id: EnemyType.RANGED, name: 'Ember Sentry', role: 'RANGED', detail: 'Keeps its distance and fires slow, glowing bolts toward the hunter.' },
  { id: EnemyType.EXPLODER, name: 'Cinder Husk', role: 'EXPLODER', detail: 'Rushes the hunter and bursts on death when it gets close.' },
  { id: EnemyType.BOSS_WARDEN, name: 'Warden', role: 'BOSS', detail: 'A periodic threat. The Final Warden arrives at 14:00 and must fall before dawn.' },
];

export const CodexModal: React.FC<CodexModalProps> = ({ onClose }) => {
  const [tab, setTab] = useState<CodexTab>('hunters');
  const tabs: { id: CodexTab; label: string }[] = [
    { id: 'hunters', label: 'HUNTERS' },
    { id: 'trees', label: 'SKILL TREES' },
    { id: 'synergies', label: 'SYNERGIES' },
    { id: 'bestiary', label: 'BESTIARY' },
    { id: 'tomes', label: 'BOSS TOMES' },
  ];

  return (
    <div className="modal-backdrop codex-backdrop">
      <section className="codex-container" role="dialog" aria-modal="true" aria-label="Dawn Survivor Codex">
        <header className="codex-header">
          <div>
            <span className="codex-kicker">FIELD NOTES • DUSKFRONT</span>
            <h2>HUNTER CODEX</h2>
          </div>
          <button type="button" className="codex-close" onClick={onClose} aria-label="Close Codex">×</button>
        </header>

        <nav className="codex-tabs" aria-label="Codex sections">
          {tabs.map((entry) => (
            <button
              type="button"
              key={entry.id}
              className={tab === entry.id ? 'active' : ''}
              onClick={() => setTab(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </nav>

        <div className="codex-content">
          {tab === 'hunters' && (
            <div className="codex-card-grid hunter-codex-grid">
              {classes.map((hunter) => (
                <article className="codex-card" key={hunter.id}>
                  <span className="codex-card-kicker">{hunter.archetype.toUpperCase()} • {hunter.weaponName}</span>
                  <h3>{hunter.name} — {hunter.title}</h3>
                  <p><strong>Passive:</strong> {hunter.passiveName}. {hunter.passiveDesc}</p>
                  <p><strong>Signature:</strong> {hunter.activeSkillName}. {hunter.activeSkillDesc}</p>
                </article>
              ))}
            </div>
          )}

          {tab === 'trees' && (
            <div className="codex-tree-list">
              {[...new Set(skillNodes.map((node) => node.tree))].map((tree) => (
                <section className="codex-tree" key={tree}>
                  <h3>{tree.toUpperCase()}</h3>
                  <div className="codex-node-grid">
                    {skillNodes.filter((node) => node.tree === tree).map((node) => (
                      <article className="codex-card" key={node.id}>
                        <span className="codex-card-kicker">TIER {node.tier}</span>
                        <h4>{node.name}</h4>
                        <p>{node.description}</p>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {tab === 'synergies' && (
            <div className="codex-card-grid">
              {synergyNodes.map((synergy) => (
                <article className="codex-card synergy-codex-card" key={synergy.id}>
                  <span className="codex-card-kicker">CROSS-SYNERGY • {synergy.tree.toUpperCase()}</span>
                  <h3>{synergy.name}</h3>
                  <p>{synergy.description}</p>
                  <div className="synergy-recipe">
                    {synergy.prerequisites.map((id) => prereqNames.get(id) ?? id).join(' + ')}
                  </div>
                </article>
              ))}
            </div>
          )}

          {tab === 'bestiary' && (
            <div className="codex-card-grid">
              {bestiary.map((entry) => (
                <article className="codex-card" key={entry.id}>
                  <span className="codex-card-kicker">{entry.role}</span>
                  <h3>{entry.name}</h3>
                  <p>{entry.detail}</p>
                </article>
              ))}
            </div>
          )}

          {tab === 'tomes' && (
            <div className="codex-card-grid">
              {BOSS_TOMES.map((tome) => (
                <article className="codex-card tome-codex-card" key={tome.id}>
                  <span className="codex-card-kicker">{tome.aspect}</span>
                  <h3>{tome.name}</h3>
                  <p>{tome.description}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
