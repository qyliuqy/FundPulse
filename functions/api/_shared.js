const FUND_LIST_URL = "https://fund.eastmoney.com/js/fundcode_search.js";
const FUND_ESTIMATE_URL = "https://fund.eastmoney.com/data/funddataforgznew.aspx";
const FUND_HISTORY_URL = "https://fund.eastmoney.com/pingzhongdata";
const EASTMONEY_SEARCH_URL = "https://search-api-web.eastmoney.com/search/jsonp";
const TENCENT_QUOTE_URL = "https://qt.gtimg.cn/q=";
const SGE_DELAYED_URL = "https://sge.com.cn/h5_sjzx/yshq";
const SESSION_COOKIE = "fund_session";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "public, max-age=60",
};

function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      ...JSON_HEADERS,
      ...(init.headers || {}),
    },
  });
}

function error(message, status = 500) {
  return json({ ok: false, error: message }, { status });
}

function withCors(response) {
  response.headers.set("access-control-allow-origin", "*");
  response.headers.set("access-control-allow-methods", "GET, POST, PUT, OPTIONS");
  response.headers.set("access-control-allow-headers", "content-type");
  return response;
}

function handleOptions() {
  return withCors(new Response(null, { status: 204 }));
}

async function fetchText(url, env, maxAge = 60) {
  const cache = caches.default;
  const cacheKey = new Request(url, { method: "GET" });
  const cached = await cache.match(cacheKey);
  if (cached) return cached.text();

  const response = await fetch(url, {
    headers: {
      "user-agent": "Mozilla/5.0 FundEstimatorWorker/1.0",
      referer: "https://fund.eastmoney.com/",
    },
    cf: {
      cacheTtl: maxAge,
      cacheEverything: true,
    },
  });

  if (!response.ok) {
    throw new Error(`Upstream failed: ${response.status}`);
  }

  const text = await response.text();
  const cacheResponse = new Response(text, {
    headers: {
      "content-type": response.headers.get("content-type") || "text/plain; charset=utf-8",
      "cache-control": `public, max-age=${maxAge}`,
    },
  });
  await cache.put(cacheKey, cacheResponse.clone());
  return text;
}

function extractJsonpPayload(text) {
  const start = text.indexOf("(");
  const end = text.lastIndexOf(")");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Invalid JSONP payload");
  }
  return JSON.parse(text.slice(start + 1, end));
}

function parseFundListScript(text) {
  const match = text.match(/=\s*(\[[\s\S]*\]);?/);
  if (!match) {
    throw new Error("Fund list payload not found");
  }
  const raw = JSON.parse(match[1]);
  return raw.map((item) => ({
    code: item[0],
    shortName: item[1],
    name: item[2],
    type: item[3] || "未知类型",
    pinyin: item[4] || "",
  }));
}

function parseHistoryScript(text) {
  const netWorthMatch = text.match(/Data_netWorthTrend\s*=\s*(\[[\s\S]*?\]);/);
  const accWorthMatch = text.match(/Data_ACWorthTrend\s*=\s*(\[[\s\S]*?\]);/);

  const netWorthTrend = netWorthMatch ? JSON.parse(netWorthMatch[1]) : [];
  const accWorthTrend = accWorthMatch ? JSON.parse(accWorthMatch[1]) : [];

  return {
    navSeries: netWorthTrend
      .map((item) => ({
        date: item.x ? new Date(item.x).toLocaleDateString("zh-CN") : "--",
        nav: Number(item.y) || 0,
        changeRate: (Number(item.equityReturn) || 0) / 100,
      }))
      .filter((item) => item.nav > 0),
    accSeries: accWorthTrend
      .map((item) => ({
        date: Array.isArray(item) ? new Date(item[0]).toLocaleDateString("zh-CN") : "--",
        nav: Array.isArray(item) ? Number(item[1]) || 0 : 0,
      }))
      .filter((item) => item.nav > 0),
  };
}

async function fetchFundCatalog(env) {
  const text = await fetchText(FUND_LIST_URL, env, 60 * 60 * 12);
  return parseFundListScript(text);
}

async function fetchFundEstimate(code, env) {
  const cb = `jQuery${Date.now()}`;
  const url = `${FUND_ESTIMATE_URL}?cb=${cb}&fc=${encodeURIComponent(code)}&rt=${Date.now()}&t=basewap`;
  const text = await fetchText(url, env, 45);
  const payload = extractJsonpPayload(text);

  return {
    code: payload.fundcode,
    name: payload.name,
    latestNavDate: payload.jzrq,
    latestNav: Number(payload.dwjz) || 0,
    estimatedNav: Number(payload.gsz) || 0,
    estimatedChangeRate: (Number(payload.gszzl) || 0) / 100,
    estimatedChangeAmount: (Number(payload.gsz) || 0) - (Number(payload.dwjz) || 0),
    estimateTime: payload.gztime || "",
    raw: payload,
  };
}

async function fetchFundHistory(code, env) {
  const text = await fetchText(`${FUND_HISTORY_URL}/${encodeURIComponent(code)}.js?v=${Date.now()}`, env, 60 * 30);
  return parseHistoryScript(text);
}

function parseTencentQuoteLine(line) {
  const matched = String(line || "").match(/^v_([^=]+)="([^"]*)";?$/);
  if (!matched) return null;

  const [, code, payload] = matched;
  const parts = payload.split(",");
  if (parts.length < 14) return null;

  return {
    code,
    price: Number(parts[0]) || 0,
    changeRate: (Number(parts[1]) || 0) / 100,
    open: Number(parts[2]) || 0,
    high: Number(parts[4]) || 0,
    low: Number(parts[5]) || 0,
    time: parts[6] || "--",
    date: parts[12] || "--",
  };
}

