# DL Akun Manager — Design System 3.0 (Terang & Mudah Dibaca)

## Prinsip beku (tidak boleh dilanggar)

- Tidak menghapus fitur.
- Tidak mengganti mekanisme login.
- Tidak mengubah sistem cookies.
- Tidak mengubah API dan koneksi.
- Tidak mengubah fungsi tombol maupun event handler.
- Tidak menghilangkan submenu atau opsi pengaturan.
- Fokus pada layout, navigasi, komponen visual, dan pengalaman pengguna.

## Yang diubah di paket ini (Fase 1)

**Hanya `src/styles.css` — `src/main.ts` TIDAK BERUBAH (0 diff).**
Artinya: tidak ada satu pun ID, `data-*`, fungsi, login, cookie, API, atau event handler yang berubah. Semua perubahan adalah lapisan CSS baru di akhir `styles.css` ("DL DESIGN SYSTEM 3.0").

Isi lapisan itu:

### A. Token baru
- Palet **Terang Bersih** (pilihan perancang): latar `#F3F6FB`, permukaan putih, teks `#0F172A` (kontras tinggi), primer biru vivid `#0B63E5`, aksen ungu `#7C3AED`, sukses `#059669`, bahaya `#DC2626`.
- Mode gelap dipertahankan, tapi primernya dicerahkan ke `#60A5FA` dan teks ke `#F8FAFC` supaya tetap mudah dibaca.
- Token radius baru: 8 / 12 / 16 / 20 px + pill; token jarak 4–24 px; bayangan lembut sm/md/lg.
- Font: stack sistem, ukuran dasar naik dari 13.5px ke **14.5px**, line-height 1.55, judul tebal 700.

### B. Shell & navigasi (desktop + mobile)
- Rail desktop lebih lega (68px → 76px), tombol rail membulat, kolom tengah putih bersih, stage terang.
- Navigasi bawah mobile (floating dock) dipertegas: item aktif berlatar primer-soft, label tebal.

### C. Dasbor (modal Ringkasan)
- Kartu KPI: angka 30px tebal, label huruf kapital kecil, garis atas berwarna per status (hijau / kuning / merah), grid 4 kolom (2 kolom di HP).
- Alert jadi kartu bersih, filter jadi chip pill, tabel dibungkus kartu dengan header yang jelas.

### D. Chat, daftar, tombol, input, modal, pengaturan
- Daftar akun/chat/kontak: kartu membulat 12px, hover berbatas, aktif berbayang.
- Tombol primer biru vivid, tombol biasa putih berbatas; input fokus dengan ring primer.
- Modal & kartu pengaturan membulat 20px dengan bayangan besar; tab aktif berlatar primer.
- Gelembung chat, komposer, header chat, browser, kontak, catatan, dan pool ikut memakai token yang sama.
- Scrollbar, empty state, dan toast diperhalus. Dukungan `prefers-reduced-motion` dipertahankan.

## Yang BELUM diubah (fase berikutnya)

- Struktur markup di `main.ts` (misalnya dasbor menjadi halaman, bukan modal) — itu Fase 3 markup, perlu persetujuan terpisah karena menyentuh template.
- Screenshot di `docs/screenshots/` masih tampilan lama — perbarui setelah rombak visual disetujui Vivi.
- Folder `com/ldjx` di plugin Android — bukan bagian UI, dicek terpisah.

## Verifikasi

- `diff src/main.ts` terhadap Premium Dark UI 2.0 = 0 (tidak ada perubahan logika).
- `npm run build` — lihat hasil di GitHub Actions (Build installers, debug); itu bukti nyata Rust/Android/iOS tetap terkompilasi.
- Cek manual setelah install: buka tiap tab (Pesan, Browser, Kontak, Saya), buka Dasbor Ringkasan, ganti tema terang/gelap, zoom 70% dan 150%.
