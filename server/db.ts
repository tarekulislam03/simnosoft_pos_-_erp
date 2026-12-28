import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool, Client } from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(webRoot, "..");

for (const candidate of [
  path.join(webRoot, ".env.local"),
  path.join(repoRoot, ".env.local"),
  path.join(webRoot, ".env"),
  path.join(repoRoot, ".env"),
]) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate, override: false });
  }
}

const pooledUrl = process.env.DATABASE_URL || process.env.VITE_DATABASE_URL;
if (!pooledUrl) {
  throw new Error(
    "DATABASE_URL is not set. Run `neon deploy` in the project root to pull Neon env vars into .env.local."
  );
}

export const pool = new Pool({
  connectionString: pooledUrl,
  max: 10,
  idleTimeoutMillis: 30000,
});

export function createDirectClient(): Client {
  const directUrl =
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.DATABASE_URL ||
    process.env.VITE_DATABASE_URL;
  if (!directUrl) {
    throw new Error("DATABASE_URL_UNPOOLED / DATABASE_URL is not set.");
  }
  return new Client({ connectionString: directUrl });
}
