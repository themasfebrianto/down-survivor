# 04 — Development Roadmap (MVP to Vertical Slice)

Rencana eksekusi bertahap yang dirancang agar setiap fase menghasilkan build yang dapat dimainkan dan diuji performanya secara langsung.

---

## Fase 1: Foundation & Performance Stress Test
**Target:** Arena 2.5D berjalan mulus di 60+ FPS dengan ribuan entitas aktif sebelum fitur gameplay kompleks ditambahkan.

- [ ] Inisialisasi proyek Vite + React + TypeScript + Three.js (`OrthographicCamera`).
- [ ] Setup `bitecs` world untuk komponen `Position`, `Velocity`, `Radius`, `Health`, dan `SpriteFrame`.
- [ ] Integrasi `InstancedSpriteBatch` dengan *placeholder sprite* beresolusi `32x32` px.
- [ ] Setup `detect-collisions` untuk deteksi tabrakan peluru vs musuh dan pemain vs pemain.
- [ ] Jalankan *stress test* dengan **2.000 musuh** mengejar pemain (*Yuka steering*) dan **500 proyektil** aktif.

---

## Fase 2: Core Combat & Event-Driven Hook Engine
**Target:** Siklus menembak, *magazine/reload*, dan arsitektur modifier berbasis *event* berfungsi penuh.

- [ ] Implementasi kontrol *hybrid* (Manual Mouse/Twin-Stick Aim + Auto-Aim Toggle).
- [ ] Implementasi `WeaponSystem` (`maxAmmo`, `reloadDuration`, dan deteksi `isMoving` vs `isStationary`).
- [ ] Bangun `EventBus` untuk lifecycle hooks: `OnFire`, `OnProjectileTick`, `OnHit`, `OnKill`, dan `OnReloadEnd`.
- [ ] Implementasi `StatusManager` menggunakan *bitmask* (`BURN`, `SHOCK`, `FREEZE`) serta efek visual warna/partikelnya.
- [ ] Uji coba rantai modifier minimal: *Double Shot* + *Splinter* + *Static Charge* + *Overload Synergy*.

---

## Fase 3: Skill Tree 4-Node & Level-Up Flow
**Target:** Run penuh 15 menit dengan progresi XP, level-up, upgrade bercabang, Final Warden pada menit ke-14, dan ending menang/kalah.

- [ ] Buat file data `skill_trees.json` dan `synergies.json` (minimal 5 pohon upgrade lengkap Tier 1–3 + 4 *Cross-Synergy*).
- [ ] Bangun `ModifierRegistry` untuk memfilter kartu yang valid berdasarkan *prerequisite* pemain dan mengecek syarat terbukanya *Synergy*.
- [ ] Bangun UI overlay React: `HudOverlay.tsx` (HP, peluru magazen, *reload ring*, XP bar) dan `LevelUpModal.tsx` (5 kartu pilihan + tombol *Reroll* & *Banish*).
- [x] Tambahkan *Wave Spawner* berbasis waktu, Warden berkala, Final Warden menit ke-14, dan sistem drop *Boss Tome*.

---

## Fase 4: Visual Polish, Shader, & Audio Feedback
**Target:** Meningkatkan *game feel* (*juice*) agar setiap tembakan dan ledakan terasa memuaskan.

- [ ] Integrasi *Texture Atlas* final (Aseprite / Vector) + *Normal Map* dari Laigter.
- [x] Tambahkan shader *hit-flash* putih saat musuh tertembak dan *selective Bloom* (`postprocessing`) untuk efek petir/api.
- [x] Tambahkan *camera shake*, *hit-stop* mikro saat *Boss* mati, dan teks *floating damage numbers*.
- [x] Integrasi Web Audio dengan variasi *pitch* acak pada efek tembakan, reload, dan ledakan elemen.

---

## Fase 5: Meta-Progression & Content Expansion
**Target:** Replayability jangka panjang ala *20 Minutes Till Dawn*.

- [x] Tambahkan layar pemilihan **Karakter** (masing-masing dengan 1 pasif unik) dan **Senjata Awal**.
- [x] Bangun sistem **Pre-Run Runes** (pohon *Sword* dan *Shield*, 4 baris pilihan eksklusif).
- [x] Simpan Souls hasil run dan pembukaan/equip rune secara permanen dengan `localStorage`.
- [x] Bangun **Hunter Codex** untuk kelas, pohon skill, resep synergy, Bestiary, dan Boss Tome.
- [ ] Lakukan *balancing* angka damage, skala HP musuh per menit, dan peluang kemunculan *Synergy*.

## Addendum: Vertical Slice Expansion

- [x] Batasi run sampai 15 menit dengan Final Warden di menit ke-14, lalu tampilkan ending menang, kalah, atau habis waktu.
- [x] Final Warden menjatuhkan satu Boss Tome; kematiannya memicu hit-stop 45 ms.
- [x] Tambahkan damage numbers dan selective bloom untuk efek serangan.
- [x] Tambahkan sistem Souls, empat baris Pre-Run Runes, dan Hunter Codex.
- [x] Tambahkan musuh ranged dengan proyektil dan Exploder yang meledak saat mati.
- [x] Tambahkan Shrine yang memberi heal serta buff setelah pemain channel di dekatnya.
- [x] Tambahkan twin-stick gamepad: stik kiri gerak, stik kanan bidik, RT serang, RB skill, Y reload, X auto-aim, D-pad navigasi hunter/modal, A pilih atau mulai run, B menutup Codex.
- [ ] Verifikasi langsung di browser untuk hitbox melee, keseimbangan empat kelas, performa saat gelombang padat, dan kontrol gamepad.
