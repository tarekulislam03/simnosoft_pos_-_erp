import { fileURLToPath } from "node:url";
import { createDirectClient } from "./db.js";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    store_name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'email'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'username'
  ) THEN
    ALTER TABLE users RENAME COLUMN email TO username;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS settings (
    user_id TEXT PRIMARY KEY,
    shop_name TEXT NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    gstin TEXT NOT NULL DEFAULT '',
    state_code TEXT NOT NULL DEFAULT '19',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE settings ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE settings DROP CONSTRAINT IF EXISTS settings_id_check;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'settings' AND column_name = 'id'
  ) THEN
    ALTER TABLE settings DROP CONSTRAINT IF EXISTS settings_pkey;
    ALTER TABLE settings DROP COLUMN id;
    ALTER TABLE settings ADD PRIMARY KEY (user_id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    brand TEXT NOT NULL,
    name TEXT NOT NULL,
    shade_code TEXT NOT NULL DEFAULT '',
    pack_size TEXT NOT NULL DEFAULT '',
    selling_price BIGINT NOT NULL CHECK (selling_price >= 0),
    purchase_price BIGINT NOT NULL CHECK (purchase_price >= 0),
    gst_percent DOUBLE PRECISION NOT NULL DEFAULT 18 CHECK (gst_percent >= 0),
    hsn_code TEXT NOT NULL DEFAULT '',
    reorder_level DOUBLE PRECISION NOT NULL DEFAULT 5 CHECK (reorder_level >= 0),
    current_stock DOUBLE PRECISION NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE products ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE products ADD COLUMN IF NOT EXISTS current_stock DOUBLE PRECISION NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS stock_movements (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    qty_change DOUBLE PRECISION NOT NULL CHECK (qty_change <> 0),
    movement_type TEXT NOT NULL CHECK (movement_type IN ('opening', 'purchase', 'sale', 'cancel', 'adjustment')),
    reference_id TEXT,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT 'default';

CREATE TABLE IF NOT EXISTS sales (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    bill_no TEXT NOT NULL,
    customer_name TEXT NOT NULL DEFAULT '',
    customer_phone TEXT NOT NULL DEFAULT '',
    customer_gstin TEXT NOT NULL DEFAULT '',
    customer_state_code TEXT NOT NULL DEFAULT '',
    subtotal_paise BIGINT NOT NULL CHECK (subtotal_paise >= 0),
    discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
    cgst_paise BIGINT NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
    sgst_paise BIGINT NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
    igst_paise BIGINT NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
    round_off_paise BIGINT NOT NULL DEFAULT 0,
    total_paise BIGINT NOT NULL CHECK (total_paise >= 0),
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cancelled_at TIMESTAMPTZ
);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE sales DROP COLUMN IF EXISTS payment_mode;
ALTER TABLE sales DROP CONSTRAINT IF EXISTS sales_bill_no_key;

CREATE TABLE IF NOT EXISTS sale_items (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
    brand TEXT NOT NULL,
    product_name TEXT NOT NULL,
    shade_code TEXT NOT NULL DEFAULT '',
    pack_size TEXT NOT NULL DEFAULT '',
    base TEXT NOT NULL DEFAULT '',
    hsn_code TEXT NOT NULL DEFAULT '',
    qty DOUBLE PRECISION NOT NULL CHECK (qty > 0),
    rate_paise BIGINT NOT NULL CHECK (rate_paise >= 0),
    purchase_price_paise BIGINT NOT NULL DEFAULT 0,
    gst_percent DOUBLE PRECISION NOT NULL CHECK (gst_percent >= 0),
    taxable_paise BIGINT NOT NULL CHECK (taxable_paise >= 0),
    cgst_paise BIGINT NOT NULL CHECK (cgst_paise >= 0),
    sgst_paise BIGINT NOT NULL CHECK (sgst_paise >= 0),
    igst_paise BIGINT NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
    line_total_paise BIGINT NOT NULL CHECK (line_total_paise >= 0)
);
ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS base TEXT NOT NULL DEFAULT '';
ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS purchase_price_paise BIGINT NOT NULL DEFAULT 0;
ALTER TABLE sale_items ALTER COLUMN product_id DROP NOT NULL;
ALTER TABLE sale_items DROP CONSTRAINT IF EXISTS sale_items_product_id_fkey;
ALTER TABLE sale_items
  ADD CONSTRAINT sale_items_product_id_fkey
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    mode TEXT NOT NULL CHECK (mode IN ('cash', 'upi', 'card', 'credit')),
    amount_paise BIGINT NOT NULL CHECK (amount_paise >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT 'default';

CREATE TABLE IF NOT EXISTS staff (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    monthly_salary_paise BIGINT NOT NULL CHECK (monthly_salary_paise >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE staff ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT 'default';

CREATE TABLE IF NOT EXISTS staff_withdrawals (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    withdrawal_date TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE staff_withdrawals ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT 'default';

CREATE TABLE IF NOT EXISTS staff_absences (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
    absence_date TEXT NOT NULL,
    days DOUBLE PRECISION NOT NULL DEFAULT 1 CHECK (days > 0),
    deduction_paise BIGINT NOT NULL CHECK (deduction_paise >= 0),
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    gstin TEXT NOT NULL DEFAULT '',
    state_code TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT 'default';

CREATE TABLE IF NOT EXISTS customer_ledger (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    entry_type TEXT NOT NULL CHECK (entry_type IN ('udhar', 'payment')),
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    sale_id TEXT REFERENCES sales(id) ON DELETE SET NULL,
    bill_no TEXT NOT NULL DEFAULT '',
    entry_date TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE customer_ledger ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT 'default';

CREATE INDEX IF NOT EXISTS idx_products_user ON products(user_id);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand);
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_products_shade ON products(shade_code);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_user ON stock_movements(user_id);
CREATE INDEX IF NOT EXISTS idx_sales_user ON sales(user_id);
CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales(created_at);
CREATE INDEX IF NOT EXISTS idx_sales_bill_no ON sales(bill_no);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_user_bill_no ON sales(user_id, bill_no);
CREATE INDEX IF NOT EXISTS idx_staff_user ON staff(user_id);
CREATE INDEX IF NOT EXISTS idx_staff_name ON staff(name);
CREATE INDEX IF NOT EXISTS idx_staff_withdrawals_staff_date ON staff_withdrawals(staff_id, withdrawal_date);
CREATE INDEX IF NOT EXISTS idx_staff_absences_staff_date ON staff_absences(staff_id, absence_date);
CREATE INDEX IF NOT EXISTS idx_customers_user ON customers(user_id);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_customer_ledger_customer ON customer_ledger(customer_id, entry_date);
CREATE INDEX IF NOT EXISTS idx_customer_ledger_sale ON customer_ledger(sale_id);

-- Performance indexes: composite + trigram search
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_products_user_created ON products(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_user_stock ON products(user_id, current_stock);
CREATE INDEX IF NOT EXISTS idx_products_name_trgm ON products USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_brand_trgm ON products USING gin (brand gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_shade_trgm ON products USING gin (shade_code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_hsn_trgm ON products USING gin (hsn_code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_stock_movements_user_product ON stock_movements(user_id, product_id);
CREATE INDEX IF NOT EXISTS idx_sales_user_created ON sales(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customers_user_name ON customers(user_id, name);
CREATE INDEX IF NOT EXISTS idx_customers_name_trgm ON customers USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_customers_phone_trgm ON customers USING gin (phone gin_trgm_ops);

-- Keep products.current_stock synchronized automatically via trigger
CREATE OR REPLACE FUNCTION sync_product_current_stock()
RETURNS TRIGGER AS $$
BEGIN
  IF (TG_OP = 'INSERT') THEN
    UPDATE products
    SET current_stock = current_stock + NEW.qty_change
    WHERE id = NEW.product_id AND user_id = NEW.user_id;
    RETURN NEW;
  ELSIF (TG_OP = 'DELETE') THEN
    UPDATE products
    SET current_stock = current_stock - OLD.qty_change
    WHERE id = OLD.product_id AND user_id = OLD.user_id;
    RETURN OLD;
  ELSIF (TG_OP = 'UPDATE') THEN
    IF (OLD.product_id = NEW.product_id AND OLD.user_id = NEW.user_id) THEN
      UPDATE products
      SET current_stock = current_stock + (NEW.qty_change - OLD.qty_change)
      WHERE id = NEW.product_id AND user_id = NEW.user_id;
    ELSE
      UPDATE products
      SET current_stock = current_stock - OLD.qty_change
      WHERE id = OLD.product_id AND user_id = OLD.user_id;
      UPDATE products
      SET current_stock = current_stock + NEW.qty_change
      WHERE id = NEW.product_id AND user_id = NEW.user_id;
    END IF;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_product_current_stock ON stock_movements;
CREATE TRIGGER trg_sync_product_current_stock
AFTER INSERT OR UPDATE OR DELETE ON stock_movements
FOR EACH ROW
EXECUTE FUNCTION sync_product_current_stock();

-- Backfill current_stock from stock_movements for existing rows
UPDATE products p
SET current_stock = COALESCE(m.total_qty, 0)
FROM (
  SELECT product_id, user_id, SUM(qty_change) AS total_qty
  FROM stock_movements
  GROUP BY product_id, user_id
) m
WHERE p.id = m.product_id
  AND p.user_id = m.user_id
  AND p.current_stock IS DISTINCT FROM COALESCE(m.total_qty, 0);
`;

export async function runMigrations(): Promise<void> {
  const client = createDirectClient();
  await client.connect();
  try {
    await client.query(SCHEMA_SQL);
  } finally {
    await client.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runMigrations()
    .then(() => {
      console.log("Neon Lakebase Postgres schema migrated successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migration failed:", err);
      process.exit(1);
    });
}
