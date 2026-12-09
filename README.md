# DL Akun Manager

<p align="center">
  <img src="public/logos/app-logo.png" alt="DL Akun Manager" width="120" />
</p>

<p align="center">
  <strong>Satu aplikasi untuk semua akun AI kamu.</strong><br />
  Pindah akun secepat ketuk jari, tiap akun tetap terpisah, dan semua AI bisa diajak ngobrol bareng dalam satu grup.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Android%20%7C%20iOS-blue" alt="Platform" />
  <img src="https://img.shields.io/badge/bahasa-Indonesia%20%7C%20English-green" alt="Bahasa" />
  <img src="https://img.shields.io/badge/dibangun%20dengan-Tauri%202-orange" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/lisensi-Apache%202.0-lightgrey" alt="Lisensi" />
</p>

---

## ✨ Kenapa DL Akun Manager?

Punya banyak akun AI tapi capek bolak-balik login, buka tutup browser, dan kehilangan jejak chat?

**DL Akun Manager** mengumpulkan semuanya dalam satu tempat:

- 🔀 **Pindah akun instan** — satu ketuk di Bilah Pindah Cepat, atau `Ctrl/⌘ + 1–9`. Tanpa login ulang.
- 🛡️ **Tiap akun terisolasi** — sesi, cookie, dan data tiap akun terpisah penuh. Akun kerja, akun pribadi, dan akun cadangan tidak saling tercampur.
- 👥 **Ngobrol bareng banyak AI** — gabungkan beberapa akun dalam satu grup chat, kirim satu pertanyaan, dan bandingkan jawabannya sekaligus.
- 🌐 **Browser di dalam aplikasi** — buka halaman apa pun tanpa pindah aplikasi, lengkap dengan bilah alamat, tombol kembali/maju, dan unduhan.
- 🇮🇩 **Antarmuka Bahasa Indonesia** — semua menu, tombol, dan panduan sudah berbahasa Indonesia. English juga tersedia.

> Cocok untuk kreator, peneliti, pelajar, pebisnis, dan siapa pun yang memakai banyak akun AI setiap hari.

---

## 🌙 Premium Dark UI 2.0 — Tampilan Baru

Tampilan HP kini jauh lebih premium dan nyaman dipakai lama:

- **Header brand baru** — monogram DL dengan label AI ACCOUNT HUB.
- **Search bar rounded** — pencarian akun dan chat dengan kontras premium.
- **Filter jadi chip horizontal** — filter provider dan filter akun lebih cepat disentuh dan digeser.
- **Pindah Cepat jadi panel terpisah** — area pindah akun kini punya panel sendiri dengan border dan surface gelap yang tegas.
- **Empty state kartu terpusat** — saat belum ada chat, tampil kartu rapi dengan ikon, tipografi, dan tombol aksi yang jelas.
- **Daftar percakapan panel rounded** — tiap percakapan dalam panel membulat dengan pemisah halus.
- **Navigasi bawah floating dock** — bilah bawah mengambang dengan indikator tab aktif yang mudah dilihat.
- **Palet navy gelap, aksen ungu-biru** — gelap yang elegan, nyaman di mata, dan tetap terasa premium.

Semua perubahan ini hanya pada tampilan — cara memakai akun, grup, browser, kontak, dan pengaturan tetap sama seperti sebelumnya.

---

## 🤍 Design System 4.0 — Putih dengan Gradien Ungu-Biru

Rombak tampilan menyeluruh mengikuti desain referensi, dengan latar belakang putih — tanpa mengubah satu pun fitur, login, cookie, API, tombol, atau pengaturan:

- **Latar putih bersih** — permukaan putih, teks hampir-hitam dengan kontras tinggi, mudah dibaca.
- **Gradien ungu-biru** — tombol utama, chip aktif, tab aktif, dan banner sambutan memakai gradien ungu ke biru.
- **Kartu membulat besar** — daftar akun, chat, kontak, pengaturan, dan modal memakai radius 20–24px dengan bayangan lembut, sama di semua layar, desktop maupun mobile.
- **Dasbor "Selamat Datang!"** — banner sambutan gradien di atas kartu KPI, alert tampil sebagai kartu bersih, dan filter berbentuk pill.

