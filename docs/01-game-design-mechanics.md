# 01 — Game Design & Mechanics Blueprint

## 1. Visi Gameplay
Menggabungkan **skala gerombolan masif dan kepuasan progresi otomatis** ala *Vampire Survivors* dengan **interaksi modifier mekanik yang saling berantai** ala *20 Minutes Till Dawn*. Alih-alih sekadar menumpuk statistik datar (`+10% damage`), setiap pilihan upgrade mengubah perilaku fisik proyektil, siklus *reload*, dan reaksi antar-status elemen.

---

## 2. Core Gameplay Loop

1. **Bertahan Hidup (15–20 Menit per Ronde):** Pemain bergerak di arena terbuka melawan gelombang musuh yang terus meningkat kepadatannya.
2. **Siklus Tembak & Reload:** Senjata menembakkan proyektil dari kapasitas magazen (`maxAmmo`), lalu masuk ke fase *reload* singkat yang dapat memicu efek khusus.
3. **Panen XP & Naik Level:** Musuh menjatuhkan kristal XP yang ditarik oleh radius magnet pemain untuk mengisi *XP Bar*.
4. **Draft Skill Tree (5 Pilihan Acak Terstruktur):** Saat naik level, pemain memilih 1 dari 5 opsi kartu yang terikat pada pohon upgrade 4-node.
5. **Elite Boss & Tomes (Setiap 5 Menit):** *Mini-Boss* menjatuhkan **Tome** dengan efek *buff* ekstrem yang disertai *trade-off* mekanik.

---

## 3. Kontrol & Mekanik Aksi Mikro

Agar sistem modifier memiliki banyak titik pemicu (*trigger points*), karakter dibekali tiga variabel aksi aktif:

* **Mode Bidik Hybrid:**
  * **Manual Aim (Default):** Arah tembakan mengikuti kursor mouse / analog kanan (*twin-stick*), memberi kontrol penuh untuk mengarahkan peluru pantul atau ledakan area.
  * **Auto-Aim Toggle:** Menembak otomatis ke musuh terdekat (dapat diaktifkan/dimatikan kapan saja dengan tombol pintas).
* **Sistem Magazine & Reload:**
  * Setiap senjata memiliki `maxAmmo`, `fireRate`, dan `reloadDuration`.
  * Membuka pemicu mekanik pada **Peluru Pertama** (*First Shot*), **Peluru Terakhir** (*Last Ammo*), **Awal Reload** (*OnReloadStart*), dan **Selesai Reload** (*OnReloadEnd*).
* **Movement Stance (`isMoving` vs `isStationary`):**
  * **Stationary (Berdiri Diam > 0.35 detik):** Mengaktifkan modifier tipe *Siege* (hemat amunisi, akurasi tinggi, regenerasi perisai).
  * **Moving (Bergerak Aktif):** Mengaktifkan modifier tipe *Run & Gun* (mempercepat *reload*, meninggalkan jejak elemen, meningkatkan *dodge*).

---

## 4. Lima Pilar Sistem Modifier

### Pilar 1: Skill Tree Bercabang (4-Node per Pohon)
Setiap kategori upgrade memiliki struktur pohon tetap sehingga pemain dapat merencanakan *build* tanpa menghilangkan elemen kejutan *roguelike*:

```text
          [ Tier 1: Akar Dasar ]
                 /      \
    [ Tier 2A: Cabang ]  [ Tier 2B: Cabang ]
                 \      /
          [ Tier 3: Puncak Pohon ]
```

* Node **Tier 2** baru masuk ke *pool* acak setelah **Tier 1** diambil.
* Node **Tier 3** baru terbuka setelah salah satu atau kedua cabang **Tier 2** diambil.

### Pilar 2: Cross-Tree Synergies
Upgrade spesial di luar pohon reguler yang otomatis masuk ke *pool* kenaikan level jika pemain memiliki kombinasi **dua node Tier-3 dari pohon berbeda**.

| Nama Synergy | Syarat Pohon A (Tier 3) | Syarat Pohon B (Tier 3) | Efek Mekanik Gabungan |
| :--- | :--- | :--- | :--- |
| **Overload** | *Pyromancer* (Api / Burn) | *Stormcaller* (Petir / Shock) | Musuh yang terkena *Burn* dan *Shock* bersamaan meledak (AoE 3.5m) dan menyebarkan kedua status. |
| **Shatter** | *Cryomancer* (Es / Freeze) | *Heavy Caliber* (Ukuran & Knockback) | Menembak musuh yang beku menghasilkan *3x Critical Damage* dan menyebarkan 4 serpihan es tajam. |
| **Tesla Arc** | *Stormcaller* (Petir / Shock) | *Quick Reload* (Siklus Reload) | Setiap peluru yang ditembakkan dalam 2 detik setelah *reload* memancarkan rantai petir antar-musuh. |
| **Perpetual Volley** | *Multishot* (Pecahan Peluru) | *Siege Stance* (Diam / Hemat Peluru) | Saat berdiri diam, pecahan peluru (*Splinter*) memiliki 50% peluang mengembalikan 1 amunisi ke magazen. |

