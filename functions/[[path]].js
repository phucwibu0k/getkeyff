import { handleApi, handleImage } from "../src/api/actions.js";

async function serveGetKeyPage(context) {
  const assetUrl = new URL(context.request.url);
  assetUrl.pathname = "/getkey";
  assetUrl.search = "";

  const response = await context.env.ASSETS.fetch(new Request(assetUrl, context.request));
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);

  if (url.pathname === "/api.php" || url.pathname === "/api") {
    return await handleApi(context);
  }

  if (url.pathname.startsWith("/images/")) {
    return await handleImage(context.request, context.env, url);
  }

  if (url.pathname.startsWith("/k/") || url.pathname === "/getkey.php") {
    return await serveGetKeyPage(context);
  }

  return new Response("Not found", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
