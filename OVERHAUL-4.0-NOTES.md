# DL Akun Manager — Design System 4.0 (Putih ala Gambar 2)

Menggantikan palet 3.0. Bahasa visual mengikuti gambar referensi yang dikirim Vivi
(8 layar: Beranda, Pesan, Kontak, Browser, Saya, Pengaturan, Pindah Cepat, empty state),
dengan satu perubahan yang diminta Vivi: **latar belakang PUTIH**, bukan gelap seperti di gambar.
Mode gelap tetap ada sebagai versi gelap gambar referensi (navy + gradien ungu-biru).

## Prinsip beku (tidak boleh dilanggar)

- Tidak menghapus fitur.
- Tidak mengganti mekanisme login.
- Tidak mengubah sistem cookies.
- Tidak mengubah API dan koneksi.
- Tidak mengubah fungsi tombol maupun event handler.
- Tidak menghilangkan submenu atau opsi pengaturan.
- Fokus pada layout, navigasi, komponen visual, dan pengalaman pengguna.

## Yang diubah di paket ini

**`src/styles.css`** — lapisan baru "DL DESIGN SYSTEM 4.0" di akhir file
(menggantikan palet 3.0; token radius/jarak dari 3.0 tetap dipakai):

- Latar putih (`#ffffff`, stage `#f8fafc`), teks hampir-hitam `#0F172A`.
- Primer **gradien ungu-biru** `linear-gradient(135deg, #7C3AED, #2563EB)` untuk tombol
  utama, chip aktif, tab aktif, ikon empty state, dan banner sambutan.
- Kartu putih membulat 20–24px dengan bayangan lembut di semua layar:
  daftar akun/chat/kontak, pengaturan, Saya, modal, dan dasbor.
- Search bar berbentuk pill, filter berbentuk chip, navigasi bawah putih
  dengan item aktif berwarna primer.
- Dasbor Ringkasan mendapat banner sambutan gradien "Selamat Datang! —
  Kelola akun AI Anda dengan mudah dan aman" di atas kartu KPI yang sudah ada.

**`src/main.ts`** — SATU perubahan presentasi saja, di modal dasbor:
banner sambutan di atas (tidak ada ID, `data-*`, fungsi, atau handler yang
diubah; angka KPI dan tombol tetap memakai data asli, bukan angka contoh).

## Yang TIDAK diubah / batas jujur

- Aplikasi ini **tidak punya halaman Beranda** — yang ada adalah tab Pesan,
  Browser, Kontak, dan Saya, plus Dasbor sebagai modal Ringkasan. Layar
  "Selamat Datang!" di gambar referensi diterapkan sebagai banner di modal
  Dasbor tersebut, bukan sebagai tab baru. Menambah tab Beranda berarti
  mengubah navigasi — itu pekerjaan terpisah, perlu persetujuan Vivi.
- Angka statistik di gambar referensi (12 Akun, 5 Agen, 3) adalah contoh.
  Angka di aplikasi tetap angka asli dari akun Vivi (total akun, tersedia,
  terbatas, cookie kedaluwarsa).
- Ilustrasi robot di banner gambar referensi tidak disertakan — tidak ada
  aset gambar itu di proyek, dan menambahkannya butuh aset baru.
- Screenshot di `docs/screenshots/` masih tampilan lama.

## Verifikasi

- `npm run build` — lihat hasil di GitHub Actions (Build installers, debug);
  itu bukti nyata Rust/Android/iOS tetap terkompilasi.
- Cek manual setelah install: buka tiap tab (Pesan, Browser, Kontak, Saya),
  buka Dasbor Ringkasan, ganti tema terang/gelap, zoom 70% dan 150%.
