import { MAX_IMAGE_BYTES } from "./constants.js";
import { saveConfigValues } from "./db.js";
import { nowSeconds, randomHex, text } from "./http.js";

function isJpeg(bytes) {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function blobToBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (Array.isArray(value)) return new Uint8Array(value);
  if (value?.buffer instanceof ArrayBuffer) {
    return new Uint8Array(value.buffer, value.byteOffset || 0, value.byteLength);
  }
  return new Uint8Array();
}

export async function uploadBioImage(request, env) {
  const form = await request.formData();
  const image = form.get("image");

  if (!(image instanceof File) || !image.size) {
    return { success: false, message: "Chưa chọn ảnh upload." };
  }

  if (image.size >= MAX_IMAGE_BYTES) {
    return { success: false, message: "Ảnh JPEG sau nén phải nhỏ hơn 2MB." };
  }

  const buffer = await image.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (!isJpeg(bytes)) {
    return { success: false, message: "Backend chỉ nhận JPEG đã nén." };
  }

  const filename = `bio-${Date.now()}-${randomHex(6)}.jpg`;
  const now = nowSeconds();

  await env.DB.prepare(
    `INSERT INTO assets(kind, filename, content_type, size, data, created_at)
     VALUES ('bio', ?1, 'image/jpeg', ?2, ?3, ?4)`
  ).bind(filename, bytes.byteLength, buffer, now).run();

  const imageUrl = `/images/${filename}`;
  await saveConfigValues(env, { bioImageUrl: imageUrl });

  return { success: true, url: imageUrl };
}

export async function handleImage(request, env, url) {
  const filename = decodeURIComponent(url.pathname.split("/").pop() || "");
  if (!/^[A-Za-z0-9._-]+\.jpg$/.test(filename)) {
    return text("Not found", 404);
  }

  const row = await env.DB.prepare(
    "SELECT content_type, data FROM assets WHERE filename = ?1 LIMIT 1"
  ).bind(filename).first();

  if (!row) return text("Not found", 404);
  const bytes = blobToBytes(row.data);
  if (!bytes.byteLength) return text("Not found", 404);

  return new Response(bytes, {
    headers: {
      "Content-Type": row.content_type || "image/jpeg",
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "no-store"
    }
  });
}
