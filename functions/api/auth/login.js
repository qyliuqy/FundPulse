import {
  createSessionCookie,
  error,
  handleOptions,
  hashPassword,
  json,
  randomToken,
  readJson,
  withCors,
} from "../_shared.js";

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") return handleOptions();
  if (context.request.method !== "POST") return withCors(error("Method not allowed", 405));
  if (!context.env.DB) return withCors(error("D1 binding DB is missing", 500));

  const body = await readJson(context.request);
  const email = (body?.email || "").trim().toLowerCase();
  const password = body?.password || "";

  if (!email || !password) {
    return withCors(error("Email and password are required", 400));
  }

  const user = await context.env.DB
    .prepare("SELECT id, email, password_hash, password_salt FROM users WHERE email = ?1 LIMIT 1")
    .bind(email)
    .first();

  if (!user) {
    return withCors(error("Invalid credentials", 401));
  }

  const passwordHash = await hashPassword(password, user.password_salt);
  if (passwordHash !== user.password_hash) {
    return withCors(error("Invalid credentials", 401));
  }

  const sessionToken = randomToken();
  await context.env.DB
    .prepare("INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?1, ?2, datetime('now', '+30 day'), datetime('now'))")
    .bind(sessionToken, user.id)
    .run();

  const response = json({ ok: true, user: { id: user.id, email: user.email } });
  response.headers.set("set-cookie", createSessionCookie(sessionToken));
  return withCors(response);
}
