# Dawn Survivor — Game Design & Technical Blueprint

Proyek game *bullet-heaven / horde survivor* 2.5D berbasis web yang menggabungkan kenyamanan *flow* **Vampire Survivors** dengan kedalaman sistem modifier mekanik, pohon skill bercabang, dan *cross-synergy* ala **20 Minutes Till Dawn**.

---

## Struktur Dokumentasi

1. **[01 — Game Design & Mechanics](docs/01-game-design-mechanics.md)**
   Rancangan *core gameplay loop*, kontrol *hybrid* (Manual Aim / Auto-Aim), mekanik amunisi & *reload*, sistem modifier 5 pilar, katalog *Skill Tree* 4-node, resep *Cross-Synergy*, *Boss Tomes*, dan kurva progresi.
2. **[02 — Base Tech Architecture](docs/02-tech-architecture.md)**
   Arsitektur *decoupled* antara simulasi *headless* (TypeScript) dan *rendering layer* (Three.js), pemilihan library anti-boilerplate (`bitecs`, `detect-collisions`, `yuka`, `postprocessing`), struktur folder kode, serta skema data deklaratif untuk modifier.
3. **[03 — Art & Sprite Pipeline](docs/03-art-sprite-pipeline.md)**
   Standar pembuatan aset 2D, aturan resolusi *Power-of-Two Texture Atlas*, pipeline *packing* JSON, pengaturan filter anti-blur Three.js, pencahayaan 2.5D dengan *Normal Map* (Laigter), dan animasi frame di `InstancedMesh`.
4. **[04 — Development Roadmap (MVP to Vertical Slice)](docs/04-roadmap-mvp.md)**
   Tahapan eksekusi teknis mulai dari *stress test* 2.000 entitas hingga sistem *synergy*, shader efek, dan *meta-progression*.

---

## Ringkasan Tech Stack

| Layer | Teknologi | Peran Utama |
| :--- | :--- | :--- |
| **Build & Language** | Vite + TypeScript | Bundling cepat & *strict typing* untuk data modifier |
| **Headless ECS** | `bitecs` | Penyimpanan state ribuan peluru & musuh berbasis `TypedArray` (bebas *GC spike*) |
| **Collision** | `detect-collisions` | Deteksi tabrakan 2D berbasis BVH (*circle-to-circle* & *raycast*) |
| **Enemy AI** | `yuka` | *Steering behaviors* (*Seek* + *Separation*) untuk gerombolan musuh |
| **2.5D Renderer** | Three.js + `postprocessing` | `OrthographicCamera`, `InstancedMesh` (1–2 *draw calls*), shader *hit-flash*, & *Bloom* |
| **UI / HUD** | React + Tailwind CSS | Overlay HUD amunisi/HP, modal pemilihan *Skill Tree*, dan menu *Loadout Rune* |

---

## Rencana Inisialisasi Proyek

```bash
npm create vite@latest . -- --template react-ts
npm install three @types/three bitecs detect-collisions yuka postprocessing
```
