import { getConfig } from "./db.js";
import { nowSeconds } from "./http.js";

function buildShortenerUrl(apiUrl, apiKey, destUrl, format) {
  try {
    const url = new URL(apiUrl);
    url.searchParams.set("api", apiKey);
    url.searchParams.set("url", destUrl);
    if (format) url.searchParams.set("format", format);
    return url.toString();
  } catch {
    return "";
  }
}

function redactApiKey(url) {
  try {
    const parsed = new URL(url);
    if (parsed.searchParams.has("api")) {
      parsed.searchParams.set("api", "***REDACTED***");
    }
    return parsed.toString();
  } catch {
    return String(url).replace(/([?&]api=)[^&]+/g, "$1***REDACTED***");
  }
}

async function fetchText(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return await response.text();
  } catch (error) {
    return `ERROR: ${error.message}`;
  } finally {
    clearTimeout(timeout);
  }
}

async function logShortener(env, kind, requestUrl, responseText) {
  await env.DB.prepare(
    "INSERT INTO debug_logs(created_at, kind, request_url, response_text) VALUES (?1, ?2, ?3, ?4)"
  ).bind(nowSeconds(), kind, redactApiKey(requestUrl), String(responseText || "").slice(0, 4000)).run();
}

export async function shortenUrl(env, destUrl) {
  if (env.DISABLE_SHORTENER === "1") return null;

  const config = await getConfig(env);
  const apiUrl = config.shortenerApiUrl;
  const apiKey = config.shortenerApiKey;
  if (!apiUrl || !apiKey) return null;

  const textRequest = buildShortenerUrl(apiUrl, apiKey, destUrl, "text");
  if (!textRequest) return null;

  const raw = await fetchText(textRequest);
  await logShortener(env, "text", textRequest, raw);
  const text = String(raw || "").trim();
  if (text.startsWith("http")) return text;

  const jsonRequest = buildShortenerUrl(apiUrl, apiKey, destUrl);
  if (!jsonRequest) return null;

  const rawJson = await fetchText(jsonRequest);
  await logShortener(env, "json", jsonRequest, rawJson);

  try {
    const data = JSON.parse(rawJson);
    const candidate = data.shortenedUrl || data.short_url || data.shorturl || data.url;
    if (typeof candidate === "string" && candidate.startsWith("http")) return candidate;
  } catch {
    return null;
  }

  return null;
}

export async function readDebugLog(env) {
  const rows = await env.DB.prepare(
    "SELECT created_at, kind, request_url, response_text FROM debug_logs ORDER BY id DESC LIMIT 30"
  ).all();

  return (rows.results || []).map((row) => {
    const created = new Date(Number(row.created_at) * 1000).toISOString();
    return `${created} [${row.kind}]\nREQUEST: ${row.request_url}\nRESPONSE: ${row.response_text}`;
  }).join("\n\n");
}

