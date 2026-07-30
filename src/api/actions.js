import { MAX_ACTIVE_TOKENS_PER_IP, MAX_KEYS_PER_IP, TOKEN_TTL_SECONDS } from "./constants.js";
import { clearAdminSession, createAdminSession, getAdminSession, requireAdmin } from "./auth.js";
import { countAvailableKeys, getConfig, saveConfigValues } from "./db.js";
import { json, getClientIp, getDeviceHash, getOrCreateDevice, nowSeconds, randomHex, readJsonBody } from "./http.js";
import { handleImage, uploadBioImage } from "./images.js";
import { isBlockedIp } from "./ip-reputation.js";
import { readDebugLog, shortenUrl } from "./shortener.js";

function publicConfig(config, keysRemaining) {
  return {
    siteName: config.siteName,
    siteDescription: config.siteDescription,
    bioImageUrl: config.bioImageUrl,
    adminLink: config.adminLink,
    groupLink: config.groupLink,
    keysRemaining
  };
}

function adminConfig(config) {
  const { adminPassword, sessionSecret, shortenerApiKey, ...safeConfig } = config;
  return {
    ...safeConfig,
    hasShortenerApiKey: Boolean(shortenerApiKey)
  };
}

function buildPublicKeyUrl(request, env, config, token) {
  const baseUrl = env.BASE_URL || config.baseUrl;
  if (baseUrl) {
    return `${baseUrl.replace(/\/+$/, "")}/k/${token}`;
  }
  const url = new URL(request.url);
  return `${url.origin}/k/${token}`;
}

