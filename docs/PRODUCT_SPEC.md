# Product Specification — Guechoes (Wuthering Waves Echo Quiz)

> **Status:** v1.0 (Finalized Initial Specification)  
> **Target Platform:** Web (Mobile-first, Desktop-friendly)  
> **Prinsip Utama:** Ringan, minimalis dengan nuansa *Wuthering Waves*, aksesibel di semua perangkat, tanpa wajib login, dan 100% static/gratis untuk hosting.

---

## 1. Ringkasan Produk

**Guechoes** adalah web game kuis fan-made untuk menebak berbagai **Echo** dari game *Wuthering Waves*. Pemain bisa langsung bermain tanpa registrasi, dengan 4 mode kuis utama yang menguji hafalan atribut, visual, nama, dan *Sonata Set* dari tiap Echo.

### Tujuan & Prinsip Desain
- **Ringan & Cepat:** 100% static frontend (tanpa server backend), gambar resolusi jelas yang dioptimasi ke WebP, cepat dimuat di HP spesifikasi rendah maupun jaringan lambat.
- **Minimalis dengan Nuansa WuWa:** Desain bersih dan tidak ramai, menggunakan palet warna gelap elegan (*charcoal/slate*) dengan aksen emas/amber & cyan tipis ala antarmuka *Wuthering Waves*, minim animasi berat.
- **Aksesibel (A11y):** Nyaman disentuh di mobile maupun dioperasikan penuh dengan keyboard di desktop, kontras teks tinggi, dan indikator non-warna (`✓`, `~`, `✗`, `↑`, `↓`) agar ramah *colorblind*.
- **Multi-Bahasa (i18n):** Bahasa Inggris (`EN`) sebagai default, dengan opsi toggle ke Bahasa Indonesia (`ID`) untuk UI maupun nama Echo & Sonata Set (fallback ke `EN` jika nama `ID` belum tersedia).
- **Zero Friction:** Semua progres, statistik, *best streak*, dan status *Daily* disimpan lokal di browser (`localStorage`).

---

## 2. Tech Stack & Hosting (Final)

| Layer | Pilihan | Alasan |
|---|---|---|
| **Framework Frontend** | **Vite + React + TypeScript** | Bundle ringan, dev cepat, type-safe, output berupa static files murni. |
| **Styling** | **Tailwind CSS** | Mobile-first cepat, ukuran CSS akhir sangat kecil, mudah menjaga konsistensi tema minimalis WuWa. |
| **Fuzzy Search / Autocomplete** | **Fuse.js** | Mendukung *typo tolerance* di Mode 1 & Mode 3 langsung di sisi client (mendukung pencarian nama EN & ID). |
| **i18n (EN / ID)** | Lightweight dictionary JSON + React Context | Tidak perlu library berat; cukup file kamus `en.json` & `id.json` + field localized di dataset Echo. |
| **State & Persistence** | React State + `localStorage` | Menyimpan *daily progress*, *best streak*, skor tertinggi, dan preferensi bahasa. |
| **Aset Gambar** | **WebP** (resolusi optimal hasil kurasi) | Jelas dan tajam di layar HD/Retina, namun ukuran file tetap hemat. |
| **Hosting Gratis** | **Cloudflare Pages** *(utama)* / **Vercel** *(alternatif)* | Bandwidth gratis unlimited (Cloudflare Pages), CDN cepat di Indonesia, auto-deploy dari GitHub. |

---

## 3. Spesifikasi 4 Mode Kuis

### Mode 1: Echo Wordle (Daily Challenge — Gaya Loldle / Genshindle)
Pemain menebak 1 Echo rahasia harian melalui deduksi atribut.

- **Format:** **Daily Challenge** (1 soal per hari, reset setiap pukul 00:00 berdasarkan *deterministic seed* di client tanpa backend).
- **Alur Bermain:**
  1. Pemain mencari dan memilih nama Echo lewat input dengan autocomplete.
  2. Setiap tebakan menampilkan baris perbandingan atribut terhadap Echo target:
     - **Echo** (thumbnail + nama)
     - **Cost** (`1`, `3`, `4`) dengan indikator `↑` / `↓` jika lebih tinggi/rendah
     - **Class** (`Common`, `Elite`, `Overlord`, `Calamity`)
     - **Element / Damage Attribute** (`Glacio`, `Fusion`, `Electro`, `Aero`, `Spectro`, `Havoc`, `Physical`)
     - **Sonata Set(s)** (Hijau = persis sama, Kuning = sebagian cocok, Merah = tidak cocok)
     - **Region / Patch Rilis** (misal `1.0`, `1.1`, `2.0`, dst. dengan indikator `↑` / `↓`)
  3. Warna status dilengkapi simbol aksesibilitas (`✓` cocok, `~` sebagian, `✗` salah, `↑`/`↓` lebih tinggi/rendah).
  4. Setelah berhasil menebak (atau menyerah), tampil ringkasan jumlah tebakan + tombol **Share Hasil** (grid emoji tanpa spoiler) + hitung mundur ke soal besok.

