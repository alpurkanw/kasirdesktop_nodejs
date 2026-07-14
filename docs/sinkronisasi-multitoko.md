# Rekomendasi Sinkronisasi Multi-Toko (POS Kasir)

## Tujuan

- Kasir tetap bisa transaksi saat offline.
- Owner dapat melihat data lintas toko dari dashboard pusat.
- Stok bisa dipantau lintas cabang dan disiapkan untuk fitur transfer stok.

## Arsitektur yang Direkomendasikan

1. Desktop app (Electron) menyimpan data operasional di SQLite lokal per toko.
2. Semua perubahan penting (transaksi, stok, setting pajak, discount policy) dicatat ke tabel outbox.
3. Sync worker di aplikasi mengirim batch outbox ke API pusat saat internet tersedia.
4. API pusat menyimpan data per tenant (owner) dan per store, lalu menyiapkan agregasi laporan.
5. Dashboard owner membaca data pusat untuk monitoring transaksi, stok, dan audit diskon.

## Struktur Data Minimum

- Tenant: pemilik bisnis.
- Store: cabang toko.
- User: role owner, admin, kasir.
- Product dan StockLedger: pergerakan stok masuk, keluar, adjustment, transfer.
- Transaction dan TransactionItem: penjualan beserta item.
- Payment: CASH, QRIS manual, TRANSFER, CC.
- DiscountAudit: siapa memberi diskon, jenis diskon, nominal, alasan.
- TaxSetting: nilai pajak aktif yang dipakai pada saat transaksi.

## Aturan Bisnis dari Requirement

- Mata uang hanya IDR.
- Pajak diatur di menu setting dan dihitung dari total belanja.
- Diskon bisa per item atau di akhir checkout.
- Diskon checkout mendukung dua mode: persentase dan nominal.
- Batas maksimum diskon diatur admin/owner dan harus diaudit di laporan.
- Laporan harus bisa periode tanggal: harian, mingguan, bulanan, tahunan, custom range.
- Export laporan difokuskan ke format Excel.
- Thermal printer mengikuti printer yang dikenali oleh Windows (LAN/WiFi/Bluetooth melalui driver OS).

## Keputusan Stack Sinkronisasi

- Backend sinkronisasi: PHP native.
- Database pusat: MySQL.
- Endpoint utama: push event sinkronisasi dan export laporan transaksi Excel.

## Strategi Conflict Resolution

- Gunakan version number + updated_at pada entitas yang disinkronkan.
- Untuk stok, gunakan ledger append-only agar tidak kehilangan histori.
- Konflik setting diselesaikan last-write-wins dengan audit log.
- Konflik stok diselesaikan berdasarkan urutan event ledger dari server.

## Rencana Implementasi Bertahap

1. Tahap 1: local-first POS (transaksi, stok, laporan lokal).
2. Tahap 2: outbox + background sync + retry policy.
3. Tahap 3: API pusat + dashboard owner multi-toko.
4. Tahap 4: inventory transfer antar toko.

## Catatan Teknis

- Untuk SQLite desktop, gunakan driver yang stabil untuk Electron (misalnya better-sqlite3) dan jalankan query di main process.
- Sinkronisasi dilakukan melalui preload bridge agar renderer tidak memegang akses DB langsung.
- Simpan ID unik global (UUID/ULID) agar aman saat merge dari banyak toko.
