import crypto from "node:crypto";
import fs from "node:fs";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db.js";
import { runMigrations } from "./migrate.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "..", "dist");
const PORT = Number(process.env.PORT || 3001);
const AUTH_SECRET =
  process.env.AUTH_SECRET ||
  crypto
    .createHash("sha256")
    .update(process.env.DATABASE_URL || "dukandari-dev-secret")
    .digest("hex");

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

interface AuthUser {
  id: string;
  store_name: string;
  email: string;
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

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signToken(user: AuthUser): string {
  const payload = Buffer.from(
    JSON.stringify({ id: user.id, store_name: user.store_name, email: user.email })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyToken(token: string): AuthUser | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as AuthUser;
  } catch {
    return null;
  }
}

function getAuthUser(req: IncomingMessage): AuthUser | null {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  return verifyToken(header.slice(7).trim());
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function sendError(res: ServerResponse, status: number, message: string): void {
  sendJson(res, status, { error: message });
}

async function readBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return (raw ? JSON.parse(raw) : {}) as T;
}

function mapProduct(row: Record<string, unknown>) {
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

function mapSaleItem(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    product_id: row.product_id == null ? null : String(row.product_id),
    brand: String(row.brand),
    product_name: String(row.product_name),
    shade_code: String(row.shade_code ?? ""),
    pack_size: String(row.pack_size ?? ""),
    base: String(row.base ?? ""),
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

function mapSale(row: Record<string, unknown>, items: Record<string, unknown>[]) {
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
    payment_mode: String(row.payment_mode),
    status: String(row.status),
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
    cancelled_at:
      row.cancelled_at instanceof Date
        ? row.cancelled_at.toISOString()
        : row.cancelled_at
          ? String(row.cancelled_at)
          : null,
    items: items.map(mapSaleItem),
  };
}

async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL
): Promise<boolean> {
  const pathname = url.pathname;
  const method = req.method || "GET";

  if (pathname === "/api/health" && method === "GET") {
    const r = await pool.query("SELECT 1 AS ok");
    sendJson(res, 200, { ok: r.rows[0]?.ok === 1, database: "neon-postgres" });
    return true;
  }

  // Auth routes
  if (pathname === "/api/auth/register" && method === "POST") {
    const body = await readBody<{
      store_name: string;
      email: string;
      password: string;
    }>(req);
    const storeName = (body.store_name || "").trim();
    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";
    if (!storeName || !email || password.length < 4) {
      sendError(
        res,
        400,
        "Store name, email, and password (min 4 chars) are required."
      );
      return true;
    }

    const existing = await pool.query(
      "SELECT id FROM users WHERE email = $1",
      [email]
    );
    if (existing.rows.length > 0) {
      sendError(res, 409, "An account with this email already exists.");
      return true;
    }

    const userId = uid("usr");
    const pwHash = hashPassword(password);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO users (id, store_name, email, password_hash) VALUES ($1, $2, $3, $4)`,
        [userId, storeName, email, pwHash]
      );
      await client.query(
        `INSERT INTO settings (user_id, shop_name, address, phone, gstin, state_code)
         VALUES ($1, $2, '', '', '', '19')
         ON CONFLICT (user_id) DO NOTHING`,
        [userId, storeName]
      );
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }

    const user: AuthUser = { id: userId, store_name: storeName, email };
    sendJson(res, 201, { token: signToken(user), user });
    return true;
  }

  if (pathname === "/api/auth/login" && method === "POST") {
    const body = await readBody<{ email: string; password: string }>(req);
    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";
    const r = await pool.query(
      "SELECT id, store_name, email, password_hash FROM users WHERE email = $1",
      [email]
    );
    const row = r.rows[0];
    if (!row || !verifyPassword(password, String(row.password_hash))) {
      sendError(res, 401, "Invalid email or password.");
      return true;
    }
    const user: AuthUser = {
      id: String(row.id),
      store_name: String(row.store_name),
      email: String(row.email),
    };
    sendJson(res, 200, { token: signToken(user), user });
    return true;
  }

  const authUser = getAuthUser(req);
  if (!authUser) {
    sendError(res, 401, "Authentication required. Please log in to your store.");
    return true;
  }
  const userId = authUser.id;

  if (pathname === "/api/auth/me" && method === "GET") {
    sendJson(res, 200, { user: authUser });
    return true;
  }

  // Settings
  if (pathname === "/api/settings" && method === "GET") {
    const r = await pool.query(
      "SELECT shop_name, address, phone, gstin, state_code FROM settings WHERE user_id = $1",
      [userId]
    );
    sendJson(
      res,
      200,
      r.rows[0] ?? {
        shop_name: authUser.store_name || "DukanDari Store",
        address: "",
        phone: "",
        gstin: "",
        state_code: "19",
      }
    );
    return true;
  }

  if (pathname === "/api/settings" && method === "PUT") {
    const body = await readBody<{
      shop_name: string;
      address: string;
      phone: string;
      gstin: string;
      state_code: string;
    }>(req);
    await pool.query(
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
        userId,
        body.shop_name || authUser.store_name,
        body.address || "",
        body.phone || "",
        body.gstin || "",
        body.state_code || "19",
      ]
    );
    sendJson(res, 200, body);
    return true;
  }

  // Products
  if (pathname === "/api/products" && method === "GET") {
    const search = (url.searchParams.get("search") || "").trim();
    const pattern = `%${search}%`;
    const r = await pool.query(
      `SELECT p.id, p.brand, p.name, p.shade_code, p.pack_size,
              p.selling_price, p.purchase_price, p.gst_percent, p.hsn_code,
              p.reorder_level,
              COALESCE(SUM(m.qty_change), 0) AS current_stock
       FROM products p
       LEFT JOIN stock_movements m ON m.product_id = p.id AND m.user_id = $1
       WHERE p.user_id = $1
         AND ($2 = '' OR p.name ILIKE $3 OR p.brand ILIKE $3 OR p.shade_code ILIKE $3 OR p.hsn_code ILIKE $3)
       GROUP BY p.id
       ORDER BY p.created_at DESC`,
      [userId, search, pattern]
    );
    sendJson(res, 200, r.rows.map(mapProduct));
    return true;
  }

  if (pathname === "/api/products" && method === "POST") {
    const body = await readBody<{
      id: string | null;
      brand: string;
      name: string;
      shade_code: string;
      pack_size: string;
      selling_price: number;
      purchase_price: number;
      gst_percent: number;
      hsn_code: string;
      reorder_level: number;
      opening_stock: number | null;
    }>(req);

    if (body.id) {
      await pool.query(
        `UPDATE products
         SET brand = $3, name = $4, shade_code = $5, pack_size = $6,
             selling_price = $7, purchase_price = $8, gst_percent = $9,
             hsn_code = $10, reorder_level = $11, updated_at = NOW()
         WHERE id = $1 AND user_id = $2`,
        [
          body.id,
          userId,
          body.brand,
          body.name,
          body.shade_code || "",
          body.pack_size || "",
          Math.round(body.selling_price),
          Math.round(body.purchase_price),
          body.gst_percent,
          body.hsn_code || "",
          body.reorder_level,
        ]
      );
      sendJson(res, 200, { id: body.id });
      return true;
    }

    const id = uid("prod");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO products (id, user_id, brand, name, shade_code, pack_size, selling_price, purchase_price, gst_percent, hsn_code, reorder_level)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          id,
          userId,
          body.brand,
          body.name,
          body.shade_code || "",
          body.pack_size || "",
          Math.round(body.selling_price),
          Math.round(body.purchase_price),
          body.gst_percent,
          body.hsn_code || "",
          body.reorder_level,
        ]
      );
      if (body.opening_stock && body.opening_stock !== 0) {
        await client.query(
          `INSERT INTO stock_movements (id, user_id, product_id, qty_change, movement_type, note)
           VALUES ($1, $2, $3, $4, 'opening', 'Opening stock')`,
          [uid("mov"), userId, id, body.opening_stock]
        );
      }
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
    sendJson(res, 201, { id });
    return true;
  }

  const addStockMatch = pathname.match(/^\/api\/products\/([^/]+)\/stock$/);
  if (addStockMatch && method === "POST") {
    const productId = decodeURIComponent(addStockMatch[1]);
    const body = await readBody<{ qty: number; note: string }>(req);
    if (!body.qty || body.qty === 0) {
      sendError(res, 400, "Quantity must be non-zero");
      return true;
    }
    const owns = await pool.query(
      "SELECT id FROM products WHERE id = $1 AND user_id = $2",
      [productId, userId]
    );
    if (owns.rows.length === 0) {
      sendError(res, 404, "Product not found");
      return true;
    }
    await pool.query(
      `INSERT INTO stock_movements (id, user_id, product_id, qty_change, movement_type, note)
       VALUES ($1, $2, $3, $4, 'purchase', $5)`,
      [uid("mov"), userId, productId, body.qty, body.note || "Stock added"]
    );
    const r = await pool.query(
      "SELECT COALESCE(SUM(qty_change), 0) AS current_stock FROM stock_movements WHERE product_id = $1 AND user_id = $2",
      [productId, userId]
    );
    sendJson(res, 200, { current_stock: Number(r.rows[0]?.current_stock ?? 0) });
    return true;
  }

  const productMatch = pathname.match(/^\/api\/products\/([^/]+)$/);
  if (productMatch && method === "DELETE") {
    const productId = decodeURIComponent(productMatch[1]);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "DELETE FROM stock_movements WHERE product_id = $1 AND user_id = $2",
        [productId, userId]
      );
      await client.query(
        "DELETE FROM products WHERE id = $1 AND user_id = $2",
        [productId, userId]
      );
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  // Sales
  if (pathname === "/api/sales" && method === "GET") {
    const search = (url.searchParams.get("search") || "").trim();
    const fromDate = url.searchParams.get("fromDate") || "";
    const toDate = url.searchParams.get("toDate") || "";
    const pattern = `%${search}%`;

    const summaryRes = await pool.query(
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
      [userId]
    );

    const listRes = await pool.query(
      `SELECT s.id, s.bill_no, s.customer_name, s.customer_phone, s.total_paise,
              COALESCE(p.mode, 'cash') AS payment_mode, s.status, s.created_at
       FROM sales s
       LEFT JOIN payments p ON p.sale_id = s.id
       WHERE s.user_id = $1
         AND ($2 = '' OR s.bill_no ILIKE $3 OR s.customer_name ILIKE $3 OR s.customer_phone ILIKE $3)
         AND ($4 = '' OR s.created_at::date >= $4::date)
         AND ($5 = '' OR s.created_at::date <= $5::date)
       ORDER BY s.created_at DESC
       LIMIT 200`,
      [userId, search, pattern, fromDate, toDate]
    );

    const s = summaryRes.rows[0] || {};
    sendJson(res, 200, {
      today_total_paise: Number(s.today_total_paise ?? 0),
      today_count: Number(s.today_count ?? 0),
      month_total_paise: Number(s.month_total_paise ?? 0),
      month_count: Number(s.month_count ?? 0),
      month_udhar_paise: Number(s.month_udhar_paise ?? 0),
      month_customers_count: Number(s.month_customers_count ?? 0),
      sales: listRes.rows.map((row) => ({
        id: String(row.id),
        bill_no: String(row.bill_no),
        customer_name: String(row.customer_name ?? ""),
        customer_phone: String(row.customer_phone ?? ""),
        total_paise: Number(row.total_paise),
        payment_mode: String(row.payment_mode),
        status: String(row.status),
        created_at:
          row.created_at instanceof Date
            ? row.created_at.toISOString()
            : String(row.created_at),
      })),
    });
    return true;
  }

  if (pathname === "/api/sales" && method === "POST") {
    const body = await readBody<{
      customer_id?: string | null;
      paid_paise?: number;
      customer_name: string;
      customer_phone: string;
      customer_gstin?: string;
      customer_state_code?: string;
      discount_paise: number;
      payment_mode: string;
      items: {
        product_id: string;
        qty: number;
        rate_paise: number;
        pack_size?: string;
        base?: string;
      }[];
    }>(req);

    if (!body.items?.length) {
      sendError(res, 400, "Cannot create a sale with no items");
      return true;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const settingsRes = await client.query(
        "SELECT state_code FROM settings WHERE user_id = $1",
        [userId]
      );
      const shopState = String(settingsRes.rows[0]?.state_code || "19");
      const buyerState =
        body.customer_state_code ||
        (body.customer_gstin ? body.customer_gstin.slice(0, 2) : shopState);
      const isInterstate = buyerState !== shopState;

      let subtotal_paise = 0;
      let cgst_paise = 0;
      let sgst_paise = 0;
      let igst_paise = 0;

      const saleId = uid("sale");
      const itemsToInsert: Record<string, unknown>[] = [];

      for (const item of body.items) {
        const prodRes = await client.query(
          `SELECT p.id, p.brand, p.name, p.shade_code, p.pack_size, p.hsn_code, p.gst_percent, p.purchase_price,
                  COALESCE(SUM(m.qty_change), 0) AS current_stock
           FROM products p
           LEFT JOIN stock_movements m ON m.product_id = p.id AND m.user_id = $2
           WHERE p.id = $1 AND p.user_id = $2
           GROUP BY p.id`,
          [item.product_id, userId]
        );
        const prod = prodRes.rows[0];
        if (!prod) {
          throw new Error(`Product not found: ${item.product_id}`);
        }
        const currentStock = Number(prod.current_stock ?? 0);
        if (currentStock < item.qty) {
          throw new Error(`Insufficient stock for ${prod.name}`);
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
          product_id: prod.id,
          brand: prod.brand,
          product_name: prod.name,
          shade_code: prod.shade_code || "",
          pack_size:
            item.pack_size !== undefined
              ? item.pack_size.trim()
              : prod.pack_size || "",
          base: (item.base ?? "").trim(),
          hsn_code: prod.hsn_code || "",
          qty: item.qty,
          rate_paise: Math.round(item.rate_paise),
          purchase_price_paise: Math.round(Number(prod.purchase_price ?? 0)),
          gst_percent: gstRate,
          taxable_paise: taxable,
          cgst_paise: itemCgst,
          sgst_paise: itemSgst,
          igst_paise: itemIgst,
          line_total_paise: lineTotal,
        });
      }

      const discount_paise = Math.round(body.discount_paise || 0);
      const netBeforeRound = Math.max(0, subtotal_paise - discount_paise);
      const total_paise = Math.max(0, Math.round(netBeforeRound / 100) * 100);
      const round_off_paise = total_paise - netBeforeRound;

      const countRes = await client.query(
        "SELECT COUNT(*) AS cnt FROM sales WHERE user_id = $1",
        [userId]
      );
      const billNo = `INV-${String(Number(countRes.rows[0]?.cnt ?? 0) + 1).padStart(4, "0")}`;

      const paymentMode = body.payment_mode || "cash";
      const saleRes = await client.query(
        `INSERT INTO sales (id, user_id, bill_no, customer_name, customer_phone, customer_gstin, customer_state_code,
                            subtotal_paise, discount_paise, cgst_paise, sgst_paise, igst_paise,
                            round_off_paise, total_paise, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'completed')
         RETURNING *`,
        [
          saleId,
          userId,
          billNo,
          body.customer_name || "Walk-in Customer",
          body.customer_phone || "",
          body.customer_gstin || "",
          buyerState,
          subtotal_paise,
          discount_paise,
          cgst_paise,
          sgst_paise,
          igst_paise,
          round_off_paise,
          total_paise,
        ]
      );

      await client.query(
        `INSERT INTO payments (id, user_id, sale_id, mode, amount_paise)
         VALUES ($1, $2, $3, $4, $5)`,
        [uid("pay"), userId, saleId, paymentMode, total_paise]
      );

      for (const it of itemsToInsert) {
        await client.query(
          `INSERT INTO sale_items (id, user_id, sale_id, product_id, brand, product_name, shade_code, pack_size, base, hsn_code,
                                   qty, rate_paise, purchase_price_paise, gst_percent, taxable_paise, cgst_paise, sgst_paise, igst_paise, line_total_paise)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
          [
            it.id,
            userId,
            saleId,
            it.product_id,
            it.brand,
            it.product_name,
            it.shade_code,
            it.pack_size,
            it.base,
            it.hsn_code,
            it.qty,
            it.rate_paise,
            it.purchase_price_paise,
            it.gst_percent,
            it.taxable_paise,
            it.cgst_paise,
            it.sgst_paise,
            it.igst_paise,
            it.line_total_paise,
          ]
        );
        await client.query(
          `INSERT INTO stock_movements (id, user_id, product_id, qty_change, movement_type, reference_id, note)
           VALUES ($1, $2, $3, $4, 'sale', $5, $6)`,
          [uid("mov"), userId, it.product_id, -Number(it.qty), saleId, `Sale ${billNo}`]
        );
      }

