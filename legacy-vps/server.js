const http = require('node:http');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs/promises');

const ROOT_DIR = __dirname;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT_DIR, 'data'));
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const KEYS_FILE = path.join(DATA_DIR, 'keys.txt');
const TOKENS_FILE = path.join(DATA_DIR, 'tokens.json');
const GET_USAGE_FILE = path.join(DATA_DIR, 'get_usage.json');
const DEBUG_LOG_FILE = path.join(DATA_DIR, 'debug.log');
const LOCK_DIR = path.join(DATA_DIR, 'keys.lock.d');
const IMAGE_DIR = path.join(DATA_DIR, 'images');
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_GETS_PER_IP = 5;

const DEFAULT_CONFIG = {
  adminPassword: 'admin123',
  adminLink: '#',
  groupLink: '#',
  shortenerApiUrl: 'https://vuotlink.net/api',
  shortenerApiKey: '',
  siteName: 'ACC SYSTEM',
  siteDescription: 'Lấy acc miễn phí ngay!',
  bioImageUrl: ''
};

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pathExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function ensureDataFiles() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(IMAGE_DIR, { recursive: true });

  if (!(await pathExists(CONFIG_FILE))) {
    await saveConfig(DEFAULT_CONFIG);
  }
  if (!(await pathExists(KEYS_FILE))) {
    await fs.writeFile(KEYS_FILE, '', 'utf8');
  }
  if (!(await pathExists(TOKENS_FILE))) {
    await fs.writeFile(TOKENS_FILE, '{}\n', 'utf8');
  }
  if (!(await pathExists(GET_USAGE_FILE))) {
    await fs.writeFile(GET_USAGE_FILE, '{}\n', 'utf8');
  }
  if (!(await pathExists(DEBUG_LOG_FILE))) {
    await fs.writeFile(DEBUG_LOG_FILE, '', 'utf8');
  }
}

async function readJsonFile(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

async function loadConfig() {
  const config = {
    ...DEFAULT_CONFIG,
    ...(await readJsonFile(CONFIG_FILE, {}))
  };

  if (config.siteName === 'KEY SYSTEM') config.siteName = 'ACC SYSTEM';
  if (config.siteDescription === 'Lấy key miễn phí ngay!') config.siteDescription = 'Lấy acc miễn phí ngay!';

  return config;
}

async function saveConfig(config) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(CONFIG_FILE, `${JSON.stringify(config, null, 4)}\n`, 'utf8');
}

