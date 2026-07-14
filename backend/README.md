# Backend POS Sync (PHP Native + MySQL)

Backend ini disiapkan untuk sinkronisasi data transaksi dari desktop app ke server pusat serta export laporan transaksi ke format Excel.

## Requirement

- PHP 7.4+
- MySQL 8+
- Composer (opsional jika ingin aktifkan export Excel)

## Setup

1. Masuk ke folder backend.
2. Jalankan composer install.
3. Copy config/config.example.php menjadi config/config.php lalu isi kredensial DB.
4. Import file sql/schema.sql ke database MySQL.
5. Jalankan server lokal:
   D:\\xampp\\php\\php.exe -S 127.0.0.1:8080 -t public

## Endpoint

- GET /health
- POST /api/sync/push
- GET /api/reports/transactions.xlsx?tenant_id=...&store_id=...&start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
- GET /api/transactions?tenant_id=...&store_id=...&start_date=YYYY-MM-DD&end_date=YYYY-MM-DD&page=1&limit=20
- GET /api/transactions/{transaction_id}

## Catatan Bisnis

- Metode bayar yang disiapkan: CASH, QRIS, TRANSFER, CC.
- Diskon checkout mendukung persen dan nominal.
- Tax diambil dari setting tenant.
- Laporan difokuskan ke export Excel sesuai requirement.
