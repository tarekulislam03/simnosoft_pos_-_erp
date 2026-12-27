import { neon } from "@neondatabase/serverless";
import type {
  AddCustomerLedgerInput,
  AddWithdrawalInput,
  BackupFileInfo,
  CustomerDetailReport,
  CustomersPageResponse,
  CustomerSummary,
  PaymentMode,
  ProductRow,
  ProductsPageResponse,
  SaleDetail,
  SaleItemDetail,
  SalesListResponse,
  SaveCustomerInput,
  SaveProductInput,
  SaveStaffInput,
  ShopSettings,
  StaffIndividualReport,
  StaffMonthlyPageResponse,
  StoreUser,
} from "./types";

const STORE_USER_KEY = "dukandari_store_user";

function getSql() {
  const url = import.meta.env.VITE_DATABASE_URL as string | undefined;
  if (!url) {
    throw new Error(
      "VITE_DATABASE_URL is not configured. Check web/.env.local."
    );
  }
  return neon(url);
}

export function getStoredUser(): StoreUser | null {
  try {
    const raw = localStorage.getItem(STORE_USER_KEY);
    return raw ? (JSON.parse(raw) as StoreUser) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: StoreUser | null): void {
  if (user) {
    localStorage.setItem(STORE_USER_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(STORE_USER_KEY);
  }
}

function requireUser(): StoreUser {
  const user = getStoredUser();
  if (!user) {
    throw new Error("Please log in to your store first.");
  }
  return user;
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function todayIsoDate(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  if (storedHash.startsWith("sha256:")) {
    const parts = storedHash.split(":");
    const hexExpected = parts[parts.length - 1];
    const salt = parts.length === 3 ? `${parts[1]}:` : "";
    const data = new TextEncoder().encode(`${salt}${password}`);
    const digest = await crypto.subtle.digest("SHA-256", data);
    const hexActual = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return hexActual === hexExpected;
  }
  return storedHash === password;
}

export function formatRupees(paise: number): string {
  const value = (paise || 0) / 100;
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function rupeesToPaise(val: string | number): number {
  const num = typeof val === "number" ? val : Number.parseFloat(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function paiseToInput(paise: number): string {
  return ((paise || 0) / 100).toFixed(2);
}

function mapProduct(row: Record<string, unknown>): ProductRow {
  const current_stock = Number(row.current_stock ?? 0);
  const reorder_level = Number(row.reorder_level ?? 0);
  return {
    id: String(row.id),
    brand: String(row.brand),
    name: String(row.name),
    shade_code: String(row.shade_code ?? ""),
    pack_size: String(row.pack_size ?? ""),
    selling_price: Number(row.selling_price),
    purchase_price: Number(row.purchase_price),
    gst_percent: Number(row.gst_percent),
    hsn_code: String(row.hsn_code ?? ""),
    reorder_level,
    current_stock,
    is_low_stock: current_stock <= reorder_level,
  };
}

function mapSaleItem(row: Record<string, unknown>): SaleItemDetail {
  return {
    id: String(row.id),
    product_id: String(row.product_id),
    brand: String(row.brand),
    product_name: String(row.product_name),
    shade_code: String(row.shade_code ?? ""),
    pack_size: String(row.pack_size ?? ""),
    hsn_code: String(row.hsn_code ?? ""),
    qty: Number(row.qty),
    rate_paise: Number(row.rate_paise),
    gst_percent: Number(row.gst_percent),
    taxable_paise: Number(row.taxable_paise),
    cgst_paise: Number(row.cgst_paise),
    sgst_paise: Number(row.sgst_paise),
    igst_paise: Number(row.igst_paise),
    line_total_paise: Number(row.line_total_paise),
  };
}

function mapSale(
  row: Record<string, unknown>,
  items: SaleItemDetail[]
): SaleDetail {
  return {
    id: String(row.id),
    bill_no: String(row.bill_no),
    customer_name: String(row.customer_name ?? ""),
    customer_phone: String(row.customer_phone ?? ""),
    customer_gstin: String(row.customer_gstin ?? ""),
    customer_state_code: String(row.customer_state_code ?? ""),
    subtotal_paise: Number(row.subtotal_paise),
    discount_paise: Number(row.discount_paise),
    cgst_paise: Number(row.cgst_paise),
    sgst_paise: Number(row.sgst_paise),
    igst_paise: Number(row.igst_paise),
    round_off_paise: Number(row.round_off_paise),
    total_paise: Number(row.total_paise),
    payment_mode: String(row.payment_mode || "cash") as PaymentMode,
    status: String(row.status) as "completed" | "cancelled",
    created_at: String(row.created_at),
    cancelled_at: row.cancelled_at ? String(row.cancelled_at) : null,
    items,
  };
}

export const api = {
  loginStore: async (username: string, password: string): Promise<StoreUser> => {
    const sql = getSql();
    const rows = (await sql.query(
      "SELECT id, store_name, username, password_hash FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1",
      [username.trim()]
    )) as Record<string, unknown>[];

    const row = rows[0];
    if (
      !row ||
      !(await verifyPassword(password, String(row.password_hash ?? "")))
    ) {
      throw new Error("Invalid username or password.");
    }

    const user: StoreUser = {
      id: String(row.id),
      store_name: String(row.store_name),
      username: String(row.username),
    };
    setStoredUser(user);
    return user;
  },

  logoutStore: (): void => {
    setStoredUser(null);
  },

  listProducts: async (search?: string): Promise<ProductRow[]> => {
    const user = requireUser();
    const sql = getSql();
    const q = (search || "").trim();
    const pattern = `%${q}%`;
    const rows = (await sql.query(
      `SELECT p.id, p.brand, p.name, p.shade_code, p.pack_size,
              p.selling_price, p.purchase_price, p.gst_percent, p.hsn_code,
              p.reorder_level,
              COALESCE(SUM(m.qty_change), 0) AS current_stock
       FROM products p
       LEFT JOIN stock_movements m ON m.product_id = p.id AND m.user_id = $1
       WHERE p.user_id = $1
         AND ($2 = '' OR p.name ILIKE $3 OR p.brand ILIKE $3 OR p.shade_code ILIKE $3 OR p.hsn_code ILIKE $3)
       GROUP BY p.id
       ORDER BY p.created_at DESC
       LIMIT 30`,
      [user.id, q, pattern]
    )) as Record<string, unknown>[];
    return rows.map(mapProduct);
  },

  listProductsPage: async (
    search: string,
    lowStockOnly: boolean,
    page: number,
    pageSize: number
  ): Promise<ProductsPageResponse> => {
    const user = requireUser();
    const sql = getSql();
    const q = search.trim();
    const pattern = `%${q}%`;
    const offset = Math.max(0, (page - 1) * pageSize);

    const summaryRows = (await sql.query(
      `WITH stock_cte AS (
         SELECT p.id, p.purchase_price, p.reorder_level,
                COALESCE(SUM(m.qty_change), 0) AS current_stock
         FROM products p
         LEFT JOIN stock_movements m ON m.product_id = p.id AND m.user_id = $1
         WHERE p.user_id = $1
         GROUP BY p.id
       )
       SELECT
         COUNT(*)::int AS total_skus,
         COALESCE(SUM(GREATEST(0, current_stock)), 0) AS total_units,
         COALESCE(SUM(ROUND(GREATEST(0, current_stock) * purchase_price)), 0) AS total_stock_value_paise,
         COUNT(*) FILTER (WHERE current_stock <= reorder_level)::int AS low_stock_count
       FROM stock_cte`,
      [user.id]
    )) as Record<string, unknown>[];

    const pageRows = (await sql.query(
      `WITH filtered AS (
         SELECT p.id, p.brand, p.name, p.shade_code, p.pack_size,
                p.selling_price, p.purchase_price, p.gst_percent, p.hsn_code,
                p.reorder_level, p.created_at,
                COALESCE(SUM(m.qty_change), 0) AS current_stock
         FROM products p
         LEFT JOIN stock_movements m ON m.product_id = p.id AND m.user_id = $1
         WHERE p.user_id = $1
           AND ($2 = '' OR p.name ILIKE $3 OR p.brand ILIKE $3 OR p.shade_code ILIKE $3 OR p.hsn_code ILIKE $3)
         GROUP BY p.id
         HAVING ($4 = false OR COALESCE(SUM(m.qty_change), 0) <= p.reorder_level)
       )
       SELECT *, COUNT(*) OVER()::int AS total_count
       FROM filtered
       ORDER BY created_at DESC
       LIMIT $5 OFFSET $6`,
      [user.id, q, pattern, lowStockOnly, pageSize, offset]
    )) as Record<string, unknown>[];

    const sum = summaryRows[0] || {};
    return {
      items: pageRows.map(mapProduct),
      total_count: Number(pageRows[0]?.total_count ?? 0),
      total_skus: Number(sum.total_skus ?? 0),
      total_units: Number(sum.total_units ?? 0),
      total_stock_value_paise: Number(sum.total_stock_value_paise ?? 0),
      low_stock_count: Number(sum.low_stock_count ?? 0),
    };
  },

  saveProduct: async (input: SaveProductInput): Promise<string> => {
    const user = requireUser();
    const sql = getSql();
    if (input.id) {
      await sql.query(
        `UPDATE products
         SET brand = $3, name = $4, shade_code = $5, pack_size = $6,
             selling_price = $7, purchase_price = $8, gst_percent = $9,
             hsn_code = $10, reorder_level = $11, updated_at = NOW()
         WHERE id = $1 AND user_id = $2`,
        [
          input.id,
          user.id,
          input.brand,
          input.name,
          input.shade_code || "",
          input.pack_size || "",
          Math.round(input.selling_price),
          Math.round(input.purchase_price),
          input.gst_percent,
          input.hsn_code || "",
          input.reorder_level,
        ]
      );
      return input.id;
    }

    const id = uid("prod");
    await sql.query(
      `INSERT INTO products (id, user_id, brand, name, shade_code, pack_size, selling_price, purchase_price, gst_percent, hsn_code, reorder_level)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        id,
        user.id,
        input.brand,
        input.name,
        input.shade_code || "",
        input.pack_size || "",
        Math.round(input.selling_price),
        Math.round(input.purchase_price),
        input.gst_percent,
        input.hsn_code || "",
        input.reorder_level,
      ]
    );
    if (input.opening_stock && input.opening_stock !== 0) {
      await sql.query(
        `INSERT INTO stock_movements (id, user_id, product_id, qty_change, movement_type, note)
         VALUES ($1, $2, $3, $4, 'opening', 'Opening stock')`,
        [uid("mov"), user.id, id, input.opening_stock]
      );
    }
    return id;
  },

  addStock: async (
    productId: string,
    qty: number,
    note: string
  ): Promise<number> => {
    const user = requireUser();
    const sql = getSql();
    await sql.query(
      `INSERT INTO stock_movements (id, user_id, product_id, qty_change, movement_type, note)
       VALUES ($1, $2, $3, $4, 'purchase', $5)`,
      [uid("mov"), user.id, productId, qty, note || "Stock added"]
    );
    const rows = (await sql.query(
      "SELECT COALESCE(SUM(qty_change), 0) AS current_stock FROM stock_movements WHERE product_id = $1 AND user_id = $2",
      [productId, user.id]
    )) as Record<string, unknown>[];
    return Number(rows[0]?.current_stock ?? 0);
  },

  deleteProduct: async (productId: string): Promise<void> => {
    const user = requireUser();
    const sql = getSql();
    await sql.query(
      "DELETE FROM stock_movements WHERE product_id = $1 AND user_id = $2",
      [productId, user.id]
    );
    await sql.query("DELETE FROM products WHERE id = $1 AND user_id = $2", [
      productId,
      user.id,
    ]);
  },

  createSale: async (input: {
    customer_id?: string | null;
    paid_paise?: number;
    customer_name: string;
    customer_phone: string;
    customer_gstin?: string;
    customer_state_code?: string;
    discount_paise: number;
    payment_mode: PaymentMode;
    items: { product_id: string; qty: number; rate_paise: number }[];
  }): Promise<SaleDetail> => {
    const user = requireUser();
    const sql = getSql();
    if (!input.items.length) {
      throw new Error("Cannot create a sale with no items");
    }

    const settingsRows = (await sql.query(
      "SELECT state_code FROM settings WHERE user_id = $1",
      [user.id]
    )) as Record<string, unknown>[];
    const shopState = String(settingsRows[0]?.state_code || "19");
    const buyerState =
      input.customer_state_code ||
      (input.customer_gstin ? input.customer_gstin.slice(0, 2) : shopState);
    const isInterstate = buyerState !== shopState;

    let subtotal_paise = 0;
    let cgst_paise = 0;
    let sgst_paise = 0;
    let igst_paise = 0;

    const saleId = uid("sale");
    const itemsToInsert: SaleItemDetail[] = [];

    for (const item of input.items) {
      const prodRows = (await sql.query(
        `SELECT p.id, p.brand, p.name, p.shade_code, p.pack_size, p.hsn_code, p.gst_percent,
                COALESCE(SUM(m.qty_change), 0) AS current_stock
         FROM products p
         LEFT JOIN stock_movements m ON m.product_id = p.id AND m.user_id = $2
         WHERE p.id = $1 AND p.user_id = $2
         GROUP BY p.id`,
        [item.product_id, user.id]
      )) as Record<string, unknown>[];
      const prod = prodRows[0];
      if (!prod) throw new Error(`Product not found: ${item.product_id}`);
      const currentStock = Number(prod.current_stock ?? 0);
      if (currentStock < item.qty) {
        throw new Error(`Insufficient stock for ${String(prod.name)}`);
      }

      const lineTotal = Math.round(item.qty * item.rate_paise);
      const gstRate = Number(prod.gst_percent ?? 0);
      const taxable =
        gstRate > 0 ? Math.round(lineTotal / (1 + gstRate / 100)) : lineTotal;
      const taxTotal = lineTotal - taxable;
      const itemIgst = isInterstate ? taxTotal : 0;
      const itemCgst = isInterstate ? 0 : Math.floor(taxTotal / 2);
      const itemSgst = isInterstate ? 0 : taxTotal - itemCgst;

      subtotal_paise += lineTotal;
      cgst_paise += itemCgst;
      sgst_paise += itemSgst;
      igst_paise += itemIgst;

      itemsToInsert.push({
        id: uid("sitem"),
        product_id: String(prod.id),
        brand: String(prod.brand),
        product_name: String(prod.name),
        shade_code: String(prod.shade_code || ""),
        pack_size: String(prod.pack_size || ""),
        hsn_code: String(prod.hsn_code || ""),
        qty: item.qty,
        rate_paise: Math.round(item.rate_paise),
        gst_percent: gstRate,
        taxable_paise: taxable,
        cgst_paise: itemCgst,
        sgst_paise: itemSgst,
        igst_paise: itemIgst,
        line_total_paise: lineTotal,
      });
    }

    const discount_paise = Math.round(input.discount_paise || 0);
    const netBeforeRound = Math.max(0, subtotal_paise - discount_paise);
    const total_paise = Math.max(0, Math.round(netBeforeRound / 100) * 100);
    const round_off_paise = total_paise - netBeforeRound;

    const countRows = (await sql.query(
      "SELECT COUNT(*) AS cnt FROM sales WHERE user_id = $1",
      [user.id]
    )) as Record<string, unknown>[];
    const billNo = `INV-${String(Number(countRows[0]?.cnt ?? 0) + 1).padStart(4, "0")}`;

    const saleRows = (await sql.query(
      `INSERT INTO sales (id, user_id, bill_no, customer_name, customer_phone, customer_gstin, customer_state_code,
                          subtotal_paise, discount_paise, cgst_paise, sgst_paise, igst_paise,
                          round_off_paise, total_paise, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'completed')
       RETURNING *`,
      [
        saleId,
        user.id,
        billNo,
        input.customer_name || "Walk-in Customer",
        input.customer_phone || "",
        input.customer_gstin || "",
        buyerState,
        subtotal_paise,
        discount_paise,
        cgst_paise,
        sgst_paise,
        igst_paise,
        round_off_paise,
        total_paise,
      ]
    )) as Record<string, unknown>[];

    await sql.query(
      `INSERT INTO payments (id, user_id, sale_id, mode, amount_paise) VALUES ($1, $2, $3, $4, $5)`,
      [uid("pay"), user.id, saleId, input.payment_mode, total_paise]
    );

    for (const it of itemsToInsert) {
      await sql.query(
        `INSERT INTO sale_items (id, user_id, sale_id, product_id, brand, product_name, shade_code, pack_size, hsn_code,
                                 qty, rate_paise, gst_percent, taxable_paise, cgst_paise, sgst_paise, igst_paise, line_total_paise)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
        [
          it.id,
          user.id,
          saleId,
          it.product_id,
          it.brand,
          it.product_name,
          it.shade_code,
          it.pack_size,
          it.hsn_code,
          it.qty,
          it.rate_paise,
          it.gst_percent,
          it.taxable_paise,
          it.cgst_paise,
          it.sgst_paise,
          it.igst_paise,
          it.line_total_paise,
        ]
      );
      await sql.query(
        `INSERT INTO stock_movements (id, user_id, product_id, qty_change, movement_type, reference_id, note)
         VALUES ($1, $2, $3, $4, 'sale', $5, $6)`,
        [uid("mov"), user.id, it.product_id, -it.qty, saleId, `Sale ${billNo}`]
      );
    }

    const trimmedName = (input.customer_name || "").trim();
    const trimmedPhone = (input.customer_phone || "").trim();
    const trimmedGstin = (input.customer_gstin || "").trim();
    const paidPaise = Math.max(0, Math.round(input.paid_paise ?? total_paise));

    if (total_paise > 0 && paidPaise !== total_paise && !trimmedName) {
      throw new Error(
        "Credit bills require a customer name for udhar or khata adjustment."
      );
    }

    if (
      trimmedName &&
      trimmedName.toLowerCase() !== "walk-in customer"
    ) {
      let resolvedCustomerId: string | null = null;

      if (input.customer_id && input.customer_id.trim()) {
        const checkRows = (await sql.query(
          "SELECT id FROM customers WHERE id = $1 AND user_id = $2 LIMIT 1",
          [input.customer_id.trim(), user.id]
        )) as Record<string, unknown>[];
        if (checkRows[0]) {
          resolvedCustomerId = String(checkRows[0].id);
        }
      }

      if (!resolvedCustomerId && trimmedPhone) {
        const byPhone = (await sql.query(
          "SELECT id FROM customers WHERE phone = $1 AND user_id = $2 LIMIT 1",
          [trimmedPhone, user.id]
        )) as Record<string, unknown>[];
        if (byPhone[0]) {
          resolvedCustomerId = String(byPhone[0].id);
        }
      }

      if (!resolvedCustomerId) {
        const byName = (await sql.query(
          "SELECT id FROM customers WHERE LOWER(name) = LOWER($1) AND user_id = $2 LIMIT 1",
          [trimmedName, user.id]
        )) as Record<string, unknown>[];
        if (byName[0]) {
          resolvedCustomerId = String(byName[0].id);
        }
      }

      if (!resolvedCustomerId) {
        resolvedCustomerId = uid("cust");
        await sql.query(
          `INSERT INTO customers (id, user_id, name, phone, gstin, state_code, note)
           VALUES ($1, $2, $3, $4, $5, $6, '')`,
          [
            resolvedCustomerId,
            user.id,
            trimmedName,
            trimmedPhone,
            trimmedGstin,
            buyerState,
          ]
        );
      }

      if (total_paise > 0 && paidPaise < total_paise) {
        const udharPaise = total_paise - paidPaise;
        const note =
          paidPaise > 0
            ? `Credit Bill ${billNo} (Paid ₹${(paidPaise / 100).toFixed(2)})`
            : `Credit Bill ${billNo}`;
        await sql.query(
          `INSERT INTO customer_ledger (id, user_id, customer_id, entry_type, amount_paise, sale_id, bill_no, entry_date, note)
           VALUES ($1, $2, $3, 'udhar', $4, $5, $6, $7, $8)`,
          [
            uid("led"),
            user.id,
            resolvedCustomerId,
            udharPaise,
            saleId,
            billNo,
            todayIsoDate(),
            note,
          ]
        );
      } else if (total_paise > 0 && paidPaise > total_paise) {
        const extraPaid = paidPaise - total_paise;
        const note = `Extra payment on Bill ${billNo} (Paid ₹${(paidPaise / 100).toFixed(2)})`;
        await sql.query(
          `INSERT INTO customer_ledger (id, user_id, customer_id, entry_type, amount_paise, sale_id, bill_no, entry_date, note)
           VALUES ($1, $2, $3, 'payment', $4, $5, $6, $7, $8)`,
          [
            uid("led"),
            user.id,
            resolvedCustomerId,
            extraPaid,
            saleId,
            billNo,
            todayIsoDate(),
            note,
          ]
        );
      }
    }

    return mapSale(
      { ...saleRows[0], payment_mode: input.payment_mode },
      itemsToInsert
    );
  },

  listSales: async (
    search?: string,
    fromDate?: string,
    toDate?: string,
    page = 1,
    pageSize = 15
  ): Promise<SalesListResponse> => {
    const user = requireUser();
    const sql = getSql();
    const q = (search || "").trim();
    const pattern = `%${q}%`;
    const from = fromDate || "";
    const to = toDate || "";
    const offset = Math.max(0, (page - 1) * pageSize);

    const summaryRows = (await sql.query(
      `SELECT
         COALESCE(SUM(CASE WHEN s.status = 'completed' AND s.created_at::date = CURRENT_DATE THEN s.total_paise ELSE 0 END), 0) AS today_total_paise,
         COUNT(*) FILTER (WHERE s.status = 'completed' AND s.created_at::date = CURRENT_DATE) AS today_count,
         COALESCE(SUM(CASE WHEN s.status = 'completed' AND date_trunc('month', s.created_at) = date_trunc('month', CURRENT_DATE) THEN s.total_paise ELSE 0 END), 0) AS month_total_paise,
         COUNT(*) FILTER (WHERE s.status = 'completed' AND date_trunc('month', s.created_at) = date_trunc('month', CURRENT_DATE)) AS month_count,
         COALESCE(SUM(CASE WHEN s.status = 'completed' AND p.mode = 'credit' AND date_trunc('month', s.created_at) = date_trunc('month', CURRENT_DATE) THEN s.total_paise ELSE 0 END), 0) AS month_udhar_paise,
         COUNT(DISTINCT NULLIF(LOWER(TRIM(s.customer_name)), 'walk-in customer')) FILTER (WHERE s.status = 'completed' AND date_trunc('month', s.created_at) = date_trunc('month', CURRENT_DATE)) AS month_customers_count
       FROM sales s
       LEFT JOIN payments p ON p.sale_id = s.id
       WHERE s.user_id = $1`,
      [user.id]
    )) as Record<string, unknown>[];

    const listRows = (await sql.query(
      `SELECT s.id, s.bill_no, s.customer_name, s.customer_phone, s.total_paise,
              COALESCE(p.mode, 'cash') AS payment_mode, s.status, s.created_at,
              COUNT(*) OVER()::int AS total_count
       FROM sales s
       LEFT JOIN payments p ON p.sale_id = s.id
       WHERE s.user_id = $1
         AND ($2 = '' OR s.bill_no ILIKE $3 OR s.customer_name ILIKE $3 OR s.customer_phone ILIKE $3)
         AND ($4 = '' OR s.created_at::date >= $4::date)
         AND ($5 = '' OR s.created_at::date <= $5::date)
       ORDER BY s.created_at DESC
       LIMIT $6 OFFSET $7`,
      [user.id, q, pattern, from, to, pageSize, offset]
    )) as Record<string, unknown>[];

    const s = summaryRows[0] || {};
    return {
      today_total_paise: Number(s.today_total_paise ?? 0),
      today_count: Number(s.today_count ?? 0),
      month_total_paise: Number(s.month_total_paise ?? 0),
      month_count: Number(s.month_count ?? 0),
      month_udhar_paise: Number(s.month_udhar_paise ?? 0),
      month_customers_count: Number(s.month_customers_count ?? 0),
      total_count: Number(listRows[0]?.total_count ?? 0),
      sales: listRows.map((row) => ({
        id: String(row.id),
        bill_no: String(row.bill_no),
        customer_name: String(row.customer_name ?? ""),
        customer_phone: String(row.customer_phone ?? ""),
        total_paise: Number(row.total_paise),
        payment_mode: String(row.payment_mode || "cash") as PaymentMode,
        status: String(row.status) as "completed" | "cancelled",
        created_at: String(row.created_at),
      })),
    };
  },

  getSale: async (saleId: string): Promise<SaleDetail> => {
    const user = requireUser();
    const sql = getSql();
    const saleRows = (await sql.query(
      `SELECT s.*, COALESCE(p.mode, 'cash') AS payment_mode
       FROM sales s
       LEFT JOIN payments p ON p.sale_id = s.id
       WHERE s.id = $1 AND s.user_id = $2`,
      [saleId, user.id]
    )) as Record<string, unknown>[];
    if (!saleRows[0]) throw new Error("Sale not found");

    const itemRows = (await sql.query(
      "SELECT * FROM sale_items WHERE sale_id = $1 AND user_id = $2",
      [saleId, user.id]
    )) as Record<string, unknown>[];
    return mapSale(saleRows[0], itemRows.map(mapSaleItem));
  },

  cancelSale: async (saleId: string): Promise<SaleDetail> => {
    const user = requireUser();
    const sql = getSql();
    const saleRows = (await sql.query(
      "SELECT * FROM sales WHERE id = $1 AND user_id = $2",
      [saleId, user.id]
    )) as Record<string, unknown>[];
    if (!saleRows[0]) throw new Error("Sale not found");

    const itemRows = (await sql.query(
      "SELECT * FROM sale_items WHERE sale_id = $1 AND user_id = $2",
      [saleId, user.id]
    )) as Record<string, unknown>[];

    if (saleRows[0].status !== "cancelled") {
      await sql.query(
        "UPDATE sales SET status = 'cancelled', cancelled_at = NOW() WHERE id = $1 AND user_id = $2",
        [saleId, user.id]
      );
      for (const it of itemRows) {
        await sql.query(
          `INSERT INTO stock_movements (id, user_id, product_id, qty_change, movement_type, reference_id, note)
           VALUES ($1, $2, $3, $4, 'cancel', $5, $6)`,
          [
            uid("mov"),
            user.id,
            String(it.product_id),
            Number(it.qty),
            saleId,
            `Cancelled ${String(saleRows[0].bill_no)}`,
          ]
        );
      }
      await sql.query(
        "DELETE FROM customer_ledger WHERE sale_id = $1 AND user_id = $2",
        [saleId, user.id]
      );
    }

    return api.getSale(saleId);
  },

  getSettings: async (): Promise<ShopSettings> => {
    const user = requireUser();
    const sql = getSql();
    const rows = (await sql.query(
      "SELECT shop_name, address, phone, gstin, state_code FROM settings WHERE user_id = $1",
      [user.id]
    )) as Record<string, unknown>[];
    const row = rows[0];
    if (!row) {
      return {
        shop_name: user.store_name || "DukanDari Store",
        address: "",
        phone: "",
        gstin: "",
        state_code: "19",
      };
    }
    return {
      shop_name: String(row.shop_name),
      address: String(row.address ?? ""),
      phone: String(row.phone ?? ""),
      gstin: String(row.gstin ?? ""),
      state_code: String(row.state_code ?? "19"),
    };
  },

  updateSettings: async (input: ShopSettings): Promise<ShopSettings> => {
    const user = requireUser();
    const sql = getSql();
    await sql.query(
      `INSERT INTO settings (user_id, shop_name, address, phone, gstin, state_code, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         shop_name = EXCLUDED.shop_name,
         address = EXCLUDED.address,
         phone = EXCLUDED.phone,
         gstin = EXCLUDED.gstin,
         state_code = EXCLUDED.state_code,
         updated_at = NOW()`,
      [
        user.id,
        input.shop_name || user.store_name,
        input.address || "",
        input.phone || "",
        input.gstin || "",
        input.state_code || "19",
      ]
    );
    return input;
  },

  listBackups: async (): Promise<BackupFileInfo[]> => [],

  backupDatabase: async (): Promise<BackupFileInfo> => {
    throw new Error("Backups are managed by Neon Lakebase Postgres.");
  },

  restoreDatabase: async (_backupPath: string): Promise<void> => {
    throw new Error("Restore is managed by Neon Lakebase Postgres.");
  },

  saveInvoicePdf: async (_saleId: string): Promise<string> => {
    window.print();
    return "Opened browser print / Save as PDF dialog";
  },

  listStaffMonthlyPage: async (
    month: string,
    search: string,
    page: number,
    pageSize: number
  ): Promise<StaffMonthlyPageResponse> => {
    const user = requireUser();
    const sql = getSql();
    const q = search.trim();
    const pattern = `%${q}%`;
    const offset = Math.max(0, (page - 1) * pageSize);

    const summaryRows = (await sql.query(
      `WITH staff_cte AS (
         SELECT s.id, s.monthly_salary_paise,
                COALESCE(SUM(w.amount_paise), 0) AS withdrawn_paise
         FROM staff s
         LEFT JOIN staff_withdrawals w
           ON w.staff_id = s.id AND w.user_id = $1 AND w.withdrawal_date LIKE $2
         WHERE s.user_id = $1
         GROUP BY s.id
       )
       SELECT
         COUNT(*)::int AS staff_count,
         COALESCE(SUM(monthly_salary_paise), 0) AS total_salary_paise,
         COALESCE(SUM(withdrawn_paise), 0) AS total_withdrawn_paise,
         COALESCE(SUM(monthly_salary_paise - withdrawn_paise), 0) AS total_remaining_paise
       FROM staff_cte`,
      [user.id, `${month}%`]
    )) as Record<string, unknown>[];

    const rows = (await sql.query(
      `SELECT s.id, s.name, s.phone, s.monthly_salary_paise,
              COALESCE(SUM(w.amount_paise), 0) AS withdrawn_paise,
              COUNT(w.id) AS withdrawal_count,
              COUNT(*) OVER()::int AS total_count
       FROM staff s
       LEFT JOIN staff_withdrawals w
         ON w.staff_id = s.id AND w.user_id = $1 AND w.withdrawal_date LIKE $2
       WHERE s.user_id = $1
         AND ($3 = '' OR s.name ILIKE $4 OR s.phone ILIKE $4)
       GROUP BY s.id
       ORDER BY s.created_at DESC
       LIMIT $5 OFFSET $6`,
      [user.id, `${month}%`, q, pattern, pageSize, offset]
    )) as Record<string, unknown>[];

    const sum = summaryRows[0] || {};
    return {
      items: rows.map((row) => {
        const monthly_salary_paise = Number(row.monthly_salary_paise);
        const withdrawn_paise = Number(row.withdrawn_paise ?? 0);
        return {
          id: String(row.id),
          name: String(row.name),
          phone: String(row.phone ?? ""),
          monthly_salary_paise,
          withdrawn_paise,
          remaining_paise: monthly_salary_paise - withdrawn_paise,
          withdrawal_count: Number(row.withdrawal_count ?? 0),
        };
      }),
      total_count: Number(rows[0]?.total_count ?? 0),
      staff_count: Number(sum.staff_count ?? 0),
      total_salary_paise: Number(sum.total_salary_paise ?? 0),
      total_withdrawn_paise: Number(sum.total_withdrawn_paise ?? 0),
      total_remaining_paise: Number(sum.total_remaining_paise ?? 0),
    };
  },

  saveStaff: async (input: SaveStaffInput): Promise<string> => {
    const user = requireUser();
    const sql = getSql();
    if (input.id) {
      await sql.query(
        `UPDATE staff SET name = $3, phone = $4, monthly_salary_paise = $5, updated_at = NOW() WHERE id = $1 AND user_id = $2`,
        [
          input.id,
          user.id,
          input.name,
          input.phone || "",
          Math.round(input.monthly_salary_paise),
        ]
      );
      return input.id;
    }
    const id = uid("staff");
    await sql.query(
      `INSERT INTO staff (id, user_id, name, phone, monthly_salary_paise) VALUES ($1, $2, $3, $4, $5)`,
      [
        id,
        user.id,
        input.name,
        input.phone || "",
        Math.round(input.monthly_salary_paise),
      ]
    );
    return id;
  },

  deleteStaff: async (staffId: string): Promise<void> => {
    const user = requireUser();
    const sql = getSql();
    await sql.query("DELETE FROM staff WHERE id = $1 AND user_id = $2", [
      staffId,
      user.id,
    ]);
  },

  getStaffReport: async (
    staffId: string,
    month: string,
    page = 1,
    pageSize = 10
  ): Promise<StaffIndividualReport> => {
    const user = requireUser();
    const sql = getSql();
    const offset = Math.max(0, (page - 1) * pageSize);
    const sRows = (await sql.query(
      `SELECT s.*,
              COALESCE(SUM(w.amount_paise), 0) AS withdrawn_paise,
              COUNT(w.id) AS withdrawal_count
       FROM staff s
       LEFT JOIN staff_withdrawals w
         ON w.staff_id = s.id AND w.user_id = $2 AND w.withdrawal_date LIKE $3
       WHERE s.id = $1 AND s.user_id = $2
       GROUP BY s.id`,
      [staffId, user.id, `${month}%`]
    )) as Record<string, unknown>[];
    if (!sRows[0]) throw new Error("Staff member not found");

    const wRows = (await sql.query(
      `SELECT *, COUNT(*) OVER()::int AS total_withdrawals
       FROM staff_withdrawals
       WHERE staff_id = $1 AND user_id = $2 AND withdrawal_date LIKE $3
       ORDER BY withdrawal_date DESC, created_at DESC
       LIMIT $4 OFFSET $5`,
      [staffId, user.id, `${month}%`, pageSize, offset]
    )) as Record<string, unknown>[];

    const monthly_salary_paise = Number(sRows[0].monthly_salary_paise);
    const withdrawn_paise = Number(sRows[0].withdrawn_paise ?? 0);
    return {
      staff: {
        id: String(sRows[0].id),
        name: String(sRows[0].name),
        phone: String(sRows[0].phone ?? ""),
        monthly_salary_paise,
        withdrawn_paise,
        remaining_paise: monthly_salary_paise - withdrawn_paise,
        withdrawal_count: Number(sRows[0].withdrawal_count ?? 0),
      },
      month,
      total_withdrawals: Number(wRows[0]?.total_withdrawals ?? 0),
      withdrawals: wRows.map((w) => ({
        id: String(w.id),
        staff_id: String(w.staff_id),
        amount_paise: Number(w.amount_paise),
        withdrawal_date: String(w.withdrawal_date),
        note: String(w.note ?? ""),
        created_at: String(w.created_at),
      })),
    };
  },

  addStaffWithdrawal: async (input: AddWithdrawalInput): Promise<string> => {
    const user = requireUser();
    const sql = getSql();
    const id = uid("wd");
    await sql.query(
      `INSERT INTO staff_withdrawals (id, user_id, staff_id, amount_paise, withdrawal_date, note)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        id,
        user.id,
        input.staff_id,
        Math.round(input.amount_paise),
        input.withdrawal_date,
        input.note || "",
      ]
    );
    return id;
  },

  deleteStaffWithdrawal: async (withdrawalId: string): Promise<void> => {
    const user = requireUser();
    const sql = getSql();
    await sql.query(
      "DELETE FROM staff_withdrawals WHERE id = $1 AND user_id = $2",
      [withdrawalId, user.id]
    );
  },

  listCustomers: async (search?: string): Promise<CustomerSummary[]> => {
    const user = requireUser();
    const sql = getSql();
    const q = (search || "").trim();
    const pattern = `%${q}%`;
    const rows = (await sql.query(
      `SELECT c.id, c.name, c.phone, c.gstin, c.state_code, c.note,
              COALESCE(SUM(CASE WHEN l.entry_type = 'udhar' THEN l.amount_paise ELSE 0 END), 0) AS total_udhar_paise,
              COALESCE(SUM(CASE WHEN l.entry_type = 'payment' THEN l.amount_paise ELSE 0 END), 0) AS total_paid_paise,
              COUNT(l.id) AS entry_count
       FROM customers c
       LEFT JOIN customer_ledger l ON l.customer_id = c.id AND l.user_id = $1
       WHERE c.user_id = $1
         AND ($2 = '' OR c.name ILIKE $3 OR c.phone ILIKE $3 OR c.gstin ILIKE $3)
       GROUP BY c.id
       ORDER BY c.created_at DESC
       LIMIT 20`,
      [user.id, q, pattern]
    )) as Record<string, unknown>[];
    return rows.map((row) => {
      const total_udhar_paise = Number(row.total_udhar_paise ?? 0);
      const total_paid_paise = Number(row.total_paid_paise ?? 0);
      return {
        id: String(row.id),
        name: String(row.name),
        phone: String(row.phone ?? ""),
        gstin: String(row.gstin ?? ""),
        state_code: String(row.state_code ?? ""),
        note: String(row.note ?? ""),
        total_udhar_paise,
        total_paid_paise,
        balance_paise: total_udhar_paise - total_paid_paise,
        entry_count: Number(row.entry_count ?? 0),
      };
    });
  },

  listCustomersPage: async (
    search: string,
    page: number,
    pageSize: number
  ): Promise<CustomersPageResponse> => {
    const user = requireUser();
    const sql = getSql();
    const q = search.trim();
    const pattern = `%${q}%`;
    const offset = Math.max(0, (page - 1) * pageSize);

    const summaryRows = (await sql.query(
      `WITH cust_cte AS (
         SELECT c.id,
                COALESCE(SUM(CASE WHEN l.entry_type = 'udhar' THEN l.amount_paise ELSE 0 END), 0) -
                COALESCE(SUM(CASE WHEN l.entry_type = 'payment' THEN l.amount_paise ELSE 0 END), 0) AS balance_paise
         FROM customers c
         LEFT JOIN customer_ledger l ON l.customer_id = c.id AND l.user_id = $1
         WHERE c.user_id = $1
         GROUP BY c.id
       )
       SELECT
         COUNT(*)::int AS total_customers,
         COALESCE(SUM(CASE WHEN balance_paise > 0 THEN balance_paise ELSE 0 END), 0) AS total_receivable_paise,
         COUNT(*) FILTER (WHERE balance_paise > 0)::int AS udhar_customers_count
       FROM cust_cte`,
      [user.id]
    )) as Record<string, unknown>[];

    const rows = (await sql.query(
      `SELECT c.id, c.name, c.phone, c.gstin, c.state_code, c.note,
              COALESCE(SUM(CASE WHEN l.entry_type = 'udhar' THEN l.amount_paise ELSE 0 END), 0) AS total_udhar_paise,
              COALESCE(SUM(CASE WHEN l.entry_type = 'payment' THEN l.amount_paise ELSE 0 END), 0) AS total_paid_paise,
              COUNT(l.id) AS entry_count,
              COUNT(*) OVER()::int AS total_count
       FROM customers c
       LEFT JOIN customer_ledger l ON l.customer_id = c.id AND l.user_id = $1
       WHERE c.user_id = $1
         AND ($2 = '' OR c.name ILIKE $3 OR c.phone ILIKE $3 OR c.gstin ILIKE $3)
       GROUP BY c.id
       ORDER BY c.created_at DESC
       LIMIT $4 OFFSET $5`,
      [user.id, q, pattern, pageSize, offset]
    )) as Record<string, unknown>[];

    const sum = summaryRows[0] || {};
    return {
      items: rows.map((row) => {
        const total_udhar_paise = Number(row.total_udhar_paise ?? 0);
        const total_paid_paise = Number(row.total_paid_paise ?? 0);
        return {
          id: String(row.id),
          name: String(row.name),
          phone: String(row.phone ?? ""),
          gstin: String(row.gstin ?? ""),
          state_code: String(row.state_code ?? ""),
          note: String(row.note ?? ""),
          total_udhar_paise,
          total_paid_paise,
          balance_paise: total_udhar_paise - total_paid_paise,
          entry_count: Number(row.entry_count ?? 0),
        };
      }),
      total_count: Number(rows[0]?.total_count ?? 0),
      total_customers: Number(sum.total_customers ?? 0),
      total_receivable_paise: Number(sum.total_receivable_paise ?? 0),
      udhar_customers_count: Number(sum.udhar_customers_count ?? 0),
    };
  },

  saveCustomer: async (input: SaveCustomerInput): Promise<string> => {
    const user = requireUser();
    const sql = getSql();
    if (input.id) {
      await sql.query(
        `UPDATE customers SET name = $3, phone = $4, gstin = $5, state_code = $6, note = $7, updated_at = NOW() WHERE id = $1 AND user_id = $2`,
        [
          input.id,
          user.id,
          input.name,
          input.phone || "",
          input.gstin || "",
          input.state_code || "",
          input.note || "",
        ]
      );
      return input.id;
    }
    const id = uid("cust");
    await sql.query(
      `INSERT INTO customers (id, user_id, name, phone, gstin, state_code, note) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        user.id,
        input.name,
        input.phone || "",
        input.gstin || "",
        input.state_code || "",
        input.note || "",
      ]
    );
    return id;
  },

  deleteCustomer: async (customerId: string): Promise<void> => {
    const user = requireUser();
    const sql = getSql();
    await sql.query("DELETE FROM customers WHERE id = $1 AND user_id = $2", [
      customerId,
      user.id,
    ]);
  },

  getCustomerDetail: async (
    customerId: string,
    page = 1,
    pageSize = 10
  ): Promise<CustomerDetailReport> => {
    const user = requireUser();
    const sql = getSql();
    const offset = Math.max(0, (page - 1) * pageSize);
    const cRows = (await sql.query(
      `SELECT c.*,
              COALESCE(SUM(CASE WHEN l.entry_type = 'udhar' THEN l.amount_paise ELSE 0 END), 0) AS total_udhar_paise,
              COALESCE(SUM(CASE WHEN l.entry_type = 'payment' THEN l.amount_paise ELSE 0 END), 0) AS total_paid_paise,
              COUNT(l.id) AS entry_count
       FROM customers c
       LEFT JOIN customer_ledger l ON l.customer_id = c.id AND l.user_id = $2
       WHERE c.id = $1 AND c.user_id = $2
       GROUP BY c.id`,
      [customerId, user.id]
    )) as Record<string, unknown>[];
    if (!cRows[0]) throw new Error("Customer not found");

    const lRows = (await sql.query(
      `SELECT *, COUNT(*) OVER()::int AS total_entries
       FROM customer_ledger
       WHERE customer_id = $1 AND user_id = $2
       ORDER BY entry_date DESC, created_at DESC
       LIMIT $3 OFFSET $4`,
      [customerId, user.id, pageSize, offset]
    )) as Record<string, unknown>[];

    const c = cRows[0];
    const total_udhar_paise = Number(c.total_udhar_paise ?? 0);
    const total_paid_paise = Number(c.total_paid_paise ?? 0);
    return {
      customer: {
        id: String(c.id),
        name: String(c.name),
        phone: String(c.phone ?? ""),
        gstin: String(c.gstin ?? ""),
        state_code: String(c.state_code ?? ""),
        note: String(c.note ?? ""),
        total_udhar_paise,
        total_paid_paise,
        balance_paise: total_udhar_paise - total_paid_paise,
        entry_count: Number(c.entry_count ?? 0),
      },
      total_entries: Number(lRows[0]?.total_entries ?? 0),
      entries: lRows.map((e) => ({
        id: String(e.id),
        customer_id: String(e.customer_id),
        entry_type: String(e.entry_type) as "udhar" | "payment",
        amount_paise: Number(e.amount_paise),
        sale_id: e.sale_id ? String(e.sale_id) : null,
        bill_no: String(e.bill_no ?? ""),
        entry_date: String(e.entry_date),
        note: String(e.note ?? ""),
        created_at: String(e.created_at),
      })),
    };
  },

  addCustomerLedgerEntry: async (
    input: AddCustomerLedgerInput
  ): Promise<string> => {
    const user = requireUser();
    const sql = getSql();
    const id = uid("led");
    await sql.query(
      `INSERT INTO customer_ledger (id, user_id, customer_id, entry_type, amount_paise, entry_date, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        user.id,
        input.customer_id,
        input.entry_type,
        Math.round(input.amount_paise),
        input.entry_date,
        input.note || "",
      ]
    );
    return id;
  },

  deleteCustomerLedgerEntry: async (entryId: string): Promise<void> => {
    const user = requireUser();
    const sql = getSql();
    await sql.query(
      "DELETE FROM customer_ledger WHERE id = $1 AND user_id = $2",
      [entryId, user.id]
    );
  },
};