async function loadKeys() {
  try {
    const raw = await fs.readFile(KEYS_FILE, 'utf8');
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function saveKeys(keys) {
  const cleanKeys = keys.map((key) => String(key).trim()).filter(Boolean);
  await fs.writeFile(KEYS_FILE, cleanKeys.length ? `${cleanKeys.join('\n')}\n` : '', 'utf8');
}

async function loadTokens() {
  return await readJsonFile(TOKENS_FILE, {});
}

async function saveTokens(tokens) {
  await fs.writeFile(TOKENS_FILE, `${JSON.stringify(tokens, null, 4)}\n`, 'utf8');
}

async function loadGetUsage() {
  return await readJsonFile(GET_USAGE_FILE, {});
}

async function saveGetUsage(usage) {
  await fs.writeFile(GET_USAGE_FILE, `${JSON.stringify(usage, null, 4)}\n`, 'utf8');
}

function uniqueValues(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

async function cleanExpiredTokens(tokens) {
  const now = nowSeconds();
  const valid = {};
  const expiredKeys = [];

  for (const [token, data] of Object.entries(tokens)) {
    if (Number(data.expires) > now) {
      valid[token] = data;
    } else if (data.key) {
      expiredKeys.push(data.key);
    }
  }

  if (expiredKeys.length) {
    const keys = await loadKeys();
    await saveKeys(uniqueValues([...keys, ...expiredKeys]));
  }

  return valid;
}

async function countPendingTokens() {
  const now = nowSeconds();
  const tokens = await loadTokens();
  return Object.values(tokens).filter((token) => Number(token.expires) > now).length;
}

function countActiveTokensForIp(tokens, ip, now) {
  return Object.values(tokens).filter((token) => (token.ip || '') === ip && Number(token.expires) > now).length;
}

function generateToken() {
  return crypto.randomBytes(16).toString('hex');
}

async function acquireDataLock() {
  const startedAt = Date.now();

  while (true) {
    try {
      await fs.mkdir(LOCK_DIR);
      return async () => {
        await fs.rm(LOCK_DIR, { recursive: true, force: true });
      };
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw error;
      }

      try {
        const stat = await fs.stat(LOCK_DIR);
        if (Date.now() - stat.mtimeMs > 15000) {
          await fs.rm(LOCK_DIR, { recursive: true, force: true });
          continue;
        }
      } catch {
        continue;
      }

      if (Date.now() - startedAt > 5000) {
        throw new Error('Lock timeout');
      }

      await sleep(50 + Math.floor(Math.random() * 80));
    }
  }
}

async function withDataLock(callback) {
  const release = await acquireDataLock();
  try {
    return await callback();
  } finally {
    await release();
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  return Object.fromEntries(
    header
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const separator = part.indexOf('=');
        if (separator === -1) return [part, ''];
        return [
          decodeURIComponent(part.slice(0, separator)),
          decodeURIComponent(part.slice(separator + 1))
        ];
      })
  );
}

function getSessionSecret(config) {
  return process.env.SESSION_SECRET || config.sessionSecret || config.adminPassword || 'getkey-session';
}

function signValue(value, secret) {
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

async function isAdmin(req) {
  const config = await loadConfig();
  const raw = parseCookies(req).gk_admin || '';
  const [value, signature] = raw.split('.');
  if (value !== 'admin' || !signature) return false;
  return safeEqual(signature, signValue(value, getSessionSecret(config)));
}

async function setAdminCookie(req, res) {
  const config = await loadConfig();
  const value = 'admin';
  const signedValue = `${value}.${signValue(value, getSessionSecret(config))}`;
  const secure = (req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https' || req.socket.encrypted;
  const flags = [
    `gk_admin=${encodeURIComponent(signedValue)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=604800'
  ];
  if (secure) flags.push('Secure');
  res.setHeader('Set-Cookie', flags.join('; '));
}

function clearAdminCookie(res) {
  res.setHeader('Set-Cookie', 'gk_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

async function readRawBody(req, maxBytes) {
  const chunks = [];
  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new Error('Request body too large');
    }
    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}

async function readJsonBody(req) {
  const raw = await readRawBody(req, MAX_JSON_BYTES);

  if (!raw.length) return {};

  try {
    const parsed = JSON.parse(raw.toString('utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function parseMultipartBody(buffer, boundary) {
  const boundaryBuffer = Buffer.from(`--${boundary}`);
  const parts = [];
  let offset = buffer.indexOf(boundaryBuffer);

  while (offset !== -1) {
    offset += boundaryBuffer.length;

    if (buffer.slice(offset, offset + 2).toString('latin1') === '--') break;
    if (buffer.slice(offset, offset + 2).toString('latin1') === '\r\n') offset += 2;
    else if (buffer[offset] === 10) offset += 1;

    const headerEnd = buffer.indexOf(Buffer.from('\r\n\r\n'), offset);
    if (headerEnd === -1) break;

    const headerText = buffer.slice(offset, headerEnd).toString('utf8');
    const contentStart = headerEnd + 4;
    const nextBoundary = buffer.indexOf(boundaryBuffer, contentStart);
    if (nextBoundary === -1) break;

    let contentEnd = nextBoundary;
    if (buffer[contentEnd - 2] === 13 && buffer[contentEnd - 1] === 10) {
      contentEnd -= 2;
    } else if (buffer[contentEnd - 1] === 10) {
      contentEnd -= 1;
    }

    const headers = {};
    for (const line of headerText.split(/\r?\n/)) {
      const separator = line.indexOf(':');
      if (separator === -1) continue;
      headers[line.slice(0, separator).trim().toLowerCase()] = line.slice(separator + 1).trim();
    }

    const disposition = headers['content-disposition'] || '';
    const name = (disposition.match(/(?:^|;\s*)name="([^"]*)"/) || [])[1] || '';
    const filename = (disposition.match(/(?:^|;\s*)filename="([^"]*)"/) || [])[1] || '';

    parts.push({
      name,
      filename,
      contentType: headers['content-type'] || '',
      data: buffer.slice(contentStart, contentEnd)
    });

    offset = nextBoundary;
  }

  return parts;
}

async function readMultipartBody(req) {
  const contentType = req.headers['content-type'] || '';
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/);
  const boundary = boundaryMatch && (boundaryMatch[1] || boundaryMatch[2]);

  if (!boundary) {
    throw new Error('Missing upload boundary');
  }

  return parseMultipartBody(await readRawBody(req, MAX_IMAGE_BYTES + 1024 * 128), boundary);
}

function detectImageExtension(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return '.png';
  }

  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }

  const header = buffer.subarray(0, 6).toString('latin1');
  if (header === 'GIF87a' || header === 'GIF89a') {
    return '.gif';
  }

  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WEBP') {
    return '.webp';
  }

  return '';
}

function getImageContentType(filePath) {
  switch (path.extname(filePath).toLowerCase()) {
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.gif':
      return 'image/gif';
    case '.webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
}

async function sendImageFile(res, filePath) {
  try {
    const image = await fs.readFile(filePath);
    res.writeHead(200, {
      'Content-Type': getImageContentType(filePath),
      'Cache-Control': 'public, max-age=604800, immutable'
    });
    res.end(image);
  } catch {
    sendText(res, 'Not found', 404);
  }
}

function sendJson(res, payload, statusCode = 200) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

function sendText(res, text, statusCode = 200) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(text);
}

async function sendHtmlFile(res, filePath) {
  try {
    const html = await fs.readFile(filePath, 'utf8');
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache'
    });
    res.end(html);
  } catch {
    sendText(res, 'Not found', 404);
  }
}

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

function getClientIp(req) {
  const forwardedFor = req.headers['x-forwarded-for'];
  const realIp = req.headers['x-real-ip'];
  const raw = Array.isArray(forwardedFor)
    ? forwardedFor[0]
    : forwardedFor || realIp || req.socket.remoteAddress || 'unknown';

  return String(raw).split(',')[0].trim().replace(/^::ffff:/, '') || 'unknown';
}

async function buildPublicKeyUrl(req, token) {
  const config = await loadConfig();
  const configuredBaseUrl = process.env.BASE_URL || config.baseUrl;

  if (configuredBaseUrl) {
    return `${configuredBaseUrl.replace(/\/+$/, '')}/k/${token}`;
  }

  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  const protocol = (req.headers['x-forwarded-proto'] || '').split(',')[0] || (req.socket.encrypted ? 'https' : 'http');
  return `${protocol}://${host}/k/${token}`;
}

function buildShortenerUrl(apiUrl, apiKey, destUrl, format) {
  try {
    const url = new URL(apiUrl);
    url.searchParams.set('api', apiKey);
    url.searchParams.set('url', destUrl);
    if (format) url.searchParams.set('format', format);
    return url.toString();
  } catch {
    return null;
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

async function appendDebugLog(text) {
  await fs.appendFile(DEBUG_LOG_FILE, text, 'utf8');
}

async function shortenUrl(destUrl) {
  if (process.env.DISABLE_SHORTENER === '1') return null;

  const config = await loadConfig();
  const apiUrl = process.env.SHORTENER_API_URL || config.shortenerApiUrl;
  const apiKey = process.env.SHORTENER_API_KEY || config.shortenerApiKey;

  if (!apiUrl || !apiKey) return null;

  const textRequest = buildShortenerUrl(apiUrl, apiKey, destUrl, 'text');
  if (!textRequest) return null;

  const raw = await fetchText(textRequest);
  await appendDebugLog(
    `${new Date().toISOString()}\nREQUEST: ${textRequest}\nRESPONSE: ${raw}\n\n`
  );

  const text = String(raw || '').trim();
  if (text.startsWith('http')) return text;

  const jsonRequest = buildShortenerUrl(apiUrl, apiKey, destUrl);
  if (!jsonRequest) return null;

  const rawJson = await fetchText(jsonRequest);
  await appendDebugLog(`JSON REQUEST: ${jsonRequest}\nJSON RESPONSE: ${rawJson}\n\n`);

  try {
    const data = JSON.parse(rawJson);
    const candidate = data.shortenedUrl || data.short_url || data.shorturl || data.url;
    if (typeof candidate === 'string' && candidate.startsWith('http')) {
      return candidate;
    }
  } catch {
    return null;
  }

  return null;
}

async function requireAdmin(req, res) {
  if (await isAdmin(req)) return true;
  sendJson(res, { success: false, message: 'Unauthorized' });
  return false;
}

async function handleSiteInfo(res) {
  const config = await loadConfig();
  sendJson(res, {
    siteName: config.siteName,
    siteDescription: config.siteDescription,
    bioImageUrl: config.bioImageUrl,
    adminLink: config.adminLink,
    groupLink: config.groupLink,
    keysRemaining: (await loadKeys()).length + (await countPendingTokens())
  });
}

async function handleCreateLink(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, { success: false, message: 'Method not allowed' });
    return;
  }

  try {
    const reservation = await withDataLock(async () => {
      const cleanedTokens = await cleanExpiredTokens(await loadTokens());
      await saveTokens(cleanedTokens);

      const userIp = getClientIp(req);
      const now = nowSeconds();
      const usage = await loadGetUsage();
      const usedCount = Number(usage[userIp] || 0);

      for (const [token, data] of Object.entries(cleanedTokens)) {
        if ((data.ip || '') === userIp && Number(data.expires) > now) {
          return { token };
        }
      }

      if (usedCount + countActiveTokensForIp(cleanedTokens, userIp, now) >= MAX_GETS_PER_IP) {
        return { error: `IP này đã hết ${MAX_GETS_PER_IP} lượt get acc.` };
      }

      const keys = await loadKeys();
      if (!keys.length) {
        return { error: 'Hết key! Vui lòng liên hệ admin.' };
      }

      const token = generateToken();
      const reservedKey = keys.shift();
      await saveKeys(keys);

      cleanedTokens[token] = {
        key: reservedKey,
        expires: nowSeconds() + 1800,
        ip: userIp
      };
      await saveTokens(cleanedTokens);

      return { token };
    });

    if (reservation.error) {
      sendJson(res, { success: false, message: reservation.error });
      return;
    }

    const destUrl = await buildPublicKeyUrl(req, reservation.token);
    const shortUrl = (await shortenUrl(destUrl)) || destUrl;
    sendJson(res, { success: true, url: shortUrl });
  } catch (error) {
    sendJson(res, { success: false, message: 'Hệ thống bận, thử lại.' });
  }
}

async function handleRevealKey(req, res, url) {
  const token = url.searchParams.get('token') || '';
  if (!token) {
    sendJson(res, { success: false, message: 'Token không hợp lệ.' });
    return;
  }

  try {
    const result = await withDataLock(async () => {
      const tokens = await loadTokens();
      const data = tokens[token];

      if (!data) {
        return { success: false, message: 'Token không hợp lệ hoặc đã hết hạn.' };
      }

      if (Number(data.expires) <= nowSeconds()) {
        delete tokens[token];
        await saveTokens(tokens);

        const keys = await loadKeys();
        await saveKeys(uniqueValues([...keys, data.key]));

        return { success: false, message: 'Token đã hết hạn. Vui lòng lấy link mới.' };
      }

      const key = data.key;
      const usage = await loadGetUsage();
      const ip = data.ip || getClientIp(req);

      if (Number(usage[ip] || 0) >= MAX_GETS_PER_IP) {
        delete tokens[token];
        await saveTokens(tokens);

        const keys = await loadKeys();
        await saveKeys(uniqueValues([...keys, data.key]));

        return { success: false, message: `IP này đã hết ${MAX_GETS_PER_IP} lượt get acc.` };
      }

      usage[ip] = Number(usage[ip] || 0) + 1;
      delete tokens[token];
      await saveTokens(tokens);
      await saveGetUsage(usage);

      return { success: true, key };
    });

    sendJson(res, result);
  } catch {
    sendJson(res, { success: false, message: 'Hệ thống bận, thử lại.' });
  }
}

async function handleAdminLogin(req, res) {
  const body = await readJsonBody(req);
  const config = await loadConfig();

  if ((body.password || '') === config.adminPassword) {
    await setAdminCookie(req, res);
    sendJson(res, { success: true });
  } else {
    sendJson(res, { success: false, message: 'Sai mật khẩu!' });
  }
}

async function handleAdminKeysAdd(req, res) {
  const body = await readJsonBody(req);
  const rawKeys = Array.isArray(body.keys) ? body.keys : String(body.keys || '').split('\n');
  const newKeys = rawKeys.map((key) => String(key).trim()).filter(Boolean);
  const merged = uniqueValues([...(await loadKeys()), ...newKeys]);
  await saveKeys(merged);
  sendJson(res, { success: true, total: merged.length });
}

async function handleAdminConfigSave(req, res) {
  const body = await readJsonBody(req);
  const config = await loadConfig();
  const allowed = [
    'adminPassword',
    'adminLink',
    'groupLink',
    'shortenerApiUrl',
    'shortenerApiKey',
    'siteName',
    'siteDescription',
    'bioImageUrl',
    'baseUrl',
    'sessionSecret'
  ];

  for (const key of allowed) {
    if (!Object.prototype.hasOwnProperty.call(body, key)) {
      continue;
    }

    const value = String(body[key] ?? '').trim();
    if ((key === 'adminPassword' || key === 'sessionSecret') && !value) {
      continue;
    }

    config[key] = value;
  }

  await saveConfig(config);
  sendJson(res, { success: true });
}

async function handleAdminImageUpload(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, { success: false, message: 'Method not allowed' });
    return;
  }

  try {
    const parts = await readMultipartBody(req);
    const image = parts.find((part) => part.name === 'image' && part.filename);

    if (!image || !image.data.length) {
      sendJson(res, { success: false, message: 'Chưa chọn ảnh upload.' });
      return;
    }

    if (image.data.length > MAX_IMAGE_BYTES) {
      sendJson(res, { success: false, message: 'Ảnh tối đa 5MB.' });
      return;
    }

    const extension = detectImageExtension(image.data);
    if (!extension) {
      sendJson(res, { success: false, message: 'Chỉ hỗ trợ PNG, JPG, GIF hoặc WebP.' });
      return;
    }

    await fs.mkdir(IMAGE_DIR, { recursive: true });

    const filename = `bio-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extension}`;
    await fs.writeFile(path.join(IMAGE_DIR, filename), image.data);

    const imageUrl = `/images/${filename}`;
    const config = await loadConfig();
    config.bioImageUrl = imageUrl;
    await saveConfig(config);

    sendJson(res, { success: true, url: imageUrl });
  } catch (error) {
    const tooLarge = error.message === 'Request body too large';
    sendJson(res, {
      success: false,
      message: tooLarge ? 'Ảnh tối đa 5MB.' : 'Không upload được ảnh.'
    });
  }
}

async function handleTestShortener(req, res) {
  const testUrl = await buildPublicKeyUrl(req, 'test123abc456def789');
  const shortUrl = await shortenUrl(testUrl);
  let log = '';

  try {
    log = await fs.readFile(DEBUG_LOG_FILE, 'utf8');
  } catch {
    log = '';
  }

  sendJson(res, { shortUrl, log });
}

async function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') {
    sendJson(res, {}, 200);
    return;
  }

  const action = url.searchParams.get('action') || '';

  switch (action) {
    case 'site-info':
      await handleSiteInfo(res);
      break;

    case 'create-link':
      await handleCreateLink(req, res);
      break;

    case 'reveal-key':
      await handleRevealKey(req, res, url);
      break;

    case 'admin-login':
      await handleAdminLogin(req, res);
      break;

    case 'admin-logout':
      clearAdminCookie(res);
      sendJson(res, { success: true });
      break;

    case 'admin-check':
      sendJson(res, { admin: await isAdmin(req) });
      break;

    case 'admin-keys-list':
      if (!(await requireAdmin(req, res))) break;
      sendJson(res, { keys: await loadKeys() });
      break;

    case 'admin-keys-add':
      if (!(await requireAdmin(req, res))) break;
      await handleAdminKeysAdd(req, res);
      break;

    case 'admin-keys-delete':
      if (!(await requireAdmin(req, res))) break;
      {
        const body = await readJsonBody(req);
        const target = body.key || '';
        await saveKeys((await loadKeys()).filter((key) => key !== target));
        sendJson(res, { success: true });
      }
      break;

    case 'admin-keys-clear':
      if (!(await requireAdmin(req, res))) break;
      await saveKeys([]);
      sendJson(res, { success: true });
      break;

    case 'admin-config-get':
      if (!(await requireAdmin(req, res))) break;
      sendJson(res, await loadConfig());
      break;

    case 'admin-config-save':
      if (!(await requireAdmin(req, res))) break;
      await handleAdminConfigSave(req, res);
      break;

    case 'admin-image-upload':
      if (!(await requireAdmin(req, res))) break;
      await handleAdminImageUpload(req, res);
      break;

    case 'test-shortener':
      if (!(await requireAdmin(req, res))) break;
      await handleTestShortener(req, res);
      break;

    default:
      sendJson(res, { success: false, message: 'Unknown action' }, 404);
  }
}