function formatShanghaiTime(date = new Date()) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
    .format(date)
    .replace(/\//g, "-");
}

async function fetchGoldMarket(env) {
  const fetchedAt = formatShanghaiTime();
  const londonText = await fetchText(`${TENCENT_QUOTE_URL}hf_XAU`, env, 5);
  const londonQuote = parseTencentQuoteLine(londonText.trim());
  const sgeText = await fetchText(SGE_DELAYED_URL, env, 5);
  const sgeDateMatch = sgeText.match(/上海黄金交易所(\d{4})年(\d{2})月(\d{2})日延时行情/);
  const sgeRowMatch = sgeText.match(
    /<tr[^>]*>\s*<td[^>]*>\s*Au99\.99\s*<\/td>\s*<td[^>]*>\s*(\d+(?:\.\d+)?)\s*<\/td>\s*<td[^>]*>\s*(\d+(?:\.\d+)?)\s*<\/td>\s*<td[^>]*>\s*(\d+(?:\.\d+)?)\s*<\/td>\s*<td[^>]*>\s*(\d+(?:\.\d+)?)\s*<\/td>/i
  );

  const items = [];

  if (londonQuote?.price > 0) {
    items.push({
      code: londonQuote.code,
      name: "伦敦金现",
      market: "国际现货",
      price: londonQuote.price,
      changeRate: londonQuote.changeRate,
      open: londonQuote.open,
      high: londonQuote.high,
      low: londonQuote.low,
      source: "腾讯行情",
      unit: "国际盘参考",
    });
  }

  if (sgeRowMatch) {
    const latest = Number(sgeRowMatch[1]) || 0;
    const high = Number(sgeRowMatch[2]) || 0;
    const low = Number(sgeRowMatch[3]) || 0;
    const open = Number(sgeRowMatch[4]) || 0;
    items.push({
      code: "Au99.99",
      name: "上海Au99.99",
      market: "上金所延时",
      price: latest,
      changeRate: open > 0 ? (latest - open) / open : 0,
      open,
      high,
      low,
      source: "上海黄金交易所",
      unit: "元/克",
    });
  }

  return {
    sourceLabel: "伦敦金: 腾讯行情 / Au99.99: 上金所",
    updatedAt: fetchedAt,
    upstreamAt:
      `${londonQuote?.date || ""} ${londonQuote?.time || ""}`.trim() ||
      (sgeDateMatch ? `${sgeDateMatch[1]}-${sgeDateMatch[2]}-${sgeDateMatch[3]}` : "--"),
    items,
  };
}

function stripHtmlTags(text) {
  return String(text || "").replace(/<[^>]+>/g, "").trim();
}

function normalizeFundKeyword(name) {
  return String(name || "")
    .replace(/\(LOF\).*/gi, "")
    .replace(/[ABCabc]类?$/g, "")
    .replace(/联接.*$/g, "")
    .trim();
}

function buildFundNewsKeywords(name) {
  const cleanName = normalizeFundKeyword(name);
  const keywords = [];

  if (cleanName.includes("白酒")) keywords.push("白酒");
  if (cleanName.includes("沪港深")) keywords.push("沪港深");
  if (cleanName.includes("消费")) keywords.push("消费");
  if (cleanName.includes("新能源")) keywords.push("新能源");
  if (cleanName.includes("医药")) keywords.push("医药");
  if (cleanName.includes("红利")) keywords.push("红利");
  if (cleanName.includes("港股")) keywords.push("港股");
  if (cleanName.includes("蓝筹")) keywords.push("蓝筹");
  if (cleanName.includes("创业板")) keywords.push("创业板");
  keywords.push(cleanName);

  return [...new Set(keywords.filter(Boolean))];
}

async function fetchFundNews(keyword, env, pageSize = 5) {
  const cb = "jQueryNews";
  const param = JSON.stringify({
    uid: null,
    keyword,
    type: ["cmsArticleWebOld"],
    client: "web",
    clientVersion: "curr",
    clientType: "web",
    param: {
      cmsArticleWebOld: {
        preTag: '<em class="red">',
        postTag: "</em>",
        pageSize,
        pageIndex: 1,
      },
    },
  });

  const url = `${EASTMONEY_SEARCH_URL}?cb=${cb}&param=${encodeURIComponent(param)}`;
  const text = await fetchText(url, env, 60 * 5);
  const payload = extractJsonpPayload(text);
  const items = payload?.result?.cmsArticleWebOld || [];

  return items.map((item, index) => ({
    id: item.code || `${keyword}-${index + 1}`,
    title: stripHtmlTags(item.title),
    summary: stripHtmlTags(item.content),
    source: stripHtmlTags(item.mediaName) || "东方财富",
    publishedAt: item.date || "--",
    url: item.url || "#",
  }));
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function getCookie(request, name) {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(new RegExp(`(?:^|; )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : "";
}

function createSessionCookie(token, maxAge = 60 * 60 * 24 * 30) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hashPassword(password, salt) {
  return sha256(`${salt}:${password}`);
}

async function getCurrentUser(request, env) {
  const sessionToken = getCookie(request, SESSION_COOKIE);
  if (!sessionToken || !env.DB) return null;

  const result = await env.DB.prepare(
    `
      SELECT users.id, users.email
      FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.token = ?1 AND sessions.expires_at > datetime('now')
      LIMIT 1
    `
  )
    .bind(sessionToken)
    .first();

  return result || null;
}

export {
  clearSessionCookie,
  createSessionCookie,
  error,
  fetchFundCatalog,
  fetchFundEstimate,
  fetchFundHistory,
  fetchFundNews,
  fetchGoldMarket,
  buildFundNewsKeywords,
  getCurrentUser,
  handleOptions,
  hashPassword,
  json,
  randomToken,
  readJson,
  sha256,
  withCors,
};
