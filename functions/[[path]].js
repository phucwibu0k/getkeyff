import { handleApi, handleImage } from "../src/api/actions.js";

export async function onRequest(context) {
  const url = new URL(context.request.url);

  if (url.pathname === "/api.php" || url.pathname === "/api") {
    return await handleApi(context);
  }

  if (url.pathname.startsWith("/images/")) {
    return await handleImage(context.request, context.env, url);
  }

  return new Response("Not found", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
