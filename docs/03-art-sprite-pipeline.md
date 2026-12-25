# 03 — Art & Sprite Pipeline

## 1. Pemilihan Gaya Visual & Software Standar

Untuk menjaga kecepatan produksi aset solo/tim kecil sekaligus memaksimalkan kemampuan pencahayaan Three.js, pilih salah satu dari dua arah visual utama berikut:

| Gaya Visual | Software Utama | Alternatif Gratis | Karakteristik & Kesesuaian |
| :--- | :--- | :--- | :--- |
| **Dark Gothic Pixel Art** (Gaya *20 Minutes Till Dawn*) | **Aseprite** | LibreSprite | Palet warna gelap terbatas (3–4 warna per sprite) dengan *rim light* cerah; sangat kontras saat dipadukan dengan efek *Bloom* peluru dan petir. |
| **High-Contrast Vector / Ink** | **Adobe Illustrator** / Affinity Designer | Inkscape | Garis siluet tajam tanpa pikselasi; cocok untuk kamera *orthographic* resolusi tinggi. |

---

## 2. Standar Ukuran & Teknis Sprite

* **Resolusi Entitas Dasar:**
  * **Karakter Pemain:** `32x32` px (Pixel Art) atau `128x128` px (Vector) — *Idle* (4 frame), *Run* (6 frame), *Hit/Hurt* (2 frame).
  * **Musuh Reguler:** `24x24` px hingga `32x32` px — *Move* (4 frame), *Death* (4 frame).
  * **Elite Boss:** `64x64` px hingga `96x96` px — *Move* (6 frame), *Telegraph Attack* (4 frame), *Death* (6 frame).
  * **Proyektil & Pickup:** `16x16` px atau `32x32` px — berpusat tepat di titik tengah kanvas (*center pivot*) agar rotasi arah tembak akurat.
* **Aturan Texture Atlas (Power-of-Two):**
  * Gabungkan seluruh sprite karakter, musuh, peluru, dan XP ke dalam satu atau dua file **Texture Atlas** berukuran `1024x1024` px atau `2048x2048` px.
  * Gunakan **TexturePacker** atau **Free Texture Packer** dengan format ekspor **JSON Array/Hash** (`trim: false` atau gunakan pivot seragam agar animasi tidak bergeser).

---

## 3. Pipeline 2.5D Lighting dengan Normal Map

Keunggulan menggunakan Three.js dibanding renderer 2D murni adalah kemampuan merespons cahaya dinamis dari proyektil dan ledakan:

1. Ekspor *diffuse sprite sheet* (`atlas_albedo.png`).
2. Proses gambar tersebut melalui **Laigter** (tool *open-source* pembuat *Normal Map* otomatis untuk sprite 2D) untuk menghasilkan `atlas_normal.png`.
3. Pasang kedua tekstur ke `THREE.MeshStandardMaterial` pada *billboard quad* (`PlaneGeometry` yang dimiringkan menghadap `OrthographicCamera`), sehingga setiap peluru api atau sambaran petir menerangi sisi tubuh musuh di sekitarnya secara real-time.

---

## 4. Konfigurasi Three.js & Animasi InstancedMesh

### Pengaturan Tekstur Anti-Blur
```typescript
const loader = new THREE.TextureLoader();
const atlasTexture = loader.load('/atlases/entities_albedo.png');

atlasTexture.magFilter = THREE.NearestFilter;
atlasTexture.minFilter = THREE.NearestFilter;
atlasTexture.generateMipmaps = false;
atlasTexture.colorSpace = THREE.SRGBColorSpace;
```

### Animasi Frame-by-Frame dalam 1 Draw Call
Agar ratusan musuh dapat memutar frame animasi jalan yang berbeda-beda di dalam satu `THREE.InstancedMesh`:

1. Tambahkan `InstancedBufferAttribute` bernama `aUvRect` (`vec4`: `uOffset`, `vOffset`, `uScale`, `vScale`) dan `aFlash` (`float`) pada `BufferGeometry`.
2. Di *vertex shader*, geser koordinat UV standar (`uv`) menggunakan atribut per-instance:
   ```glsl
   vUv = uv * aUvRect.zw + aUvRect.xy;
   vFlash = aFlash;
   ```
3. Di *fragment shader*, sampel warna dari *Texture Atlas* dan campurkan efek *hit-flash* putih saat musuh terkena serangan:
   ```glsl
   vec4 texColor = texture2D(uAtlasMap, vUv);
   if (texColor.a < 0.1) discard;
   vec3 finalColor = mix(texColor.rgb, vec3(1.0, 1.0, 1.0), vFlash);
   gl_FragColor = vec4(finalColor, texColor.a);
   ```