### Mode 2: Pilihan Ganda (Multiple Choice — Endless Streak)
Pemain menebak nama Echo dari gambar dengan memilih 1 dari 4 opsi jawaban.

- **Format:** **Endless Streak** (bermain terus-menerus selama jawaban benar; berakhir saat salah memilih).
- **Alur Bermain:**
  1. Sistem menampilkan gambar Echo (resolusi jelas).
  2. Tersedia **4 tombol pilihan nama Echo** (1 benar, 3 pengecoh).
  3. **Smart Distractor:** Pengecoh diprioritaskan dari *Class* atau *Cost* yang sama agar tetap menantang.
  4. Jawaban benar menambah streak `+1` dan lanjut otomatis ke Echo berikutnya (tanpa pengulangan sampai pool habis).
  5. Saat salah, tampil Echo jawaban benar + ringkasan streak & *best streak*.

### Mode 3: Tebak Gambar + Auto-Correct Suggestion (Endless Streak)
Pemain menebak nama Echo dari gambar dengan mengetik dan dibantu *fuzzy autocomplete*.

- **Format:** **Endless Streak**.
- **Alur Bermain:**
  1. Sistem menampilkan gambar Echo.
  2. Pemain mengetik di kotak input.
  3. **Auto-Correct & Suggestion (Fuse.js):** Menampilkan maks. 5–6 saran Echo paling relevan secara *real-time* meski ada typo (mendukung nama `EN` dan `ID`).
  4. Navigasi penuh via keyboard (`ArrowUp`, `ArrowDown`, `Enter`) maupun tap di mobile.
  5. Pemain memilih sugesti atau submit; benar menambah streak `+1`, salah mengakhiri sesi dengan ringkasan skor & *best streak*.

### Mode 4: Tebak Sonata Set (Endless Streak — Easy & Hard)
Diberikan gambar + nama sebuah Echo, pemain menebak Sonata Set yang dimiliki Echo tersebut.

- **Format:** **Endless Streak** dengan **akumulasi skor**.
- **Tingkat Kesulitan:**
  - **Easy Mode (Boss):** Hanya Echo kelas **Overlord** & **Calamity** (Cost 4).
  - **Hard Mode (All Echoes):** Seluruh Echo (**Common**, **Elite**, **Overlord**, **Calamity**).
- **Aturan Pemilihan & Skoring Multi-Sonata:**
  1. Pemain dapat memilih **maksimal 3 Sonata Set** (atau menyesuaikan batas maksimal jumlah Sonata Set yang dimiliki Echo di dataset jika ada Echo dengan >3 set).
  2. Setelah menekan **Submit**, sistem mengevaluasi pilihan pemain terhadap Sonata Set asli milik Echo tersebut:
     - Setiap Sonata Set yang **benar ditebak** diakumulasikan ke total skor sesi (misal `+1` poin per Sonata Set benar, plus bonus jika *Perfect Match* menebak semua set tanpa salah).
     - Jika ada **setidaknya 1 Sonata Set yang benar** (dan tidak salah total), streak ronde berlanjut ke Echo berikutnya (atau opsi aturan ketat: tidak boleh memilih set yang salah — detail aturan akhir bisa dituning saat playtest).
     - Jika tebakan salah/gagal memenuhi syarat lanjut, sesi berakhir dan menampilkan **Total Skor Akumulasi**, **Jumlah Ronde (Streak)**, serta daftar jawaban yang terlewat.
- **Tampilan Pilihan:** Grid ikon + nama Sonata Set agar mudah dikenali secara visual maupun teks.

---

## 4. Pipeline Data & Aset (Scraping Sekali Jalan → Static JSON)

Data **tidak di-fetch secara live** dari web pihak ketiga saat pemain membuka Guechoes, melainkan diambil melalui skrip scraper lokal (sekali jalan saat update patch) dan disimpan sebagai file statis di repository.

