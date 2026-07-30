import { sha256Hex } from "./http.js";

const CACHE_TTL_SECONDS = 24 * 60 * 60;

function isTrue(value) {
  return value === true || value === "yes";
}

export function isBlockedProxyCheckDetection(detections) {
  return isTrue(detections?.vpn)
    || isTrue(detections?.proxy)
    || isTrue(detections?.tor)
    || isTrue(detections?.TOR)
    || isTrue(detections?.openvpn);
}

export function isBlockedProxyCheckResult(result) {
  return isBlockedProxyCheckDetection(result?.detections)
    || (result?.network?.asn === "AS13335" && result?.detections?.hosting === true);
}

export async function isBlockedIp(env, ip, now) {
  if (!env.IP_REPUTATION_API_KEY) return false;

  const ipHash = await sha256Hex(ip);
  const cached = await env.DB.prepare(
    "SELECT verdict FROM ip_reputation_cache WHERE ip_hash = ?1 AND expires_at > ?2"
  ).bind(ipHash, now).first();
  if (cached) return cached.verdict === "block";

  let response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const endpoint = new URL(`https://proxycheck.io/v3/${encodeURIComponent(ip)}`);
    endpoint.searchParams.set("key", env.IP_REPUTATION_API_KEY);
    endpoint.searchParams.set("tag", "0");
    response = await fetch(endpoint, { signal: controller.signal });
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    return false;
  }
  if (!response.ok || !["ok", "warning"].includes(data?.status)) return false;

  const blocked = isBlockedProxyCheckResult(data?.[data?.ip || ip]);
  await env.DB.prepare(
    `INSERT INTO ip_reputation_cache(ip_hash, verdict, expires_at, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?4)
     ON CONFLICT(ip_hash) DO UPDATE SET
       verdict = excluded.verdict,
       expires_at = excluded.expires_at,
       updated_at = excluded.updated_at`
  ).bind(ipHash, blocked ? "block" : "allow", now + CACHE_TTL_SECONDS, now).run();

  return blocked;
}
