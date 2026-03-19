import { API_BASE, FETCH_RETRY_COUNT } from "./config.js";
import { wait } from "./utils.js";

async function fetchApi(path, options = {}) {
  const response = await fetch(path, {
    method: options.method || "GET",
    headers: {
      accept: "application/json",
      ...(options.body ? { "content-type": "application/json" } : {}),
    },
    credentials: "same-origin",
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  if (!response.ok) {
    throw new Error(`API failed: ${response.status}`);
  }

  const payload = await response.json();
  if (!payload.ok) {
    throw new Error(payload.error || "API request failed");
  }

  return payload;
}

export async function retryRequest(task, retries = FETCH_RETRY_COUNT) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await wait(250 * (attempt + 1));
      }
    }
  }
  throw lastError;
}

export async function loadFundCatalogApi(keyword = "") {
  const query = keyword ? `?keyword=${encodeURIComponent(keyword)}` : "";
  const payload = await fetchApi(`${API_BASE}/search${query}`);
  return payload.list;
}

export async function fetchFundEstimateApi(code) {
  const payload = await retryRequest(() => fetchApi(`${API_BASE}/estimate?code=${encodeURIComponent(code)}`));
  return payload.data;
}

export async function fetchFundHistoryApi(code) {
  const payload = await retryRequest(() => fetchApi(`${API_BASE}/history?code=${encodeURIComponent(code)}`));
  return payload.data;
}

export async function fetchFundNewsApi(code) {
  const payload = await retryRequest(() => fetchApi(`${API_BASE}/news?code=${encodeURIComponent(code)}`));
  return payload.data;
}

export async function fetchGoldQuoteApi() {
  const payload = await retryRequest(() => fetchApi("/api/market/gold"));
  return payload.data;
}

export async function registerApi(email, password) {
  return fetchApi("/api/auth/register", {
    method: "POST",
    body: { email, password },
  });
}

export async function loginApi(email, password) {
  return fetchApi("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
}

export async function logoutApi() {
  return fetchApi("/api/auth/logout", {
    method: "POST",
  });
}

export async function meApi() {
  return fetchApi("/api/auth/me");
}

export async function loadPortfolioApi() {
  const payload = await fetchApi("/api/user/portfolio");
  return payload.portfolio;
}

export async function savePortfolioApi(portfolio) {
  return fetchApi("/api/user/portfolio", {
    method: "PUT",
    body: portfolio,
  });
}
