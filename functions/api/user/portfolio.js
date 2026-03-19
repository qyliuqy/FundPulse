import { error, getCurrentUser, handleOptions, json, readJson, withCors } from "../_shared.js";

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") return handleOptions();
  if (!context.env.DB) return withCors(error("D1 binding DB is missing", 500));

  const user = await getCurrentUser(context.request, context.env);
  if (!user) return withCors(error("Unauthorized", 401));

  if (context.request.method === "GET") {
    const row = await context.env.DB
      .prepare("SELECT watchlist_codes, positions_json FROM portfolios WHERE user_id = ?1 LIMIT 1")
      .bind(user.id)
      .first();

    return withCors(
      json({
        ok: true,
        portfolio: row
          ? {
              watchlistCodes: JSON.parse(row.watchlist_codes || "[]"),
              positions: JSON.parse(row.positions_json || "{}"),
            }
          : {
              watchlistCodes: [],
              positions: {},
            },
      })
    );
  }

  if (context.request.method === "PUT") {
    const body = await readJson(context.request);
    const watchlistCodes = Array.isArray(body?.watchlistCodes) ? body.watchlistCodes : [];
    const positions = body?.positions && typeof body.positions === "object" ? body.positions : {};

    await context.env.DB
      .prepare(
        `
          INSERT INTO portfolios (user_id, watchlist_codes, positions_json, updated_at)
          VALUES (?1, ?2, ?3, datetime('now'))
          ON CONFLICT(user_id) DO UPDATE SET
            watchlist_codes = excluded.watchlist_codes,
            positions_json = excluded.positions_json,
            updated_at = datetime('now')
        `
      )
      .bind(user.id, JSON.stringify(watchlistCodes), JSON.stringify(positions))
      .run();

    return withCors(json({ ok: true }));
  }

  return withCors(error("Method not allowed", 405));
}
