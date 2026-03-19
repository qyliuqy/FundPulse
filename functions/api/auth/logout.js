import { clearSessionCookie, error, handleOptions, json, withCors } from "../_shared.js";

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") return handleOptions();
  if (context.request.method !== "POST") return withCors(error("Method not allowed", 405));

  const response = json({ ok: true });
  response.headers.set("set-cookie", clearSessionCookie());
  return withCors(response);
}
