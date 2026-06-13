import { MAX_JSON_BYTES } from "./constants.js";

export function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

export function json(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-CSRF-Token",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

export function text(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

export async function readJsonBody(request) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_JSON_BYTES) {
    throw new Error("Request body too large");
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_JSON_BYTES) {
    throw new Error("Request body too large");
  }
  if (!raw.trim()) return {};

  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function parseCookies(request) {
  const header = request.headers.get("cookie") || "";
  const cookies = {};

  for (const part of header.split(";")) {
    const value = part.trim();
    if (!value) continue;
    const separator = value.indexOf("=");
    if (separator === -1) {
      cookies[decodeURIComponent(value)] = "";
      continue;
    }
    cookies[decodeURIComponent(value.slice(0, separator))] = decodeURIComponent(value.slice(separator + 1));
  }

  return cookies;
}

export function getClientIp(request) {
  const cfIp = request.headers.get("cf-connecting-ip");
  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const raw = cfIp || forwardedFor || realIp || "unknown";
  return String(raw).split(",")[0].trim().replace(/^::ffff:/, "") || "unknown";
}

export function randomHex(bytes = 16) {
  const values = new Uint8Array(bytes);
  crypto.getRandomValues(values);
  return Array.from(values, (value) => value.toString(16).padStart(2, "0")).join("");
}

export function isHttps(request) {
  return new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
}

export function appendSetCookie(headers, cookie) {
  headers.append("Set-Cookie", cookie);
  return headers;
}