### Pilar 3: Event-Driven Lifecycle Hooks
Modifier menempel pada siklus hidup tembakan dan entitas, bukan menulis ulang logika inti senjata:

* `OnFire`: Menambah jumlah proyektil, mengubah sudut sebar (*spread*), atau menembak ke arah berlawanan.
* `OnProjectileTick`: Mengubah ukuran peluru seiring jarak tempuh, memberi efek *homing*, atau menjatuhkan jejak api.
* `OnHit`: Memecah peluru menjadi anak peluru (*Splinter*), memantul ke musuh terdekat (*Bounce*), atau menerapkan status elemen.
* `OnKill`: Memicu ledakan mayat (*Corpse Explosion*), memulihkan amunisi, atau memunculkan roh proyektil pengejar.
* `OnReloadStart` / `OnReloadEnd`: Mengeluarkan gelombang kejut *knockback*, menyambar musuh terdekat dengan petir, atau memberi *buff* kecepatan tembak sementara.
* `OnStatusCombo`: Mengecek interaksi dua status elemen aktif pada target yang sama.

### Pilar 4: Pre-Run Loadout (Karakter × Senjata × Runes)
Sebelum ronde dimulai, pemain meracik kombinasi awal:
1. **Karakter:** Memiliki 1 pasif unik yang berinteraksi langsung dengan elemen/mekanik tertentu (contoh: *Volt* memicu petir setiap 5 tembakan; *Vanguard* mempercepat *reload* saat bergerak).
2. **Senjata:** Menentukan pola dasar proyektil (`Revolver`, `Dual SMGs`, `Shotgun`, `Crossbow`, `Grenade Launcher`).
3. **Pohon Rune (Offense & Utility):** Masing-masing 4 baris; pemain hanya boleh memilih **1 Rune per baris** untuk membentuk fondasi gaya bermain.

### Pilar 5: Boss Drop Tomes (Risk-Reward)
*Elite Boss* yang muncul pada menit ke-5, ke-10, dan ke-15 menjatuhkan **Tome**—modifier berskala besar yang selalu membawa konsekuensi:
* **Tome of Fury:** `+65% Fire Rate`, `+40% Reload Speed`, tetapi `-30% Bullet Damage`.
* **Tome of the Colossus:** `+100% Projectile Size`, `+80% Knockback`, tetapi `-35% Movement Speed`.
* **Tome of Glass:** `+75% All Elemental Damage`, tetapi `Max HP` dikunci maksimal 2 poin.

---

## 5. Katalog Contoh Skill Tree (Starter Set)

### Pohon A: Ballistics (Proyektil)
* **Tier 1 — Double Shot:** `+1 Projectile`, `+10° Spread`, `-15% Bullet Damage`.
* **Tier 2A — Splinter:** `OnHit` memecah peluru menjadi 2 pecahan kecil (45% damage).
* **Tier 2B — Ricochet:** Proyektil memantul hingga 2 kali ke musuh terdekat dalam radius 4m.
* **Tier 3 — Fusillade:** `+2 Projectiles`, setiap tembakan ke-3 menembakkan lingkaran peluru 360°.

### Pohon B: Lightning (Petir)
* **Tier 1 — Static Charge:** Setiap tembakan ke-4 menyambar musuh dengan petir (`Shock`, 25 damage).
* **Tier 2A — Chain Lightning:** Sambaran petir melompat ke 2 musuh tambahan di sekitar target.
* **Tier 2B — Energized Reload:** `OnReloadEnd` menyambar 5 musuh terdekat dan memulihkan 15% kecepatan gerak selama 2 detik.
* **Tier 3 — Thunderhead:** Setiap efek `OnHit` memiliki 25% peluang memicu sambaran petir otomatis.

---

## 6. Progresi XP, Wave, & Mitigasi RNG

* **Kurva Kebutuhan XP:**
  $$\text{XP}_{\text{next}}(L) = \lfloor 15 + 8L + 1.4L^2 \rfloor$$
* **Kurva Spawner Musuh:**
  * **Menit 0–3:** *Swarm* lambat berjumlah banyak (melatih pemain merasakan efek *pierce* dan *splinter*).
  * **Menit 3–7:** Musuh cepat (*Rusher*) + musuh jarak jauh (*Spitter*) untuk memaksa pemain bergerak.
  * **Menit 5, 10, 15:** *Mini-Boss* dengan pola serangan telegraf jelas + drop **Tome**.
  * **Menit 15–20:** Gelombang *Elite Horde* berintensitas tinggi hingga batas waktu bertahan selesai.
* **Kontrol RNG Pemain:**
  * **Reroll (3x per ronde):** Mengacak ulang 5 kartu pilihan naik level.
  * **Banish (2x per ronde):** Menghapus permanen satu pohon/kartu yang tidak diinginkan dari *pool* ronde berjalan.
