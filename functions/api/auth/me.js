import { error, getCurrentUser, handleOptions, json, withCors } from "../_shared.js";

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") return handleOptions();
  if (context.request.method !== "GET") return withCors(error("Method not allowed", 405));
  if (!context.env.DB) return withCors(error("D1 binding DB is missing", 500));

  const user = await getCurrentUser(context.request, context.env);
  return withCors(json({ ok: true, user: user ? { id: user.id, email: user.email } : null }));
}
