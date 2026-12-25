# 05 — Asset Production Checklist & Generator Spec

Dokumen ini mencatat spesifikasi teknis seluruh **14 aset visual MVP** dan **6 efek suara (SFX)** yang dihasilkan secara otomatis oleh `tools/generate_mvp_assets.py`.

---

## 1. Output File Aset

| File Output | Resolusi / Format | Fungsi |
| :--- | :--- | :--- |
| `public/atlases/entities_albedo.png` | `1024x1024` px (RGBA PNG) | Texture Atlas utama seluruh sprite karakter, musuh, proyektil, VFX, dan lantai arena dengan *padding* `2px`. |
| `public/atlases/entities_normal.png` | `1024x1024` px (RGB/RGBA PNG) | *Tangent-space Normal Map* otomatis untuk pencahayaan dinamis 2.5D di Three.js. |
| `public/atlases/entities.json` | JSON (TexturePacker Hash + UV) | Peta koordinat piksel (`frame`) dan koordinat UV ternormalisasi (`uvRect: [u, v, uScale, vScale]`) siap pakai untuk `InstancedBufferAttribute`. |
| `public/portraits/*.png` | `128x128` px (RGBA PNG) | Portrait pixel-art untuk empat kartu pemilihan kelas, diskalakan tanpa blur dari sprite idle. |
| `public/sfx/*.wav` | 44.1 kHz, 16-bit Mono PCM | 6 efek suara sintesis prosedural (`shoot`, `reload`, `hit`, `lightning`, `explosion`, `xp_pickup`). |

---

## 2. Daftar 14 Aset Visual MVP

### Prioritas 1: Core Combat & Proyektil
| ID Sprite | Nama Aset | Ukuran Frame | Frame Animasi | Catatan Teknis |
| :--- | :--- | :--- | :--- | :--- |
| `player_idle` / `player_run` | **Karakter Utama (Hunter)** | `32x32` px | 2 *Idle*, 4 *Run* | Siluet jubah gelap bertopi lancip (*gothic hunter*) dengan mata menyala tanpa senjata menempel. |
| `weapon_gun` / `muzzle_flash` | **Senjata & Muzzle Flash** | `24x16` px | 1 Senjata, 2 *Flash* | Pivot rotasi pada gagang (`anchor: [0.25, 0.5]`) agar berputar presisi mengikuti kursor. |
| `bullet_main` | **Peluru Utama** | `16x16` px | 2 frame | Warna putih-*grayscale* kontras tinggi agar mudah diwarnai (*tint*) via shader elemen. |
| `bullet_splinter` | **Peluru Pecahan (*Splinter*)** | `12x12` px | 1 frame | Serpihan tajam putih untuk proyektil anak hasil efek *OnHit*. |

### Prioritas 2: Musuh & Progresi XP
| ID Sprite | Nama Aset | Ukuran Frame | Frame Animasi | Peran Gameplay |
| :--- | :--- | :--- | :--- | :--- |
| `enemy_swarmer` | **Swarmer (Shadow Ghoul)** | `24x24` px | 4 *Walk* | Musuh gerombolan kecil berjumlah ratusan untuk uji *pierce*, *splinter*, dan FPS. |
| `enemy_rusher` | **Rusher (Crimson Hound)** | `24x24` px | 4 *Walk* | Siluet rendah & runcing bergerak cepat untuk menguji *dodging* dan *knockback*. |
| `enemy_brute` | **Brute (Armored Golem)** | `32x32` px | 4 *Walk* | Tubuh besar ber-HP tebal untuk menguji status *Burn*, *Freeze*, dan *Shatter*. |
| `boss_warden` | **Mini-Boss (Abyssal Warden)** | `64x64` px | 4 *Walk*, 2 *Charge* | Boss menit ke-5 penjatuh **Tome** dengan animasi *telegraph* ancang-ancang serangan. |
| `xp_gem_small` / `xp_gem_large` | **Kristal XP** | `12x12` & `16x16` px | 2 frame | Kristal hijau-cyan dan emas berkilau untuk memicu efek *Bloom*. |

### Prioritas 3: VFX Modifier & Arena
| ID Sprite | Nama Aset | Ukuran Frame | Frame Animasi | Kegunaan |
| :--- | :--- | :--- | :--- | :--- |
| `vfx_shockwave` | **Cincin Ledakan (*Shockwave*)** | `64x64` px | 5 frame | Efek ekspansi cincin putih untuk *Overload*, *Corpse Explosion*, dan *On-Reload Pulse*. |
| `vfx_lightning` | **Sambaran Petir (*Lightning Arc*)** | `16x64` px | 3 frame | Kilatan petir vertikal untuk *Static Charge* dan *Chain Lightning*. |
| `icon_burn` / `icon_freeze` | **Ikon Status Elemen** | `12x12` px | 2 frame (masing-masing) | Indikator visual nyala api & kristal es di atas musuh yang terkena status. |
| `drop_shadow` | **Bayangan Lingkaran** | `24x12` px | 1 frame | Bayangan oval semi-transparan di bawah entitas agar menapak bidang 2.5D. |
| `floor_tile` | **Tile Lantai Arena (*Seamless*)** | `128x128` px | 1 tile | Ubin batu gelap bertekstur halus dengan kontras rendah agar proyektil tetap menonjol. |

---

## 3. Cara Regenerasi Aset

Jika ingin mengubah palet warna, menambah variasi frame, atau memperbarui portrait kelas, jalankan kembali skrip generator dari direktori proyek:

```bash
python tools/generate_mvp_assets.py
```
