# Sparepart Management System (UI Prototype)

Prototype UI sistem manajemen persediaan dan transfer stok untuk jaringan toko sparepart otomotif.

## Peran sistem

- **Pusat Bekasi**: master barang, supplier, pengadaan, stok pusat, pemantauan cabang, dan distribusi.
- **Toko cabang**: stok lokal, permintaan barang, pengiriman, penerimaan, dan penjualan pelanggan.
- Cabang: Jakarta, Semarang, Surabaya, Bandung, Malang.

## Teknologi

- Node.js
- Express.js
- EJS
- HTML, CSS, JavaScript
- Lucide icons melalui CDN
- Mongoose disiapkan untuk integrasi MongoDB berikutnya

## Menjalankan aplikasi

1. Instal Node.js versi LTS.
2. Ekstrak ZIP.
3. Buka terminal pada folder proyek.
4. Jalankan:

   ```bash
   npm install
   ```

5. Salin `.env.example` menjadi `.env`.
6. Untuk tahap UI, biarkan `USE_MONGODB=false`.
7. Jalankan:

   ```bash
   npm run dev
   ```

8. Buka `http://localhost:3000`.

## Menguji mode pusat dan cabang

- Pusat: `http://localhost:3000/?role=pusat`
- Toko Semarang: `http://localhost:3000/?role=cabang&branch=Semarang`
- Toko Jakarta: `http://localhost:3000/?role=cabang&branch=Jakarta`

Gunakan pilihan mode di sidebar untuk berpindah tampilan prototype.

## Halaman tersedia

- Dashboard
- Master barang
- Persediaan
- Permintaan barang
- Pengiriman
- Penerimaan
- Penjualan
- Supplier
- Pengadaan
- Data cabang
- Laporan

## Catatan penting

Versi ini adalah **prototype UI dengan data dummy**. Form permintaan hanya mendemonstrasikan alur tampilan dan belum menyimpan data ke MongoDB. Login, autentikasi, otorisasi produksi, validasi stok, API bisnis, dan sinkronisasi antar-server belum diimplementasikan.

Koneksi Mongoose tersedia sebagai kerangka opsional. Jangan mengaktifkan `USE_MONGODB=true` sebelum mengisi `MONGODB_URI` yang benar dan menyiapkan konfigurasi keamanan.

Jangan menaruh kredensial MongoDB pada kode frontend. Semua koneksi database harus dilakukan dari backend.
