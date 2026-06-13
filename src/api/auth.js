import { SESSION_TTL_SECONDS } from "./constants.js";
import { getConfig } from "./db.js";
import { appendSetCookie, isHttps, nowSeconds, parseCookies, randomHex } from "./http.js";

const encoder = new TextEncoder();

async function hmacHex(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function getSessionSecret(env, config) {
  return env.SESSION_SECRET || config.sessionSecret || config.adminPassword || "getkey-session";
}

async function signSessionId(sessionId, env, config) {
  return `${sessionId}.${await hmacHex(sessionId, getSessionSecret(env, config))}`;
}

async function verifySignedSession(raw, env, config) {
  const [sessionId, signature] = String(raw || "").split(".");
  if (!sessionId || !signature) return "";
  const expected = await hmacHex(sessionId, getSessionSecret(env, config));
  return expected === signature ? sessionId : "";
}

export async function getAdminSession(request, env) {
  const config = await getConfig(env);
  const sessionId = await verifySignedSession(parseCookies(request).gk_admin, env, config);
  if (!sessionId) return null;

  const now = nowSeconds();
  const session = await env.DB.prepare(
    "SELECT session_id, csrf_token, expires_at FROM admin_sessions WHERE session_id = ?1 AND expires_at > ?2"
  ).bind(sessionId, now).first();

  return session || null;
}

export async function isAdmin(request, env) {
  return Boolean(await getAdminSession(request, env));
}

export async function createAdminSession(request, env) {
  const config = await getConfig(env);
  const now = nowSeconds();
  const sessionId = randomHex(32);
  const csrfToken = randomHex(32);
  const expiresAt = now + SESSION_TTL_SECONDS;

  await env.DB.prepare(
    `INSERT INTO admin_sessions(session_id, csrf_token, expires_at, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?4)`
  ).bind(sessionId, csrfToken, expiresAt, now).run();

  const signed = await signSessionId(sessionId, env, config);
  const flags = [
    `gk_admin=${encodeURIComponent(signed)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_TTL_SECONDS}`
  ];
  if (isHttps(request)) flags.push("Secure");

  return { sessionId, csrfToken, cookie: flags.join("; ") };
}

export async function clearAdminSession(request, env) {
  const config = await getConfig(env);
  const sessionId = await verifySignedSession(parseCookies(request).gk_admin, env, config);
  if (sessionId) {
    await env.DB.prepare("DELETE FROM admin_sessions WHERE session_id = ?1").bind(sessionId).run();
  }
  return "gk_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
}

export async function requireAdmin(request, env) {
  return await getAdminSession(request, env);
}

export async function adminHeadersWithCookie(cookie) {
  const headers = new Headers();
  appendSetCookie(headers, cookie);
  return headers;
}