async function countIpActiveTokens(env, ip, now) {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS count
     FROM tokens
     WHERE ip = ?1
       AND status = 'pending'
       AND expires_at > ?2`
  ).bind(ip, now).first();
  return Number(row?.count || 0);
}

async function countIpClaimedKeys(env, ip) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM tokens WHERE ip = ?1 AND status = 'claimed'"
  ).bind(ip).first();
  return Number(row?.count || 0);
}

async function countDeviceClaimedKeys(env, deviceHash) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM tokens WHERE device_hash = ?1 AND status = 'claimed'"
  ).bind(deviceHash).first();
  return Number(row?.count || 0);
}

async function handleSiteInfo(env) {
  const config = await getConfig(env);
  const keysRemaining = await countAvailableKeys(env);
  return json(publicConfig(config, keysRemaining));
}

async function handleCreateLink(request, env) {
  if (request.method !== "POST") {
    return json({ success: false, message: "Method not allowed" }, 405);
  }

  const keysRemaining = await countAvailableKeys(env);
  if (keysRemaining <= 0) {
    return json({ success: false, message: "Hết key! Vui lòng liên hệ admin." }, 409);
  }

  const config = await getConfig(env);
  const token = randomHex(16);
  const now = nowSeconds();
  const expiresAt = now + TOKEN_TTL_SECONDS;
  const ip = getClientIp(request);

  if (!ip) {
    return json({ success: false, message: "Không xác minh được IP." }, 403);
  }

  if (await isBlockedIp(env, ip, now)) {
    return json({ success: false, message: "Không hỗ trợ VPN hoặc Proxy. Vui lòng tắt VPN và thử lại." }, 403);
  }

  if ((await countIpActiveTokens(env, ip, now)) >= MAX_ACTIVE_TOKENS_PER_IP) {
    return json({ success: false, message: "Hết lượt tạo link." }, 429);
  }

  const device = await getOrCreateDevice(request);

  await env.DB.prepare(
    `INSERT INTO tokens(token, key_id, key_value, ip, device_hash, expires_at, claimed_at, status, created_at, updated_at)
     VALUES (?1, NULL, NULL, ?2, ?3, ?4, NULL, 'pending', ?5, ?5)`
  ).bind(token, ip, device.hash, expiresAt, now).run();

  const destUrl = buildPublicKeyUrl(request, env, config, token);
  const shortUrl = (await shortenUrl(env, destUrl)) || destUrl;
  return json({ success: true, url: shortUrl }, 200, device.cookie ? { "Set-Cookie": device.cookie } : {});
}

async function markExpiredToken(env, token, now) {
  await env.DB.prepare(
    "UPDATE tokens SET status = 'expired', updated_at = ?2 WHERE token = ?1 AND expires_at <= ?2"
  ).bind(token, now).run();
}

async function claimKey(env, token, now) {
  const row = await env.DB.prepare(
    `UPDATE tokens
     SET
       key_id = (
         SELECT id FROM keys WHERE status = 'available' ORDER BY id LIMIT 1
       ),
       key_value = (
         SELECT value FROM keys WHERE status = 'available' ORDER BY id LIMIT 1
       ),
       claimed_at = ?2,
       status = 'claimed',
       updated_at = ?2
     WHERE token = ?1
       AND status = 'pending'
       AND expires_at > ?2
       AND key_id IS NULL
       AND EXISTS (SELECT 1 FROM keys WHERE status = 'available')
       AND (
         SELECT COUNT(*)
         FROM tokens used
         WHERE used.ip = tokens.ip
           AND used.status = 'claimed'
       ) < ?3
       AND (
         SELECT COUNT(*)
         FROM tokens used
         WHERE used.device_hash = tokens.device_hash
           AND used.status = 'claimed'
       ) < ?3
     RETURNING key_id, key_value`
  ).bind(token, now, MAX_KEYS_PER_IP).first();

  return row || null;
}

async function handleRevealKey(request, env, url) {
  const token = url.searchParams.get("token") || "";
  const ip = getClientIp(request);
  const deviceHash = await getDeviceHash(request);
  if (!token) {
    return json({ success: false, message: "Token không hợp lệ." });
  }

  const now = nowSeconds();
  let record = await env.DB.prepare(
    "SELECT token, key_id, key_value, ip, device_hash, expires_at, status FROM tokens WHERE token = ?1 LIMIT 1"
  ).bind(token).first();

  if (!record) {
    return json({ success: false, message: "Token không hợp lệ hoặc đã hết hạn." });
  }

  if (!ip || ip !== record.ip) {
    return json({ success: false, message: "Token không thuộc IP hiện tại." }, 403);
  }

  if (!deviceHash || deviceHash !== record.device_hash) {
    return json({ success: false, message: "Token không thuộc thiết bị hiện tại." }, 403);
  }

  if (Number(record.expires_at) <= now) {
    await markExpiredToken(env, token, now);
    return json({ success: false, message: "Token đã hết hạn. Vui lòng lấy link mới." });
  }

  if (record.key_value) {
    return json({ success: true, key: record.key_value });
  }

  if ((await countIpClaimedKeys(env, record.ip)) >= MAX_KEYS_PER_IP) {
    return json({ success: false, message: "Hết lượt lấy key." }, 429);
  }

  if ((await countDeviceClaimedKeys(env, deviceHash)) >= MAX_KEYS_PER_IP) {
    return json({ success: false, message: "Hết lượt lấy key." }, 429);
  }

  try {
    const claimed = await claimKey(env, token, now);
    if (claimed?.key_value) {
      return json({ success: true, key: claimed.key_value });
    }
  } catch {
    const retry = await claimKey(env, token, now);
    if (retry?.key_value) {
      return json({ success: true, key: retry.key_value });
    }
  }

  record = await env.DB.prepare(
    "SELECT token, key_value, ip, device_hash, expires_at, status FROM tokens WHERE token = ?1 LIMIT 1"
  ).bind(token).first();

  if (!record) return json({ success: false, message: "Token không hợp lệ hoặc đã hết hạn." });
  if (Number(record.expires_at) <= now) return json({ success: false, message: "Token đã hết hạn. Vui lòng lấy link mới." });
  if (record.key_value) return json({ success: true, key: record.key_value });
  if ((await countIpClaimedKeys(env, record.ip)) >= MAX_KEYS_PER_IP || (await countDeviceClaimedKeys(env, record.device_hash)) >= MAX_KEYS_PER_IP) {
    return json({ success: false, message: "Hết lượt lấy key." }, 429);
  }

  return json({ success: false, message: "Hết key! Vui lòng liên hệ admin." });
}

async function handleAdminLogin(request, env) {
  if (request.method !== "POST") {
    return json({ success: false, message: "Method not allowed" }, 405);
  }

  const body = await readJsonBody(request);
  const config = await getConfig(env);
  if ((body.password || "") !== config.adminPassword) {
    return json({ success: false, message: "Sai mật khẩu!" });
  }

  const session = await createAdminSession(request, env);
  return json({ success: true, csrfToken: session.csrfToken }, 200, { "Set-Cookie": session.cookie });
}

async function handleAdminCheck(request, env) {
  const session = await getAdminSession(request, env);
  return json({ admin: Boolean(session), csrfToken: session?.csrf_token || "" });
}

async function handleAdminLogout(request, env) {
  const cookie = await clearAdminSession(request, env);
  return json({ success: true }, 200, { "Set-Cookie": cookie });
}

async function handleAdminKeysList(env) {
  const rows = await env.DB.prepare("SELECT id, value FROM keys WHERE status = 'available' ORDER BY id").all();
  return json({ keys: rows.results || [] });
}

async function handleAdminKeysAdd(request, env) {
  const body = await readJsonBody(request);
  const rawKeys = Array.isArray(body.keys) ? body.keys : String(body.keys || "").split("\n");
  const keys = Array.from(new Set(rawKeys.map((key) => String(key).trim()).filter(Boolean)));
  const now = nowSeconds();

  if (keys.length) {
    await env.DB.batch(keys.map((key) =>
      env.DB.prepare(
        "INSERT OR IGNORE INTO keys(value, status, created_at, updated_at) VALUES (?1, 'available', ?2, ?2)"
      ).bind(key, now)
    ));
  }

  const total = await countAvailableKeys(env);
  return json({ success: true, total });
}

async function handleAdminKeysDelete(request, env) {
  const body = await readJsonBody(request);
  const id = Number(body.id || 0);
  let result;

  if (id > 0) {
    result = await env.DB.prepare("DELETE FROM keys WHERE id = ?1 AND status = 'available'").bind(id).run();
  } else {
    result = await env.DB.prepare("DELETE FROM keys WHERE value = ?1 AND status = 'available'").bind(String(body.key || "")).run();
  }

  const deleted = Number(result.meta?.changes || 0);
  return json({
    success: deleted > 0,
    deleted,
    message: deleted > 0 ? "Đã xóa key." : "Không tìm thấy key available để xóa."
  }, deleted > 0 ? 200 : 404);
}

async function handleAdminKeysClear(env) {
  await env.DB.prepare("DELETE FROM keys WHERE status = 'available'").run();
  return json({ success: true });
}

async function handleAdminConfigGet(env) {
  return json(adminConfig(await getConfig(env)));
}

async function handleAdminConfigSave(request, env) {
  const body = await readJsonBody(request);
  const allowed = [
    "adminPassword",
    "adminLink",
    "groupLink",
    "shortenerApiUrl",
    "siteName",
    "siteDescription",
    "bioImageUrl",
    "baseUrl",
    "sessionSecret"
  ];
  const values = {};

  for (const key of allowed) {
    if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
    const value = String(body[key] ?? "").trim();
    if ((key === "adminPassword" || key === "sessionSecret") && !value) continue;
    values[key] = value;
  }

  await saveConfigValues(env, values);
  return json({ success: true });
}

async function handleTestShortener(request, env) {
  const config = await getConfig(env);
  const testUrl = buildPublicKeyUrl(request, env, config, "test123abc456def789");
  const shortUrl = await shortenUrl(env, testUrl);
  const log = await readDebugLog(env);
  return json({ shortUrl, log });
}

async function adminOnly(request, env, handler) {
  if (!(await requireAdmin(request, env))) {
    return json({ success: false, message: "Unauthorized" }, 401);
  }
  return await handler();
}

export async function handleApi(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    return json({});
  }

  const action = url.searchParams.get("action") || "";

  try {
    switch (action) {
      case "site-info":
        return await handleSiteInfo(env);
      case "create-link":
        return await handleCreateLink(request, env);
      case "reveal-key":
        return await handleRevealKey(request, env, url);
      case "admin-login":
        return await handleAdminLogin(request, env);
      case "admin-logout":
        return await handleAdminLogout(request, env);
      case "admin-check":
        return await handleAdminCheck(request, env);
      case "admin-keys-list":
        return await adminOnly(request, env, () => handleAdminKeysList(env));
      case "admin-keys-add":
        return await adminOnly(request, env, () => handleAdminKeysAdd(request, env));
      case "admin-keys-delete":
        return await adminOnly(request, env, () => handleAdminKeysDelete(request, env));
      case "admin-keys-clear":
        return await adminOnly(request, env, () => handleAdminKeysClear(env));
      case "admin-config-get":
        return await adminOnly(request, env, () => handleAdminConfigGet(env));
      case "admin-config-save":
        return await adminOnly(request, env, () => handleAdminConfigSave(request, env));
      case "admin-image-upload":
        return await adminOnly(request, env, () => uploadBioImage(request, env).then((payload) => json(payload)));
      case "test-shortener":
        return await adminOnly(request, env, () => handleTestShortener(request, env));
      default:
        return json({ success: false, message: "Unknown action" }, 404);
    }
  } catch (error) {
    return json({ success: false, message: "Internal server error" }, 500);
  }
}

export { handleImage };
