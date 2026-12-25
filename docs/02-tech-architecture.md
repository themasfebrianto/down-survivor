# 02 — Base Tech Architecture

## 1. Prinsip Desain Sistem

Three.js berfungsi **murni sebagai *rendering layer***, bukan sebagai *game engine* utama. Seluruh logika simulasi, pergerakan, deteksi tabrakan, dan kalkulasi modifier berjalan di dalam **Headless TypeScript Core** agar tetap deterministik dan mampu menangani 2.000+ entitas aktif pada 60–120 FPS tanpa *Garbage Collection (GC) spike*.

### Pemisahan Tiga Layer Utama
1. **`core/` (Headless Simulation):** Pure TypeScript tanpa dependensi `three` atau `react`. Menjalankan *fixed timestep* `60Hz` (`dt = 1/60s`).
2. **`render/` (Three.js 2.5D Viewport):** Membaca buffer posisi dan state dari `core/` setiap frame untuk memperbarui `InstancedMesh` dan shader efek.
3. **`ui/` (React + Tailwind Overlay):** Lapisan antarmuka HTML di atas `<canvas>` untuk HUD, kartu pilihan *Skill Tree*, dan menu *Rune*.

---

## 2. Stack Library Anti-Boilerplate

| Komponen Sistem | Paket NPM | Fungsi & Alasan Pemilihan |
| :--- | :--- | :--- |
| **Entity Component System** | `bitecs` | Menyimpan data posisi, kecepatan, HP, dan *bitmask* status dalam `TypedArray` (*Structure of Arrays*). Menghilangkan alokasi objek baru saat peluru ditembakkan. |
| **2D Collision Detection** | `detect-collisions` | Menyediakan *Bounding Volume Hierarchy* (BVH) 2D cepat untuk cek tabrakan *circle-to-circle* (peluru vs musuh, pemain vs kristal XP). |
| **Crowd AI & Steering** | `yuka` | Implementasi *Seek* dan *Separation behaviors* agar gerombolan musuh mengejar pemain secara organik tanpa menumpuk di satu koordinat titik. |
| **Post-Processing** | `postprocessing` | Menggabungkan efek *Bloom* (cahaya peluru petir/api) dan *Vignette* dalam satu *render pass* dengan overhead GPU minimal. |
| **Micro-Animations** | `gsap` | Mengatur *camera shake*, *hit-stop*, dan animasi *scale* UI/efek secara deklaratif. |

---

## 3. Struktur Direktori Proyek

```text
dawn-survivor/
├── docs/                          # Dokumen desain & arsitektur
├── public/
│   └── atlases/                   # Sprite sheet PNG + metadata JSON
└── src/
    ├── core/                      # Pure TypeScript (Dilarang import 'three')
    │   ├── ecs/
    │   │   ├── components.ts      # Definisi TypedArray bitecs (Position, Velocity, Health, Status)
    │   │   ├── world.ts           # Inisialisasi world & entity recycling pool
    │   │   └── systems/
    │   │       ├── MovementSystem.ts
    │   │       ├── WeaponSystem.ts      # Magazine, reload timer, spread calculation
    │   │       ├── ProjectileSystem.ts  # Lifetime, pierce, bounce, homing
    │   │       ├── CollisionSystem.ts   # Sinkronisasi dengan detect-collisions
    │   │       └── EnemyAISystem.ts     # Steering seek + separation
    │   ├── modifiers/
    │   │   ├── EventBus.ts        # Dispatcher hook (OnFire, OnHit, OnKill, OnReloadEnd)
    │   │   ├── ModifierRegistry.ts# Evaluasi prerequisite Skill Tree & Cross-Synergy
    │   │   ├── ModifierActions.ts # Implementasi fungsi efek (Splinter, ChainLightning, dll.)
    │   │   └── StatusManager.ts   # Bitmask Burn, Shock, Freeze & pengecekan combo
    │   └── GameLoop.ts            # Fixed timestep accumulator (60Hz)
    ├── data/                      # Konfigurasi data deklaratif
    │   ├── weapons.json
    │   ├── skill_trees.json
    │   ├── synergies.json
    │   └── waves.json
    ├── render/                    # Three.js Rendering Layer
    │   ├── SceneManager.ts        # OrthographicCamera (sudut 35°), directional & point lights
    │   ├── InstancedSpriteBatch.ts# Wrapper InstancedMesh + UV animation attribute
    │   ├── PostFX.ts              # Selective Bloom untuk proyektil & ledakan
    │   └── CameraRig.ts           # Smooth follow + trauma-based screen shake
    ├── ui/                        # React Overlay Components
    │   ├── HudOverlay.tsx         # HP hearts, Ammo pips, Reload bar, XP progress
    │   ├── LevelUpModal.tsx       # 5 kartu pilihan + indikator pohon & synergy
    │   └── TomeModal.tsx          # Layar pilihan Boss Tome (Buff vs Trade-off)
    └── App.tsx                    # Entry point penghubung Core, Renderer, dan UI
```

