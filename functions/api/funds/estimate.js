import { error, fetchFundEstimate, handleOptions, json, withCors } from "../_shared.js";

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") return handleOptions();
  if (context.request.method !== "GET") return withCors(error("Method not allowed", 405));

  try {
    const { searchParams } = new URL(context.request.url);
    const code = (searchParams.get("code") || "").trim();
    if (!code) return withCors(error("Missing code", 400));

    const data = await fetchFundEstimate(code, context.env);
    return withCors(json({ ok: true, data }));
  } catch (err) {
    return withCors(error(err instanceof Error ? err.message : "Estimate failed"));
  }
}
