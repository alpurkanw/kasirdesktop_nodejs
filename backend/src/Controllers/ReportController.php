<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Response;
use PDO;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Throwable;

final class ReportController
{
    /** @var PDO */
    private $db;

    public function __construct(PDO $db)
    {
        $this->db = $db;
    }

    public function exportTransactionsExcel(): void
    {
        if (!class_exists(Spreadsheet::class)) {
            Response::json([
                'ok' => false,
                'message' => 'Dependency Excel belum terpasang. Jalankan composer install di folder backend.',
            ], 500);
            return;
        }

        $tenantId = (string) ($_GET['tenant_id'] ?? '');
        $storeId = (string) ($_GET['store_id'] ?? '');
        $startDate = (string) ($_GET['start_date'] ?? '');
        $endDate = (string) ($_GET['end_date'] ?? '');

        if ($tenantId === '' || $startDate === '' || $endDate === '') {
            Response::json([
                'ok' => false,
                'message' => 'tenant_id, start_date, end_date wajib diisi',
            ], 422);
            return;
        }

        try {
            $sql = 'SELECT
                        tx.invoice_no,
                        tx.tx_time,
                        tx.subtotal,
                        tx.item_discount_total,
                        tx.checkout_discount_type,
                        tx.checkout_discount_value,
                        tx.checkout_discount_amount,
                        tx.tax_percent,
                        tx.tax_amount,
                        tx.grand_total,
                        tx.payment_method,
                        tx.cashier_user_id,
                        tx.store_id
                    FROM transactions tx
                    WHERE tx.tenant_id = :tenant_id
                      AND tx.tx_time BETWEEN :start_time AND :end_time';

            if ($storeId !== '') {
                $sql .= ' AND tx.store_id = :store_id';
            }

            $sql .= ' ORDER BY tx.tx_time ASC';

            $stmt = $this->db->prepare($sql);
            $params = [
                ':tenant_id' => $tenantId,
                ':start_time' => $startDate . ' 00:00:00',
                ':end_time' => $endDate . ' 23:59:59',
            ];

            if ($storeId !== '') {
                $params[':store_id'] = $storeId;
            }

            $stmt->execute($params);
            $rows = $stmt->fetchAll();

            $sheet = new Spreadsheet();
            $active = $sheet->getActiveSheet();
            $active->setTitle('Transaksi');

            $headers = [
                'No Invoice',
                'Waktu Transaksi',
                'Subtotal',
                'Diskon Item',
                'Tipe Diskon Checkout',
                'Nilai Diskon Checkout',
                'Nominal Diskon Checkout',
                'Pajak (%)',
                'Nominal Pajak',
                'Grand Total',
                'Metode Pembayaran',
                'Kasir',
                'Toko',
            ];

            $column = 1;
            foreach ($headers as $header) {
                $active->setCellValueByColumnAndRow($column, 1, $header);
                $column++;
            }

            $rowNumber = 2;
            foreach ($rows as $row) {
                $active->setCellValue("A{$rowNumber}", $row['invoice_no']);
                $active->setCellValue("B{$rowNumber}", $row['tx_time']);
                $active->setCellValue("C{$rowNumber}", (float) $row['subtotal']);
                $active->setCellValue("D{$rowNumber}", (float) $row['item_discount_total']);
                $active->setCellValue("E{$rowNumber}", (string) $row['checkout_discount_type']);
                $active->setCellValue("F{$rowNumber}", (float) $row['checkout_discount_value']);
                $active->setCellValue("G{$rowNumber}", (float) $row['checkout_discount_amount']);
                $active->setCellValue("H{$rowNumber}", (float) $row['tax_percent']);
                $active->setCellValue("I{$rowNumber}", (float) $row['tax_amount']);
                $active->setCellValue("J{$rowNumber}", (float) $row['grand_total']);
                $active->setCellValue("K{$rowNumber}", (string) $row['payment_method']);
                $active->setCellValue("L{$rowNumber}", (string) $row['cashier_user_id']);
                $active->setCellValue("M{$rowNumber}", (string) $row['store_id']);
                $rowNumber++;
            }

            $fileName = sprintf('laporan-transaksi-%s-%s.xlsx', $startDate, $endDate);
            header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            header('Content-Disposition: attachment; filename="' . $fileName . '"');
            header('Cache-Control: max-age=0');

            $writer = new Xlsx($sheet);
            $writer->save('php://output');
        } catch (Throwable $exception) {
            Response::json([
                'ok' => false,
                'message' => 'Gagal export laporan Excel',
                'error' => $exception->getMessage(),
            ], 500);
        }
    }
}
