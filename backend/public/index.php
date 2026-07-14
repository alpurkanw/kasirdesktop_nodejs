<?php

declare(strict_types=1);

use App\Controllers\ReportController;
use App\Controllers\MonitoringController;
use App\Controllers\SyncController;
use App\Database;
use App\Response;

$vendorAutoload = __DIR__ . '/../vendor/autoload.php';
if (file_exists($vendorAutoload)) {
    require $vendorAutoload;
} else {
    spl_autoload_register(static function (string $class): void {
        $prefix = 'App\\';
        if (strpos($class, $prefix) !== 0) {
            return;
        }

        $relativeClass = substr($class, strlen($prefix));
        $file = __DIR__ . '/../src/' . str_replace('\\', '/', $relativeClass) . '.php';
        if (file_exists($file)) {
            require $file;
        }
    });
}

$configFile = __DIR__ . '/../config/config.php';
if (!file_exists($configFile)) {
    Response::json([
        'ok' => false,
        'message' => 'File config/config.php belum ada. Copy dari config/config.example.php',
    ], 500);
    exit;
}

$config = require $configFile;
date_default_timezone_set($config['app']['timezone'] ?? 'Asia/Jakarta');

$db = Database::connect($config['db']);
$syncController = new SyncController($db);
$reportController = new ReportController($db);
$monitoringController = new MonitoringController($db);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

if ($method === 'GET' && $uri === '/health') {
    Response::json(['ok' => true, 'message' => 'Backend aktif']);
    exit;
}

if ($method === 'POST' && $uri === '/api/sync/push') {
    $syncController->push();
    exit;
}

if ($method === 'GET' && $uri === '/api/reports/transactions.xlsx') {
    $reportController->exportTransactionsExcel();
    exit;
}

if ($method === 'GET' && $uri === '/api/transactions') {
    $monitoringController->listTransactions();
    exit;
}

if ($method === 'GET' && preg_match('#^/api/transactions/([a-zA-Z0-9\-]+)$#', $uri, $matches)) {
    $monitoringController->transactionDetail((string) $matches[1]);
    exit;
}

Response::json(['ok' => false, 'message' => 'Route not found'], 404);