Detail lengkap: `OVERHAUL-4.0-NOTES.md`.

---

## 🚀 Fitur Unggulan

| Fitur | Yang kamu dapatkan |
| --- | --- |
| **Pindah Akun Cepat** | Chip akun di bilah atas, filter akun, dan pintasan keyboard. Akun yang sedang dipakai selalu terlihat jelas. |
| **Grup Multi-AI** | Mode Paralel, Tinjauan, dan Relai. Sebut anggota dengan `@anggota`, `@saluran`, atau `@semua`. |
| **Browser In-App** | WebView milik aplikasi sendiri (Android & iOS), bilah alamat kapsul, tombol kembali/maju/muat ulang/tutup, dan unduhan langsung ke folder Download. |
| **Konteks & Skill Bersama** | Atur konteks dan skill grup sekali, dipakai semua anggota. Catatan bersama tersimpan rapi. |
| **Buku Catatan Global** | Catatan Markdown yang bisa dibaca dan ditulis AI di chat tunggal maupun grup, tersinkronisasi antar perangkat. |
| **Sinkronisasi Terenkripsi** | Transfer LAN lewat QR (AES-256-GCM), WebDAV / Gist / Cloudflare Worker, dan cadangan terenkripsi `.dlam`. |
| **Proxy Pool & Jalur Ganda** | Proxy per akun, langganan Clash/Base64, `vmess / vless / ss / trojan / hysteria2 / tuic`, rotasi otomatis saat koneksi gagal. |
| **Pendamping Chrome** | Ekstensi di `browser-extension/` membuat akun di aplikasi bisa mengendalikan Chrome lewat jembatan lokal yang aman. |
| **Tampilan Nyaman** | Tema gelap premium, skala tampilan 70%–150%, notifikasi & suara, pintasan global, dan mode tray. |

---

## 🤖 Layanan yang Didukung

| Layanan | Keterangan |
| --- | --- |
| **Muse · Meta** | Sesi terisolasi, kanal protokol native, detail kuota |
| **Hark** | Protokol native, login PKCE, sinkronisasi batas harian/bulanan |
| **Cue (`cue.im`)** | RPC native + Socket.IO, login Google OAuth, multi-peran |
| **Xiaodou (Doubao)** | Protokol native, login SMS / QR / Cookie |
| **ChatGPT · Dot** | OAuth OpenAI PKCE, batas 5 jam/mingguan, saldo Credits |
| **API / CLI / situs kustom** | API kompatibel OpenAI, CLI lokal, situs ChatGPT / Claude / Gemini |

Satu pertanyaan, banyak sudut pandang. Bandingkan jawaban Muse, ChatGPT, dan AI lainnya — tanpa ganti-ganti aplikasi.

---

## 📱 Lihat Tampilannya

| Grup Multi-AI | Chat di HP | Akun di macOS |
| --- | --- | --- |
| ![Grup Multi-AI](docs/screenshots/desktop-group-chat.png) | ![Chat di HP](docs/screenshots/android-muse-chat.png) | ![Akun di macOS](docs/screenshots/macos-muse.png) |

| Ringkasan Akun | Pengaturan |
| --- | --- |
| ![Ringkasan Akun](docs/screenshots/desktop-v05-overview.png) | ![Pengaturan](docs/screenshots/desktop-v05-settings-general.png) |

---

## ⚡ Mulai dalam 3 Langkah

1. **Tambah akun** — buka aplikasi, ketuk tombol **+**, lalu login seperti biasa di layanan masing-masing.
2. **Pindah akun** — ketuk chip akun di Bilah Pindah Cepat. Selesai, langsung ngobrol.
3. **Buat grup multi-AI** — buka **Kontak → Grup Multi-AI +**, pilih anggota, kirim pesan, dan sebut `@anggota` bila perlu.

Pengaturan ada di kiri bawah (desktop) atau tab **Saya → Pengaturan Aplikasi** (HP). Bahasa default **Bahasa Indonesia** — ganti kapan saja di **Pengaturan → Bahasa Antarmuka**.

---

## 📦 Membangun APK Android (GitHub Actions)

Tidak butuh Android Studio maupun keystore untuk versi debug.

### Versi debug — paling cepat, tanpa keystore

