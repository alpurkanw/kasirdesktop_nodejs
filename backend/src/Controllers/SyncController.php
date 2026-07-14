<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Response;
use PDO;
use Throwable;

final class SyncController
{
    /** @var PDO */
    private $db;

    public function __construct(PDO $db)
    {
        $this->db = $db;
    }

    public function push(): void
    {
        $raw = file_get_contents('php://input');
        $payload = json_decode($raw ?: '{}', true);

        if (!is_array($payload)) {
            Response::json(['ok' => false, 'message' => 'Invalid JSON payload'], 400);
            return;
        }

        $tenantId = (string) ($payload['tenant_id'] ?? '');
        $storeId = (string) ($payload['store_id'] ?? '');
        $events = $payload['events'] ?? [];

        if ($tenantId === '' || $storeId === '' || !is_array($events)) {
            Response::json([
                'ok' => false,
                'message' => 'tenant_id, store_id, dan events wajib diisi'
            ], 422);
            return;
        }

        try {
            $this->db->beginTransaction();

            $eventStmt = $this->db->prepare(
                'INSERT INTO sync_events (event_id, tenant_id, store_id, aggregate_type, aggregate_id, event_type, payload_json, event_time)
                 VALUES (:event_id, :tenant_id, :store_id, :aggregate_type, :aggregate_id, :event_type, :payload_json, :event_time)
                 ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json), event_time = VALUES(event_time)'
            );

            $processed = 0;
            foreach ($events as $event) {
                if (!is_array($event)) {
                    continue;
                }

                $eventId = (string) ($event['event_id'] ?? '');
                if ($eventId === '') {
                    continue;
                }

                $aggregateType = (string) ($event['aggregate_type'] ?? 'unknown');
                $aggregateId = (string) ($event['aggregate_id'] ?? '');
                $eventType = (string) ($event['event_type'] ?? 'unknown');
                $eventTime = (string) ($event['event_time'] ?? gmdate('Y-m-d H:i:s'));
                $eventPayload = is_array($event['payload'] ?? null) ? $event['payload'] : [];

                $eventStmt->execute([
                    ':event_id' => $eventId,
                    ':tenant_id' => $tenantId,
                    ':store_id' => $storeId,
                    ':aggregate_type' => $aggregateType,
                    ':aggregate_id' => $aggregateId,
                    ':event_type' => $eventType,
                    ':payload_json' => json_encode($eventPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                    ':event_time' => $eventTime,
                ]);

                if ($aggregateType === 'transaction' && $eventType === 'transaction.created') {
                    $this->persistTransactionEvent($tenantId, $storeId, $aggregateId, $eventPayload, $eventTime, $eventId);
                }

                $processed++;
            }

            $this->db->commit();

            Response::json([
                'ok' => true,
                'processed' => $processed,
                'message' => 'Sync push diterima'
            ]);
        } catch (Throwable $exception) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }

            Response::json([
                'ok' => false,
                'message' => 'Gagal memproses sync push',
                'error' => $exception->getMessage(),
            ], 500);
        }
    }

    private function persistTransactionEvent(
        string $tenantId,
        string $storeId,
        string $aggregateId,
        array $payload,
        string $eventTime,
        string $eventId
    ): void {
        $this->ensureTenantAndStoreExists($tenantId, $storeId);

        $transactionId = $aggregateId !== '' ? substr($aggregateId, 0, 36) : substr('trx-' . md5($eventId), 0, 36);
        $invoiceNo = (string) ($payload['invoice_no'] ?? 'INV-' . date('YmdHis'));
        $subtotal = (float) ($payload['subtotal'] ?? 0);
        $itemDiscountTotal = (float) ($payload['item_discount_total'] ?? 0);
        $checkoutDiscountType = $this->normalizeDiscountType((string) ($payload['checkout_discount_type'] ?? 'none'));
        $checkoutDiscountValue = (float) ($payload['checkout_discount_value'] ?? 0);
        $checkoutDiscountAmount = (float) ($payload['checkout_discount_amount'] ?? 0);
        $taxPercent = (float) ($payload['tax_percent'] ?? 0);
        $taxAmount = (float) ($payload['tax_amount'] ?? 0);
        $grandTotal = (float) ($payload['grand_total'] ?? 0);
        $paymentMethod = $this->normalizePaymentMethod((string) ($payload['payment_method'] ?? 'CASH'));
        $cashierUserId = substr((string) ($payload['cashier_user_id'] ?? 'system-sync'), 0, 36);

        $txStmt = $this->db->prepare(
            'INSERT INTO transactions (
                id, tenant_id, store_id, invoice_no, tx_time,
                subtotal, item_discount_total, checkout_discount_type,
                checkout_discount_value, checkout_discount_amount,
                tax_percent, tax_amount, grand_total,
                payment_method, cashier_user_id
            ) VALUES (
                :id, :tenant_id, :store_id, :invoice_no, :tx_time,
                :subtotal, :item_discount_total, :checkout_discount_type,
                :checkout_discount_value, :checkout_discount_amount,
                :tax_percent, :tax_amount, :grand_total,
                :payment_method, :cashier_user_id
            )
            ON DUPLICATE KEY UPDATE
                subtotal = VALUES(subtotal),
                item_discount_total = VALUES(item_discount_total),
                checkout_discount_type = VALUES(checkout_discount_type),
                checkout_discount_value = VALUES(checkout_discount_value),
                checkout_discount_amount = VALUES(checkout_discount_amount),
                tax_percent = VALUES(tax_percent),
                tax_amount = VALUES(tax_amount),
                grand_total = VALUES(grand_total),
                payment_method = VALUES(payment_method),
                cashier_user_id = VALUES(cashier_user_id),
                tx_time = VALUES(tx_time)'
        );

        $txStmt->execute([
            ':id' => $transactionId,
            ':tenant_id' => $tenantId,
            ':store_id' => $storeId,
            ':invoice_no' => $invoiceNo,
            ':tx_time' => $eventTime,
            ':subtotal' => $subtotal,
            ':item_discount_total' => $itemDiscountTotal,
            ':checkout_discount_type' => $checkoutDiscountType,
            ':checkout_discount_value' => $checkoutDiscountValue,
            ':checkout_discount_amount' => $checkoutDiscountAmount,
            ':tax_percent' => $taxPercent,
            ':tax_amount' => $taxAmount,
            ':grand_total' => $grandTotal,
            ':payment_method' => $paymentMethod,
            ':cashier_user_id' => $cashierUserId,
        ]);

        $this->persistTransactionItems($transactionId, $payload['items'] ?? []);
        $this->persistDiscountAudits($tenantId, $storeId, $transactionId, $payload, $cashierUserId);
    }

    private function ensureTenantAndStoreExists(string $tenantId, string $storeId): void
    {
        $tenantStmt = $this->db->prepare(
            'INSERT INTO tenants (id, name) VALUES (:id, :name)
             ON DUPLICATE KEY UPDATE name = VALUES(name)'
        );
        $tenantStmt->execute([
            ':id' => $tenantId,
            ':name' => 'Tenant ' . $tenantId,
        ]);

        $storeStmt = $this->db->prepare(
            'INSERT INTO stores (id, tenant_id, code, name) VALUES (:id, :tenant_id, :code, :name)
             ON DUPLICATE KEY UPDATE name = VALUES(name), code = VALUES(code)'
        );
        $storeStmt->execute([
            ':id' => $storeId,
            ':tenant_id' => $tenantId,
            ':code' => substr($storeId, 0, 40),
            ':name' => 'Store ' . $storeId,
        ]);
    }

    /**
     * @param mixed $items
     */
    private function persistTransactionItems(string $transactionId, $items): void
    {
        $deleteStmt = $this->db->prepare('DELETE FROM transaction_items WHERE transaction_id = :transaction_id');
        $deleteStmt->execute([':transaction_id' => $transactionId]);

        if (!is_array($items)) {
            return;
        }

        $insertStmt = $this->db->prepare(
            'INSERT INTO transaction_items (
                id, transaction_id, product_id, product_name, qty, price,
                item_discount_type, item_discount_value, item_discount_amount, line_total
            ) VALUES (
                :id, :transaction_id, :product_id, :product_name, :qty, :price,
                :item_discount_type, :item_discount_value, :item_discount_amount, :line_total
            )'
        );

        foreach ($items as $index => $item) {
            if (!is_array($item)) {
                continue;
            }

            $itemId = substr('itm-' . md5($transactionId . ':' . (string) $index), 0, 36);
            $insertStmt->execute([
                ':id' => $itemId,
                ':transaction_id' => $transactionId,
                ':product_id' => (string) ($item['productId'] ?? $item['product_id'] ?? 'unknown-product'),
                ':product_name' => (string) ($item['productName'] ?? $item['product_name'] ?? 'Unknown Product'),
                ':qty' => (float) ($item['qty'] ?? 0),
                ':price' => (float) ($item['price'] ?? 0),
                ':item_discount_type' => $this->normalizeDiscountType((string) ($item['itemDiscountType'] ?? $item['item_discount_type'] ?? 'none')),
                ':item_discount_value' => (float) ($item['itemDiscountValue'] ?? $item['item_discount_value'] ?? 0),
                ':item_discount_amount' => (float) ($item['itemDiscountAmount'] ?? $item['item_discount_amount'] ?? 0),
                ':line_total' => (float) ($item['lineTotal'] ?? $item['line_total'] ?? 0),
            ]);
        }
    }

    private function persistDiscountAudits(
        string $tenantId,
        string $storeId,
        string $transactionId,
        array $payload,
        string $cashierUserId
    ): void {
        $deleteStmt = $this->db->prepare('DELETE FROM discount_audits WHERE transaction_id = :transaction_id');
        $deleteStmt->execute([':transaction_id' => $transactionId]);

        $insertStmt = $this->db->prepare(
            'INSERT INTO discount_audits (
                tenant_id, store_id, transaction_id, discount_scope,
                discount_type, discount_value, approved_by_user_id, reason
            ) VALUES (
                :tenant_id, :store_id, :transaction_id, :discount_scope,
                :discount_type, :discount_value, :approved_by_user_id, :reason
            )'
        );

        $checkoutType = $this->normalizeDiscountType((string) ($payload['checkout_discount_type'] ?? 'none'));
        $checkoutAmount = (float) ($payload['checkout_discount_amount'] ?? 0);
        $checkoutValue = (float) ($payload['checkout_discount_value'] ?? 0);

        if ($checkoutType !== 'none' && $checkoutAmount > 0) {
            $insertStmt->execute([
                ':tenant_id' => $tenantId,
                ':store_id' => $storeId,
                ':transaction_id' => $transactionId,
                ':discount_scope' => 'checkout',
                ':discount_type' => $checkoutType,
                ':discount_value' => $checkoutValue,
                ':approved_by_user_id' => $cashierUserId,
                ':reason' => 'Checkout discount from sync payload',
            ]);
        }

        $items = $payload['items'] ?? [];
        if (!is_array($items)) {
            return;
        }

        foreach ($items as $item) {
            if (!is_array($item)) {
                continue;
            }

            $itemType = $this->normalizeDiscountType((string) ($item['itemDiscountType'] ?? $item['item_discount_type'] ?? 'none'));
            $itemAmount = (float) ($item['itemDiscountAmount'] ?? $item['item_discount_amount'] ?? 0);
            $itemValue = (float) ($item['itemDiscountValue'] ?? $item['item_discount_value'] ?? 0);

            if ($itemType === 'none' || $itemAmount <= 0) {
                continue;
            }

            $insertStmt->execute([
                ':tenant_id' => $tenantId,
                ':store_id' => $storeId,
                ':transaction_id' => $transactionId,
                ':discount_scope' => 'item',
                ':discount_type' => $itemType,
                ':discount_value' => $itemValue,
                ':approved_by_user_id' => $cashierUserId,
                ':reason' => 'Item discount from sync payload',
            ]);
        }
    }

    private function normalizeDiscountType(string $type): string
    {
        if ($type === 'percent' || $type === 'amount') {
            return $type;
        }

        return 'none';
    }

    private function normalizePaymentMethod(string $paymentMethod): string
    {
        $allowed = ['CASH', 'QRIS', 'TRANSFER', 'CC'];
        if (in_array($paymentMethod, $allowed, true)) {
            return $paymentMethod;
        }

        return 'CASH';
    }
}