async function handleStatic(req, res, url) {
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === '/') {
    await sendHtmlFile(res, path.join(ROOT_DIR, 'index.html'));
    return;
  }

  if (pathname === '/index.html') {
    await sendHtmlFile(res, path.join(ROOT_DIR, 'index.html'));
    return;
  }

  if (/^\/images\/[A-Za-z0-9._-]+$/.test(pathname)) {
    await sendImageFile(res, path.join(IMAGE_DIR, path.basename(pathname)));
    return;
  }

  if (pathname === '/getkey.html' || pathname === '/getkey.php') {
    await sendHtmlFile(res, path.join(ROOT_DIR, 'getkey.html'));
    return;
  }

  if (/^\/k\/[^/]+$/.test(pathname)) {
    await sendHtmlFile(res, path.join(ROOT_DIR, 'getkey.html'));
    return;
  }

  if (pathname === '/admin') {
    redirect(res, '/admin/');
    return;
  }

  if (pathname === '/admin/') {
    await sendHtmlFile(res, path.join(ROOT_DIR, 'admin', 'index.html'));
    return;
  }

  if (pathname === '/admin/index.html') {
    await sendHtmlFile(res, path.join(ROOT_DIR, 'admin', 'index.html'));
    return;
  }

  if (pathname === '/admin/dashboard.html') {
    await sendHtmlFile(res, path.join(ROOT_DIR, 'admin', 'dashboard.html'));
    return;
  }

  sendText(res, 'Not found', 404);
}

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (url.pathname === '/api.php' || url.pathname === '/api') {
      await handleApi(req, res, url);
      return;
    }

    if (url.pathname.startsWith('/data/')) {
      sendText(res, 'Not found', 404);
      return;
    }

    await handleStatic(req, res, url);
  } catch (error) {
    sendJson(res, { success: false, message: 'Internal server error' }, 500);
  }
});

ensureDataFiles()
  .then(() => {
    server.listen(PORT, HOST, () => {
      console.log(`GetKey server listening on http://${HOST}:${PORT}`);
    });
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
