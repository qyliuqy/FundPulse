import { error, fetchFundCatalog, handleOptions, json, withCors } from "../_shared.js";

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") return handleOptions();
  if (context.request.method !== "GET") return withCors(error("Method not allowed", 405));

  try {
    const { searchParams } = new URL(context.request.url);
    const keyword = (searchParams.get("keyword") || "").trim().toLowerCase();
    const allFunds = await fetchFundCatalog(context.env);
    const list = allFunds
      .filter((fund) => {
        if (!keyword) return true;
        return (
          fund.code.includes(keyword) ||
          fund.name.toLowerCase().includes(keyword) ||
          fund.shortName.toLowerCase().includes(keyword) ||
          fund.pinyin.toLowerCase().includes(keyword)
        );
      })
      .slice(0, 20);

    return withCors(json({ ok: true, list }));
  } catch (err) {
    return withCors(error(err instanceof Error ? err.message : "Search failed"));
  }
}
