import { DEFAULT_CONFIG } from "./constants.js";
import { nowSeconds } from "./http.js";

export async function getConfig(env) {
  const rows = await env.DB.prepare("SELECT key, value FROM config").all();
  const config = { ...DEFAULT_CONFIG };

  for (const row of rows.results || []) {
    config[row.key] = row.value;
  }

  if (env.SHORTENER_API_URL) config.shortenerApiUrl = env.SHORTENER_API_URL;
  if (env.SHORTENER_API_KEY) config.shortenerApiKey = env.SHORTENER_API_KEY;
  if (env.BASE_URL) config.baseUrl = env.BASE_URL;

  if (config.siteName === "KEY SYSTEM") config.siteName = "ACC SYSTEM";
  if (config.siteDescription === "Lấy key miễn phí ngay!") config.siteDescription = "Lấy acc miễn phí ngay!";

  return config;
}

export async function saveConfigValues(env, values) {
  const updatedAt = nowSeconds();
  const statements = Object.entries(values).map(([key, value]) =>
    env.DB.prepare(
      `INSERT INTO config(key, value, updated_at)
       VALUES (?1, ?2, ?3)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).bind(key, String(value ?? ""), updatedAt)
  );

  if (statements.length) {
    await env.DB.batch(statements);
  }
}

export async function setConfigValue(env, key, value) {
  await saveConfigValues(env, { [key]: value });
}

export async function countAvailableKeys(env) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS count FROM keys WHERE status = 'available'").first();
  return Number(row?.count || 0);
}
