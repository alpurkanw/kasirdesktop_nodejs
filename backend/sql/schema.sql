CREATE TABLE IF NOT EXISTS tenants (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS stores (
  id VARCHAR(36) PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(150) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_store_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL,
  role ENUM('owner', 'admin', 'cashier') NOT NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) DEFAULT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_user_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS discount_policies (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL,
  role ENUM('owner', 'admin') NOT NULL,
  max_discount_percent DECIMAL(8,2) NOT NULL DEFAULT 0,
  max_discount_amount DECIMAL(16,2) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_discount_policy_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS tax_settings (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL,
  tax_percent DECIMAL(8,2) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_tax_setting_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS transactions (
  id VARCHAR(36) PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL,
  store_id VARCHAR(36) NOT NULL,
  invoice_no VARCHAR(60) NOT NULL,
  tx_time DATETIME NOT NULL,
  subtotal DECIMAL(16,2) NOT NULL,
  item_discount_total DECIMAL(16,2) NOT NULL DEFAULT 0,
  checkout_discount_type ENUM('none', 'percent', 'amount') NOT NULL DEFAULT 'none',
  checkout_discount_value DECIMAL(16,2) NOT NULL DEFAULT 0,
  checkout_discount_amount DECIMAL(16,2) NOT NULL DEFAULT 0,
  tax_percent DECIMAL(8,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(16,2) NOT NULL DEFAULT 0,
  grand_total DECIMAL(16,2) NOT NULL,
  payment_method ENUM('CASH', 'QRIS', 'TRANSFER', 'CC') NOT NULL DEFAULT 'CASH',
  cashier_user_id VARCHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tx_invoice (tenant_id, store_id, invoice_no),
  INDEX idx_tx_time (tenant_id, tx_time),
  CONSTRAINT fk_tx_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  CONSTRAINT fk_tx_store FOREIGN KEY (store_id) REFERENCES stores(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS transaction_items (
  id VARCHAR(36) PRIMARY KEY,
  transaction_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  qty DECIMAL(12,2) NOT NULL,
  price DECIMAL(16,2) NOT NULL,
  item_discount_type ENUM('none', 'percent', 'amount') NOT NULL DEFAULT 'none',
  item_discount_value DECIMAL(16,2) NOT NULL DEFAULT 0,
  item_discount_amount DECIMAL(16,2) NOT NULL DEFAULT 0,
  line_total DECIMAL(16,2) NOT NULL,
  CONSTRAINT fk_tx_item_tx FOREIGN KEY (transaction_id) REFERENCES transactions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS discount_audits (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL,
  store_id VARCHAR(36) NOT NULL,
  transaction_id VARCHAR(36) NOT NULL,
  discount_scope ENUM('item', 'checkout') NOT NULL,
  discount_type ENUM('percent', 'amount') NOT NULL,
  discount_value DECIMAL(16,2) NOT NULL,
  approved_by_user_id VARCHAR(36) NOT NULL,
  reason VARCHAR(255) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_discount_audit_period (tenant_id, created_at),
  CONSTRAINT fk_discount_audit_tx FOREIGN KEY (transaction_id) REFERENCES transactions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sync_events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  event_id VARCHAR(64) NOT NULL,
  tenant_id VARCHAR(36) NOT NULL,
  store_id VARCHAR(36) NOT NULL,
  aggregate_type VARCHAR(80) NOT NULL,
  aggregate_id VARCHAR(64) NOT NULL,
  event_type VARCHAR(120) NOT NULL,
  payload_json LONGTEXT NOT NULL,
  event_time DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sync_event (event_id),
  INDEX idx_sync_event_time (tenant_id, store_id, event_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
