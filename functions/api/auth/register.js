import {
  createSessionCookie,
  error,
  handleOptions,
  hashPassword,
  json,
  randomToken,
  readJson,
  sha256,
  withCors,
} from "../_shared.js";

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") return handleOptions();
  if (context.request.method !== "POST") return withCors(error("Method not allowed", 405));
  if (!context.env.DB) return withCors(error("D1 binding DB is missing", 500));

  const body = await readJson(context.request);
  const email = (body?.email || "").trim().toLowerCase();
  const password = body?.password || "";

  if (!email || !password || password.length < 6) {
    return withCors(error("Email and password(>=6) are required", 400));
  }

  const existing = await context.env.DB.prepare("SELECT id FROM users WHERE email = ?1 LIMIT 1").bind(email).first();
  if (existing) {
    return withCors(error("User already exists", 409));
  }

  const salt = randomToken();
  const passwordHash = await hashPassword(password, salt);
  const userId = await sha256(`${email}:${Date.now()}:${salt}`);
  const sessionToken = randomToken();

  await context.env.DB.batch([
    context.env.DB
      .prepare("INSERT INTO users (id, email, password_hash, password_salt, created_at) VALUES (?1, ?2, ?3, ?4, datetime('now'))")
      .bind(userId, email, passwordHash, salt),
    context.env.DB
      .prepare("INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?1, ?2, datetime('now', '+30 day'), datetime('now'))")
      .bind(sessionToken, userId),
  ]);

  const response = json({ ok: true, user: { id: userId, email } });
  response.headers.set("set-cookie", createSessionCookie(sessionToken));
  return withCors(response);
}