---

## 4. Pipeline Eksekusi Frame (Game Loop)

```text
requestAnimationFrame(now)
  │
  ├─► Accumulator += frameDelta (clamped max 0.05s)
  │
  ├─► WHILE accumulator >= FIXED_DT (1/60s):
  │     1. Input & Stance Update (isMoving vs isStationary)
  │     2. WeaponSystem (cek cooldown, tembak peluru -> emit 'OnFire', atau proses Reload)
  │     3. Movement & AI System (gerakkan pemain, peluru, & musuh)
  │     4. CollisionSystem (peluru vs musuh -> emit 'OnHit' / 'OnKill'; pemain vs XP)
  │     5. StatusManager (tick Burn DoT, cek combo status -> emit 'OnStatusCombo')
  │     6. accumulator -= FIXED_DT
  │
  └─► Render Pass (Three.js):
        1. Sync posisi & frame UV dari bitecs TypedArray ke InstancedMesh buffer
        2. Update posisi dynamic PointLight (muzzle flash / ledakan)
        3. EffectComposer.render()
```

---

## 5. Skema Data Modifier (TypeScript Contract)

Seluruh pohon upgrade dan *cross-synergy* didefinisikan sebagai data deklaratif agar penambahan konten baru tidak memerlukan perubahan pada kode inti simulasi:

```typescript
export type HookEvent =
  | 'OnFire'
  | 'OnProjectileTick'
  | 'OnHit'
  | 'OnKill'
  | 'OnReloadStart'
  | 'OnReloadEnd'
  | 'OnStatusCombo';

export const StatusFlag = {
  NONE: 0,
  BURN: 1 << 0,   // 1
  SHOCK: 1 << 1,  // 2
  FREEZE: 1 << 2, // 4
  POISON: 1 << 3, // 8
} as const;

export interface HookBinding {
  event: HookEvent;
  actionId: string;
  params: Record<string, number | string | boolean>;
}

export interface ModifierNode {
  id: string;
  name: string;
  description: string;
  tree: 'ballistics' | 'lightning' | 'fire' | 'frost' | 'reload' | 'summon';
  tier: 1 | 2 | 3 | 'synergy' | 'tome';
  prerequisites: string[];
  stats?: {
    damageMult?: number;
    fireRateMult?: number;
    reloadSpeedMult?: number;
    maxAmmoAdd?: number;
    projectileCountAdd?: number;
    projectileScaleMult?: number;
    moveSpeedMult?: number;
  };
  hooks?: HookBinding[];
}
```

### Contoh Definisi Node & Synergy

```json
[
  {
    "id": "ballistics_splinter",
    "name": "Splinter",
    "description": "Peluru pecah menjadi 2 proyektil kecil saat mengenai musuh.",
    "tree": "ballistics",
    "tier": 2,
    "prerequisites": ["ballistics_double_shot"],
    "hooks": [
      {
        "event": "OnHit",
        "actionId": "SPAWN_CHILD_PROJECTILES",
        "params": {
          "count": 2,
          "damageRatio": 0.45,
          "spreadDeg": 45,
          "inheritElement": true
        }
      }
    ]
  },
  {
    "id": "synergy_overload",
    "name": "Overload",
    "description": "Musuh yang terkena Burn dan Shock bersamaan memicu ledakan area.",
    "tree": "fire",
    "tier": "synergy",
    "prerequisites": ["fire_inferno_t3", "lightning_thunderhead_t3"],
    "hooks": [
      {
        "event": "OnStatusCombo",
        "actionId": "TRIGGER_STATUS_BLAST",
        "params": {
          "statusA": "BURN",
          "statusB": "SHOCK",
          "radius": 3.5,
          "baseDamage": 85
        }
      }
    ]
  }
]
```

---

## 6. Aturan Optimasi Memori & GPU

1. **Zero Object Allocation di Loop:** Semua koordinat vektor memakai variabel *scratch* statis (`tempVec2`, `dummyMatrix`) yang dialokasikan satu kali saat inisialisasi modul.
2. **Pre-Allocated InstancedMesh:** Alokasikan kapasitas maksimum di awal (misal: `2.000` instance untuk musuh, `1.500` untuk peluru, `2.000` untuk kristal XP) dan kendalikan visibilitasnya dengan menyetel `instanceMesh.count = activeCount`.
3. **Hit-Flash via Shader Attribute:** Jangan mengganti material musuh saat tertembak. Gunakan `InstancedBufferAttribute` bernama `aFlashIntensity` (`0.0` hingga `1.0`) yang dibaca oleh *fragment shader* untuk mencampur warna putih sesaat.
