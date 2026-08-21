CREATE DATABASE IF NOT EXISTS pg_baxi DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE pg_baxi;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT PRIMARY KEY,
  uid VARCHAR(6) NOT NULL DEFAULT '' COMMENT '对外6位用户编号',
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  phone VARCHAR(32) DEFAULT '',
  vip_level INT NOT NULL DEFAULT 0,
  member_since DATE NULL,
  balance DECIMAL(12,2) NOT NULL DEFAULT 0,
  game_balance DECIMAL(12,2) NOT NULL DEFAULT 0,
  gift_balance DECIMAL(12,2) NOT NULL DEFAULT 0 COMMENT '赠送金额(不可提现)',
  total_recharge DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_bet DECIMAL(12,2) NOT NULL DEFAULT 0,
  invite_code VARCHAR(32) NOT NULL UNIQUE,
  referrer_id BIGINT NULL,
  pix_bound TINYINT(1) NOT NULL DEFAULT 0,
  payer_cpf VARCHAR(64) DEFAULT '',
  payer_email VARCHAR(128) DEFAULT '',
  payer_first_name VARCHAR(64) DEFAULT '',
  payer_last_name VARCHAR(64) DEFAULT '',
  payer_phone VARCHAR(32) DEFAULT '',
  pix_key VARCHAR(128) DEFAULT '',
  pix_type VARCHAR(32) DEFAULT 'cpf',
  usdt_address VARCHAR(64) DEFAULT '',
  usdt_bound TINYINT(1) NOT NULL DEFAULT 0,
  upgrade_bonus_claimed JSON NULL,
  avatar VARCHAR(512) NOT NULL DEFAULT '' COMMENT '用户头像URL',
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_users_uid (uid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS auth_tokens (
  token VARCHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL,
  created_at BIGINT NOT NULL,
  INDEX idx_auth_tokens_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS games (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(128) NOT NULL,
  name_pt VARCHAR(128) DEFAULT '',
  provider VARCHAR(32) NOT NULL,
  api_code VARCHAR(32) DEFAULT '',
  game_code VARCHAR(64) DEFAULT '',
  game_type VARCHAR(8) DEFAULT '3',
  category VARCHAR(32) NOT NULL,
  color VARCHAR(16) DEFAULT '#333',
  hot TINYINT(1) NOT NULL DEFAULT 0,
  image TEXT,
  image_remote TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS providers (
  id VARCHAR(32) PRIMARY KEY,
  label VARCHAR(64) NOT NULL,
  color VARCHAR(16) DEFAULT '#333'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vip_levels (
  level INT PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  upgrade_bonus DECIMAL(12,2) NOT NULL DEFAULT 0,
  single_withdraw DECIMAL(12,2) NOT NULL DEFAULT 0,
  day_withdraw DECIMAL(12,2) NOT NULL DEFAULT 0,
  day_withdraw_count INT NOT NULL DEFAULT 3,
  daily_withdraw_limit DECIMAL(12,2) NOT NULL DEFAULT 0,
  withdraw_fee DECIMAL(5,2) NOT NULL DEFAULT 0,
  total_recharge DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_bet DECIMAL(12,2) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS recharge_options (
  id INT PRIMARY KEY,
  money DECIMAL(12,2) NOT NULL,
  gift DECIMAL(12,2) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS activities (
  id INT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  stub VARCHAR(255) DEFAULT '',
  image TEXT,
  content MEDIUMTEXT,
  link_path VARCHAR(512) DEFAULT '',
  title_i18n JSON NULL,
  stub_i18n JSON NULL,
  content_i18n JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notices (
  id INT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  content TEXT,
  created_at VARCHAR(32) DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cms_contents (
  type INT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  content MEDIUMTEXT,
  content_i18n JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS banners (
  id INT PRIMARY KEY,
  type VARCHAR(32) DEFAULT '',
  title VARCHAR(255) DEFAULT '',
  subtitle VARCHAR(255) DEFAULT '',
  image TEXT,
  title_i18n JSON NULL,
  subtitle_i18n JSON NULL,
  image_i18n JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS referrals (
  id BIGINT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  referrer_id BIGINT NOT NULL,
  tier INT NOT NULL DEFAULT 1,
  username VARCHAR(64) NOT NULL,
  phone VARCHAR(32) DEFAULT '',
  total_recharge DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_bet DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at VARCHAR(32) DEFAULT '',
  INDEX idx_referrals_referrer (referrer_id),
  INDEX idx_referrals_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS transactions (
  id BIGINT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  order_id BIGINT NULL,
  type VARCHAR(32) NOT NULL DEFAULT 'deposit',
  amount DECIMAL(12,2) NOT NULL,
  fee DECIMAL(12,2) DEFAULT 0,
  net_brl DECIMAL(12,2) DEFAULT 0,
  pay_amount DECIMAL(18,6) DEFAULT 0,
  pay_currency VARCHAR(16) DEFAULT 'USDT',
  pay_network VARCHAR(16) DEFAULT 'TRC20',
  to_address VARCHAR(64) DEFAULT '',
  tx_hash VARCHAR(128) DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  created_at VARCHAR(32) NOT NULL,
  INDEX idx_tx_user (user_id),
  INDEX idx_tx_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS deposit_orders (
  id BIGINT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  amount_brl DECIMAL(12,2) NOT NULL,
  gift_brl DECIMAL(12,2) NOT NULL DEFAULT 0,
  pay_amount DECIMAL(18,6) NOT NULL,
  pay_currency VARCHAR(16) NOT NULL DEFAULT 'USDT',
  pay_network VARCHAR(16) NOT NULL DEFAULT 'TRC20',
  pay_address VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  tx_hash VARCHAR(128) DEFAULT NULL,
  created_at DATETIME NOT NULL,
  expires_at BIGINT NOT NULL,
  completed_at DATETIME NULL,
  notify_payload JSON NULL,
  notify_at DATETIME NULL,
  INDEX idx_deposit_status (status),
  INDEX idx_deposit_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS withdraw_orders (
  id BIGINT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  amount_brl DECIMAL(12,2) NOT NULL,
  fee_brl DECIMAL(12,2) NOT NULL DEFAULT 0,
  net_brl DECIMAL(12,2) NOT NULL DEFAULT 0,
  pay_amount DECIMAL(18,6) NOT NULL,
  pay_currency VARCHAR(16) NOT NULL DEFAULT 'USDT',
  pay_network VARCHAR(16) NOT NULL DEFAULT 'TRC20',
  to_address VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  tx_hash VARCHAR(128) DEFAULT NULL,
  fail_reason VARCHAR(255) DEFAULT NULL,
  created_at DATETIME NOT NULL,
  completed_at DATETIME NULL,
  INDEX idx_withdraw_status (status),
  INDEX idx_withdraw_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS processed_txs (
  tx_hash VARCHAR(128) PRIMARY KEY,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS wallet_log (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  order_no VARCHAR(64) NOT NULL DEFAULT '',
  unique_id VARCHAR(64) NOT NULL,
  wallet VARCHAR(16) NOT NULL COMMENT 'main|game',
  type VARCHAR(32) NOT NULL,
  amount_cents BIGINT NOT NULL COMMENT '正加负扣，单位分',
  before_cents BIGINT NOT NULL,
  after_cents BIGINT NOT NULL,
  remark VARCHAR(200) DEFAULT '',
  create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY idx_unique_id (unique_id),
  KEY idx_user (user_id),
  KEY idx_order (order_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rebates (
  id BIGINT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  money DECIMAL(12,2) NOT NULL,
  memo VARCHAR(255) DEFAULT '',
  created_at VARCHAR(32) DEFAULT '',
  INDEX idx_rebates_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bets (
  id BIGINT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  game_name VARCHAR(128) DEFAULT '',
  bet_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  net_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at VARCHAR(32) DEFAULT '',
  INDEX idx_bets_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS partnership_settlements (
  agent_user_id BIGINT NOT NULL,
  period_month CHAR(7) NOT NULL COMMENT 'YYYY-MM',
  net_profit DECIMAL(14,2) NOT NULL DEFAULT 0,
  carryover_balance DECIMAL(14,2) NOT NULL DEFAULT 0 COMMENT '结转至下月的结余(可为负)',
  active_members INT NOT NULL DEFAULT 0,
  commission_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  commission_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  paid TINYINT(1) NOT NULL DEFAULT 0,
  paid_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (agent_user_id, period_month),
  KEY idx_partnership_settlements_period (period_month)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
