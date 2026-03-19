import { error, fetchGoldMarket, handleOptions, json, withCors } from "../_shared.js";

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") return handleOptions();
  if (context.request.method !== "GET") return withCors(error("Method not allowed", 405));

  try {
    const data = await fetchGoldMarket(context.env);
    return withCors(
      json({ ok: true, data }, { headers: { "cache-control": "public, max-age=5" } })
    );
  } catch (err) {
    return withCors(error(err instanceof Error ? err.message : "Gold quote failed"));
  }
}
