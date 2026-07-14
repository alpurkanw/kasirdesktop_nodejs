<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Response;
use PDO;
use Throwable;

final class MonitoringController
{
    /** @var PDO */
    private $db;

    public function __construct(PDO $db)
    {
        $this->db = $db;
    }

    public function listTransactions(): void
    {
        $tenantId = (string) ($_GET['tenant_id'] ?? '');
        $storeId = (string) ($_GET['store_id'] ?? '');
        $startDate = (string) ($_GET['start_date'] ?? '');
        $endDate = (string) ($_GET['end_date'] ?? '');
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $limit = max(1, min(100, (int) ($_GET['limit'] ?? 20)));

        if ($tenantId === '') {
            Response::json([
                'ok' => false,
                'message' => 'tenant_id wajib diisi',
            ], 422);
            return;
        }

        $offset = ($page - 1) * $limit;

        try {
            $where = ' WHERE tx.tenant_id = :tenant_id';
            $params = [':tenant_id' => $tenantId];

            if ($storeId !== '') {
                $where .= ' AND tx.store_id = :store_id';
                $params[':store_id'] = $storeId;
            }

            if ($startDate !== '') {
                $where .= ' AND tx.tx_time >= :start_time';
                $params[':start_time'] = $startDate . ' 00:00:00';
            }

            if ($endDate !== '') {
                $where .= ' AND tx.tx_time <= :end_time';
                $params[':end_time'] = $endDate . ' 23:59:59';
            }

            $countSql = 'SELECT COUNT(*) AS total FROM transactions tx' . $where;
            $countStmt = $this->db->prepare($countSql);
            $countStmt->execute($params);
            $total = (int) (($countStmt->fetch()['total'] ?? 0));

            $listSql = 'SELECT
                            tx.id,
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
                        FROM transactions tx'
                . $where
                . ' ORDER BY tx.tx_time DESC LIMIT :limit OFFSET :offset';

            $listStmt = $this->db->prepare($listSql);
            foreach ($params as $key => $value) {
                $listStmt->bindValue($key, $value);
            }
            $listStmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            $listStmt->bindValue(':offset', $offset, PDO::PARAM_INT);
            $listStmt->execute();

            Response::json([
                'ok' => true,
                'pagination' => [
                    'page' => $page,
                    'limit' => $limit,
                    'total' => $total,
                ],
                'data' => $listStmt->fetchAll(),
            ]);
        } catch (Throwable $exception) {
            Response::json([
                'ok' => false,
                'message' => 'Gagal mengambil data transaksi',
                'error' => $exception->getMessage(),
            ], 500);
        }
    }

    public function transactionDetail(string $transactionId): void
    {
        if ($transactionId === '') {
            Response::json([
                'ok' => false,
                'message' => 'transaction_id wajib diisi',
            ], 422);
            return;
        }

        try {
            $txStmt = $this->db->prepare(
                'SELECT
                    tx.id,
                    tx.tenant_id,
                    tx.store_id,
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
                    tx.cashier_user_id
                 FROM transactions tx
                 WHERE tx.id = :id
                 LIMIT 1'
            );
            $txStmt->execute([':id' => $transactionId]);
            $tx = $txStmt->fetch();

            if (!$tx) {
                Response::json([
                    'ok' => false,
                    'message' => 'Transaksi tidak ditemukan',
                ], 404);
                return;
            }

            $itemsStmt = $this->db->prepare(
                'SELECT
                    ti.id,
                    ti.product_id,
                    ti.product_name,
                    ti.qty,
                    ti.price,
                    ti.item_discount_type,
                    ti.item_discount_value,
                    ti.item_discount_amount,
                    ti.line_total
                 FROM transaction_items ti
                 WHERE ti.transaction_id = :transaction_id
                 ORDER BY ti.id ASC'
            );
            $itemsStmt->execute([':transaction_id' => $transactionId]);

            $discountStmt = $this->db->prepare(
                'SELECT
                    da.id,
                    da.discount_scope,
                    da.discount_type,
                    da.discount_value,
                    da.approved_by_user_id,
                    da.reason,
                    da.created_at
                 FROM discount_audits da
                 WHERE da.transaction_id = :transaction_id
                 ORDER BY da.id ASC'
            );
            $discountStmt->execute([':transaction_id' => $transactionId]);

            Response::json([
                'ok' => true,
                'data' => [
                    'transaction' => $tx,
                    'items' => $itemsStmt->fetchAll(),
                    'discount_audits' => $discountStmt->fetchAll(),
                ],
            ]);
        } catch (Throwable $exception) {
            Response::json([
                'ok' => false,
                'message' => 'Gagal mengambil detail transaksi',
                'error' => $exception->getMessage(),
            ], 500);
        }
    }
}