1. Buat repo baru di GitHub, tanpa README.
2. Upload seluruh isi folder ini ke repo tersebut. Pastikan `package.json` dan folder `.github` ada di root.
3. Buka tab **Actions** → workflow **Build installers** → **Run workflow** → pilih `android_variant: debug` → **Run workflow**.
4. Tunggu sampai hijau (sekitar 10–30 menit untuk build pertama), lalu unduh artifact **`android-arm64-debug`** dan install `account-manager-debug.apk` di HP.

### Versi release — bertanda tangan, untuk pemakaian jangka panjang

1. Buat keystore dan simpan 4 secret di repo (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) — **jangan pernah membagikan keystore atau passwordnya ke siapa pun.**
2. Jalankan workflow yang sama dengan `android_variant: release`, lalu unduh artifact release-nya.
3. **Penting:** APK debug dan release memakai tanda tangan berbeda sehingga tidak bisa saling menimpa. Sebelum uninstall versi debug, export dulu cadangan `.dlam` dari dalam aplikasi (**Saya → Sinkronisasi terenkripsi → Cadangan terenkripsi**), lalu setelah install versi release, impor cadangan tersebut.

Fitur **Periksa pembaruan** di dalam aplikasi akan mengarah ke Release repo ini — publikasikan Release di repo ini agar pembaruan otomatis menemukan versi baru.

### Desktop & iOS

Workflow yang sama juga membangun **macOS (DMG)** dan **Windows (installer NSIS)**, serta **iOS (IPA tanpa tanda tangan)**. Semua artifact tersedia di tab Actions setelah build selesai.

---

## 💾 Cadangan & Pindah Perangkat

Datamu milikmu sepenuhnya. Sebelum ganti HP atau uninstall aplikasi:

1. Buka **Saya → Sinkronisasi terenkripsi → Cadangan terenkripsi**.
2. Simpan file `.dlam` di tempat yang aman.
3. Di perangkat baru, impor file `.dlam` tersebut — semua akun, grup, dan catatan kembali seperti semula.

> Identifier aplikasi: `com.dl.akunmanager`

---

## 🔒 Privasi & Keamanan

- **Isolasi native per akun** — WKWebsiteDataStore di Apple, WebView2 di Windows, MULTI_PROFILE WebView di Android.
- **Enkripsi ujung ke ujung** — sinkronisasi dan cadangan memakai AES-256-GCM.
- **Tanpa pelacakan** — tidak ada iklan, tidak ada analitik tersembunyi.
- **Kamu yang pegang kunci** — keystore, cadangan, dan proxy sepenuhnya di bawah kendalimu.

---

## 🗂️ Struktur Proyek

- `src/` — antarmuka aplikasi (TypeScript + CSS), termasuk `src/locales/id.ts` dan `src/i18n.ts`
- `src-tauri/` — backend Rust/Tauri, termasuk plugin `account-session` (Android/iOS native)
- `browser-extension/` — ekstensi Pendamping Chrome
- `relay-worker/` — worker Cloudflare opsional untuk sinkronisasi cloud
- `docs/screenshots/` — tangkapan layar tampilan aplikasi

---

## ❓ Pertanyaan yang Sering Ditanyakan

**Apakah bisa dipakai di HP dan laptop sekaligus?**
Bisa. Aplikasi tersedia untuk Android, iOS, macOS, dan Windows. Sinkronkan antar perangkat lewat cadangan `.dlam` atau sinkronisasi terenkripsi.

**Apakah akun saya aman kalau pindah HP?**
Aman, selama kamu sudah mengekspor cadangan `.dlam` sebelum uninstall. Tanpa cadangan, data di HP lama tidak bisa dipindahkan.

**Apakah perlu keystore untuk coba-coba?**
Tidak. Versi debug tidak butuh keystore sama sekali. Keystore hanya diperlukan untuk versi release bertanda tangan.

**Bahasa apa saja yang tersedia?**
Bahasa Indonesia (default) dan English. Ganti di **Pengaturan → Bahasa Antarmuka**.

---

## 📄 Lisensi

Lihat `LICENSE` (Apache License 2.0).

---

<p align="center">
  <strong>DL Akun Manager</strong> — semua akun AI kamu, satu tempat, satu ketuk. 🚀
</p>