      if (body.customer_id && body.payment_mode === "credit") {
        await client.query(
          `INSERT INTO customer_ledger (id, user_id, customer_id, entry_type, amount_paise, sale_id, bill_no, entry_date, note)
           VALUES ($1, $2, $3, 'udhar', $4, $5, $6, $7, $8)`,
          [
            uid("led"),
            userId,
            body.customer_id,
            total_paise,
            saleId,
            billNo,
            todayIsoDate(),
            `Credit bill ${billNo}`,
          ]
        );
        const paid = Math.round(body.paid_paise || 0);
        if (paid > 0) {
          await client.query(
            `INSERT INTO customer_ledger (id, user_id, customer_id, entry_type, amount_paise, sale_id, bill_no, entry_date, note)
             VALUES ($1, $2, $3, 'payment', $4, $5, $6, $7, $8)`,
            [
              uid("led"),
              userId,
              body.customer_id,
              paid,
              saleId,
              billNo,
              todayIsoDate(),
              `Part payment on ${billNo}`,
            ]
          );
        }
      }

      await client.query("COMMIT");
      sendJson(
        res,
        201,
        mapSale({ ...saleRes.rows[0], payment_mode: paymentMode }, itemsToInsert)
      );
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
    return true;
  }

  const cancelSaleMatch = pathname.match(/^\/api\/sales\/([^/]+)\/cancel$/);
  if (cancelSaleMatch && method === "POST") {
    const saleId = decodeURIComponent(cancelSaleMatch[1]);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const saleRes = await client.query(
        "SELECT * FROM sales WHERE id = $1 AND user_id = $2",
        [saleId, userId]
      );
      if (!saleRes.rows[0]) {
        await client.query("ROLLBACK");
        sendError(res, 404, "Sale not found");
        return true;
      }
      const itemsRes = await client.query(
        "SELECT * FROM sale_items WHERE sale_id = $1 AND user_id = $2",
        [saleId, userId]
      );
      if (saleRes.rows[0].status !== "cancelled") {
        await client.query(
          "UPDATE sales SET status = 'cancelled', cancelled_at = NOW() WHERE id = $1 AND user_id = $2",
          [saleId, userId]
        );
        for (const it of itemsRes.rows) {
          if (!it.product_id) continue;
          await client.query(
            `INSERT INTO stock_movements (id, user_id, product_id, qty_change, movement_type, reference_id, note)
             VALUES ($1, $2, $3, $4, 'cancel', $5, $6)`,
            [
              uid("mov"),
              userId,
              it.product_id,
              Number(it.qty),
              saleId,
              `Cancelled ${saleRes.rows[0].bill_no}`,
            ]
          );
        }
        await client.query(
          "DELETE FROM customer_ledger WHERE sale_id = $1 AND user_id = $2",
          [saleId, userId]
        );
      }
      const updatedRes = await client.query(
        `SELECT s.*, COALESCE(p.mode, 'cash') AS payment_mode
         FROM sales s
         LEFT JOIN payments p ON p.sale_id = s.id
         WHERE s.id = $1 AND s.user_id = $2`,
        [saleId, userId]
      );
      await client.query("COMMIT");
      sendJson(res, 200, mapSale(updatedRes.rows[0], itemsRes.rows));
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
    return true;
  }

  const saleMatch = pathname.match(/^\/api\/sales\/([^/]+)$/);
  if (saleMatch && method === "GET") {
    const saleId = decodeURIComponent(saleMatch[1]);
    const saleRes = await pool.query(
      `SELECT s.*, COALESCE(p.mode, 'cash') AS payment_mode
       FROM sales s
       LEFT JOIN payments p ON p.sale_id = s.id
       WHERE s.id = $1 AND s.user_id = $2`,
      [saleId, userId]
    );
    if (!saleRes.rows[0]) {
      sendError(res, 404, "Sale not found");
      return true;
    }
    const itemsRes = await pool.query(
      "SELECT * FROM sale_items WHERE sale_id = $1 AND user_id = $2",
      [saleId, userId]
    );
    sendJson(res, 200, mapSale(saleRes.rows[0], itemsRes.rows));
    return true;
  }

  // Staff
  if (pathname === "/api/staff" && method === "GET") {
    const month = url.searchParams.get("month") || todayIsoDate().slice(0, 7);
    const search = (url.searchParams.get("search") || "").trim();
    const pattern = `%${search}%`;
    const r = await pool.query(
      `SELECT s.id, s.name, s.phone, s.monthly_salary_paise,
              COALESCE(SUM(w.amount_paise), 0) AS withdrawn_paise,
              COUNT(w.id) AS withdrawal_count
       FROM staff s
       LEFT JOIN staff_withdrawals w
         ON w.staff_id = s.id AND w.user_id = $1 AND w.withdrawal_date LIKE $2
       WHERE s.user_id = $1
         AND ($3 = '' OR s.name ILIKE $4 OR s.phone ILIKE $4)
       GROUP BY s.id
       ORDER BY s.created_at DESC`,
      [userId, `${month}%`, search, pattern]
    );
    sendJson(
      res,
      200,
      r.rows.map((row) => {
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
      })
    );
    return true;
  }

  if (pathname === "/api/staff" && method === "POST") {
    const body = await readBody<{
      id: string | null;
      name: string;
      phone: string;
      monthly_salary_paise: number;
    }>(req);
    if (body.id) {
      await pool.query(
        `UPDATE staff SET name = $3, phone = $4, monthly_salary_paise = $5, updated_at = NOW() WHERE id = $1 AND user_id = $2`,
        [body.id, userId, body.name, body.phone || "", Math.round(body.monthly_salary_paise)]
      );
      sendJson(res, 200, { id: body.id });
      return true;
    }
    const id = uid("staff");
    await pool.query(
      `INSERT INTO staff (id, user_id, name, phone, monthly_salary_paise) VALUES ($1, $2, $3, $4, $5)`,
      [id, userId, body.name, body.phone || "", Math.round(body.monthly_salary_paise)]
    );
    sendJson(res, 201, { id });
    return true;
  }

  const staffReportMatch = pathname.match(/^\/api\/staff\/([^/]+)\/report$/);
  if (staffReportMatch && method === "GET") {
    const staffId = decodeURIComponent(staffReportMatch[1]);
    const month = url.searchParams.get("month") || todayIsoDate().slice(0, 7);
    const sRes = await pool.query(
      "SELECT * FROM staff WHERE id = $1 AND user_id = $2",
      [staffId, userId]
    );
    if (!sRes.rows[0]) {
      sendError(res, 404, "Staff member not found");
      return true;
    }
    const wRes = await pool.query(
      `SELECT * FROM staff_withdrawals WHERE staff_id = $1 AND user_id = $2 AND withdrawal_date LIKE $3 ORDER BY withdrawal_date DESC, created_at DESC`,
      [staffId, userId, `${month}%`]
    );
    const monthly_salary_paise = Number(sRes.rows[0].monthly_salary_paise);
    const withdrawn_paise = wRes.rows.reduce(
      (sum, w) => sum + Number(w.amount_paise),
      0
    );
    sendJson(res, 200, {
      staff: {
        id: String(sRes.rows[0].id),
        name: String(sRes.rows[0].name),
        phone: String(sRes.rows[0].phone ?? ""),
        monthly_salary_paise,
        withdrawn_paise,
        remaining_paise: monthly_salary_paise - withdrawn_paise,
        withdrawal_count: wRes.rows.length,
      },
      month,
      withdrawals: wRes.rows.map((w) => ({
        id: String(w.id),
        staff_id: String(w.staff_id),
        amount_paise: Number(w.amount_paise),
        withdrawal_date: String(w.withdrawal_date),
        note: String(w.note ?? ""),
        created_at:
          w.created_at instanceof Date ? w.created_at.toISOString() : String(w.created_at),
      })),
    });
    return true;
  }

  const staffMatch = pathname.match(/^\/api\/staff\/([^/]+)$/);
  if (staffMatch && method === "DELETE") {
    await pool.query("DELETE FROM staff WHERE id = $1 AND user_id = $2", [
      decodeURIComponent(staffMatch[1]),
      userId,
    ]);
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (pathname === "/api/staff-withdrawals" && method === "POST") {
    const body = await readBody<{
      staff_id: string;
      amount_paise: number;
      withdrawal_date: string;
      note: string;
    }>(req);
    const owns = await pool.query(
      "SELECT id FROM staff WHERE id = $1 AND user_id = $2",
      [body.staff_id, userId]
    );
    if (owns.rows.length === 0) {
      sendError(res, 404, "Staff member not found");
      return true;
    }
    const id = uid("wd");
    await pool.query(
      `INSERT INTO staff_withdrawals (id, user_id, staff_id, amount_paise, withdrawal_date, note)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, userId, body.staff_id, Math.round(body.amount_paise), body.withdrawal_date, body.note || ""]
    );
    sendJson(res, 201, { id });
    return true;
  }

  const wdMatch = pathname.match(/^\/api\/staff-withdrawals\/([^/]+)$/);
  if (wdMatch && method === "DELETE") {
    await pool.query(
      "DELETE FROM staff_withdrawals WHERE id = $1 AND user_id = $2",
      [decodeURIComponent(wdMatch[1]), userId]
    );
    sendJson(res, 200, { ok: true });
    return true;
  }

  // Customers
  if (pathname === "/api/customers" && method === "GET") {
    const search = (url.searchParams.get("search") || "").trim();
    const pattern = `%${search}%`;
    const r = await pool.query(
      `SELECT c.id, c.name, c.phone, c.gstin, c.state_code, c.note,
              COALESCE(SUM(CASE WHEN l.entry_type = 'udhar' THEN l.amount_paise ELSE 0 END), 0) AS total_udhar_paise,
              COALESCE(SUM(CASE WHEN l.entry_type = 'payment' THEN l.amount_paise ELSE 0 END), 0) AS total_paid_paise,
              COUNT(l.id) AS entry_count
       FROM customers c
       LEFT JOIN customer_ledger l ON l.customer_id = c.id AND l.user_id = $1
       WHERE c.user_id = $1
         AND ($2 = '' OR c.name ILIKE $3 OR c.phone ILIKE $3 OR c.gstin ILIKE $3)
       GROUP BY c.id
       ORDER BY c.created_at DESC`,
      [userId, search, pattern]
    );
    sendJson(
      res,
      200,
      r.rows.map((row) => {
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
      })
    );
    return true;
  }

  if (pathname === "/api/customers" && method === "POST") {
    const body = await readBody<{
      id: string | null;
      name: string;
      phone: string;
      gstin: string;
      state_code: string;
      note: string;
    }>(req);
    if (body.id) {
      await pool.query(
        `UPDATE customers SET name = $3, phone = $4, gstin = $5, state_code = $6, note = $7, updated_at = NOW() WHERE id = $1 AND user_id = $2`,
        [
          body.id,
          userId,
          body.name,
          body.phone || "",
          body.gstin || "",
          body.state_code || "",
          body.note || "",
        ]
      );
      sendJson(res, 200, { id: body.id });
      return true;
    }
    const id = uid("cust");
    await pool.query(
      `INSERT INTO customers (id, user_id, name, phone, gstin, state_code, note) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, userId, body.name, body.phone || "", body.gstin || "", body.state_code || "", body.note || ""]
    );
    sendJson(res, 201, { id });
    return true;
  }

  const custDetailMatch = pathname.match(/^\/api\/customers\/([^/]+)\/detail$/);
  if (custDetailMatch && method === "GET") {
    const customerId = decodeURIComponent(custDetailMatch[1]);
    const cRes = await pool.query(
      "SELECT * FROM customers WHERE id = $1 AND user_id = $2",
      [customerId, userId]
    );
    if (!cRes.rows[0]) {
      sendError(res, 404, "Customer not found");
      return true;
    }
    const lRes = await pool.query(
      `SELECT * FROM customer_ledger WHERE customer_id = $1 AND user_id = $2 ORDER BY entry_date DESC, created_at DESC`,
      [customerId, userId]
    );
    const total_udhar_paise = lRes.rows
      .filter((e) => e.entry_type === "udhar")
      .reduce((sum, e) => sum + Number(e.amount_paise), 0);
    const total_paid_paise = lRes.rows
      .filter((e) => e.entry_type === "payment")
      .reduce((sum, e) => sum + Number(e.amount_paise), 0);
    const c = cRes.rows[0];
    sendJson(res, 200, {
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
        entry_count: lRes.rows.length,
      },
      entries: lRes.rows.map((e) => ({
        id: String(e.id),
        customer_id: String(e.customer_id),
        entry_type: String(e.entry_type),
        amount_paise: Number(e.amount_paise),
        sale_id: e.sale_id ? String(e.sale_id) : null,
        bill_no: String(e.bill_no ?? ""),
        entry_date: String(e.entry_date),
        note: String(e.note ?? ""),
        created_at:
          e.created_at instanceof Date ? e.created_at.toISOString() : String(e.created_at),
      })),
    });
    return true;
  }

  const custMatch = pathname.match(/^\/api\/customers\/([^/]+)$/);
  if (custMatch && method === "DELETE") {
    await pool.query("DELETE FROM customers WHERE id = $1 AND user_id = $2", [
      decodeURIComponent(custMatch[1]),
      userId,
    ]);
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (pathname === "/api/customer-ledger" && method === "POST") {
    const body = await readBody<{
      customer_id: string;
      entry_type: "udhar" | "payment";
      amount_paise: number;
      entry_date: string;
      note: string;
    }>(req);
    const owns = await pool.query(
      "SELECT id FROM customers WHERE id = $1 AND user_id = $2",
      [body.customer_id, userId]
    );
    if (owns.rows.length === 0) {
      sendError(res, 404, "Customer not found");
      return true;
    }
    const id = uid("led");
    await pool.query(
      `INSERT INTO customer_ledger (id, user_id, customer_id, entry_type, amount_paise, entry_date, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, userId, body.customer_id, body.entry_type, Math.round(body.amount_paise), body.entry_date, body.note || ""]
    );
    sendJson(res, 201, { id });
    return true;
  }

  const ledgerMatch = pathname.match(/^\/api\/customer-ledger\/([^/]+)$/);
  if (ledgerMatch && method === "DELETE") {
    await pool.query(
      "DELETE FROM customer_ledger WHERE id = $1 AND user_id = $2",
      [decodeURIComponent(ledgerMatch[1]), userId]
    );
    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}

function serveStatic(res: ServerResponse, pathname: string): void {
  if (!fs.existsSync(distDir)) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Frontend not built yet. Run `npm run build` in web/.");
    return;
  }
  const cleanPath = pathname === "/" ? "/index.html" : pathname;
  let filePath = path.join(distDir, cleanPath);
  if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, "index.html");
  }
  const ext = path.extname(filePath);
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      const handled = await handleApi(req, res, url);
      if (!handled) {
        sendError(res, 404, `Unknown endpoint: ${req.method} ${url.pathname}`);
      }
      return;
    }
    serveStatic(res, url.pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      sendError(res, 500, err instanceof Error ? err.message : String(err));
    }
  }
});

runMigrations()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`DukanDari web server listening on http://localhost:${PORT} (Neon Postgres connected)`);
    });
  })
  .catch((err) => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  });