### Sumber Data & Strategi Merge
1. **`https://wuthering.gg/echos`** — Referensi utama untuk kelengkapan atribut data Echo (Cost, Class, Element, Sonata Sets, detail skill/metadata).
2. **`https://encore.moe/`** — Referensi untuk Echo di update/patch terbaru (termasuk terjemahan multi-bahasa `EN` & `ID` jika tersedia) serta aset gambar.
3. **Strategi Pemilihan Gambar:** Bandingkan resolusi & ketajaman gambar dari kedua sumber, ambil kualitas terbaik, lalu konversi ke `.webp` (misal maks. `512×512px` kualitas `85` agar tetap tajam/jelas di layar besar namun ukuran file tetap ringan).

> **Catatan Atribusi:** Sertakan disclaimer di footer bahwa *Guechoes* adalah proyek fan-made non-komersial dan seluruh aset/nama karakter *Wuthering Waves* adalah milik Kuro Games.

### Draft Schema Data

#### `src/data/sonata-sets.json`
```json
{
  "id": "void-thunder",
  "name": {
    "en": "Void Thunder",
    "id": "Void Thunder"
  },
  "icon": "/images/sonata/void-thunder.webp",
  "accentColor": "#a855f7",
  "version": "1.0"
}
```

#### `src/data/echoes.json`
```json
{
  "id": "crownless",
  "name": {
    "en": "Crownless",
    "id": "Crownless"
  },
  "cost": 4,
  "class": "Overlord",
  "element": "Havoc",
  "sonataSets": ["sun-sinking-eclipse"],
  "region": "Huanglong",
  "version": "1.0",
  "image": "/images/echoes/crownless.webp"
}
```

---

## 5. UI/UX, Gaya Visual & Aksesibilitas

### Arah Visual (Minimalis ala Wuthering Waves)
- **Palet Warna:**
  - Background utama: Dark charcoal/slate (`#0d0f14` / `#141821`)
  - Surface / Card: `#1a1f2b` dengan border halus (`1px solid rgba(255,255,255,0.08)`)
  - Aksen utama: Emas lembut ala UI WuWa (`#d4af6a` / `#e5c787`) & cyan tipis (`#38bdf8`) untuk highlight interaktif
  - Status feedback: Hijau (`#22c55e`), Kuning/Amber (`#eab308`), Merah (`#ef4444`) — selalu dipasangkan dengan ikon/simbol
- **Layout:** Clean, fokus ke area kuis, zero clutter, tombol minimal `44×44px` di mobile.
- **Ringan:** Tanpa background video atau efek blur/partikel berat yang membebani GPU HP.

### Target Performa & Aksesibilitas
- Initial JS bundle < 150 KB (gzipped).
- Lighthouse Performance & Accessibility >= 95.
- Preload gambar hanya 1 soal ke depan agar perpindahan soal Endless Streak terasa instan.
- Alt text gambar tidak membocorkan nama Echo saat soal masih berlangsung.

---

## 6. Tahapan Development (Roadmap)

1. **Fase 0 — Setup Repository & Project**
   - Inisialisasi Git & push ke GitHub.
   - Scaffold Vite + React + TypeScript + Tailwind CSS.
   - Setup auto-deploy ke Cloudflare Pages.
2. **Fase 1 — Skrip Scraper & Dataset**
   - Buat skrip pengumpul data di folder `scripts/` untuk menggabungkan data `wuthering.gg` + `encore.moe` (EN & ID) dan mengunduh gambar resolusi terbaik → WebP.
   - Validasi integritas `echoes.json` & `sonata-sets.json`.
3. **Fase 2 — Core Gameplay (4 Mode)**
   - Bangun shell UI minimalis ala WuWa + switcher bahasa `EN`/`ID`.
   - Implementasi Mode 2 (Multiple Choice — Endless).
   - Implementasi Mode 3 (Tebak Gambar + Fuse.js — Endless).
   - Implementasi Mode 4 (Tebak Sonata Set Easy/Hard — Endless + Skor Akumulasi).
   - Implementasi Mode 1 (Echo Wordle gaya Loldle — Daily Challenge + Share Emoji).
4. **Fase 3 — Polish & Launch**
   - Statistik lokal (`localStorage`), audit aksesibilitas & performa mobile, lalu deploy versi publik v1.0.
