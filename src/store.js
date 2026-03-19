import {
  DEFAULT_STATE,
  FALLBACK_FUND_CATALOG,
  NEWS_CLICK_STORAGE_KEY,
  NEWS_FAVORITE_STORAGE_KEY,
  NEWS_HISTORY_STORAGE_KEY,
  STORAGE_KEY,
} from "./config.js";
import { cloneValue } from "./utils.js";

export let state = loadState();
export let fundCatalog = cloneValue(FALLBACK_FUND_CATALOG);
export let fundCatalogReady = false;
export let estimateStore = {};
export let historyStore = {};
export let newsStore = {};
export let estimateRefreshTimer = null;
export let drawerFundCode = "";
export let currentUser = null;
export let authMessage = "未登录时数据保存在当前浏览器，本地也可以直接使用。";
export let authTone = "";
export let searchResults = [];
export let searchLoading = false;
export let searchError = "";
export let newsClickStore = loadNewsClickStore();
export let newsFavoriteStore = loadNewsFavoriteStore();
export let newsFilter = "all";
export let newsSearchQuery = "";
export let newsHistoryStore = loadNewsHistoryStore();
export let goldQuote = { loading: false, error: false, data: null };

function loadState() {
  const cached = localStorage.getItem(STORAGE_KEY);
  if (!cached) return cloneValue(DEFAULT_STATE);

  try {
    const parsed = JSON.parse(cached);
    return {
      watchlistCodes: parsed.watchlistCodes || cloneValue(DEFAULT_STATE.watchlistCodes),
      positions: parsed.positions || cloneValue(DEFAULT_STATE.positions),
      selectedFundCode: parsed.selectedFundCode || DEFAULT_STATE.selectedFundCode,
      sortBy: parsed.sortBy || DEFAULT_STATE.sortBy,
      holdingOnly: Boolean(parsed.holdingOnly),
    };
  } catch {
    return cloneValue(DEFAULT_STATE);
  }
}

function loadNewsClickStore() {
  const cached = localStorage.getItem(NEWS_CLICK_STORAGE_KEY);
  if (!cached) return {};

  try {
    const parsed = JSON.parse(cached);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function loadNewsFavoriteStore() {
  const cached = localStorage.getItem(NEWS_FAVORITE_STORAGE_KEY);
  if (!cached) return {};

  try {
    const parsed = JSON.parse(cached);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function loadNewsHistoryStore() {
  const cached = localStorage.getItem(NEWS_HISTORY_STORAGE_KEY);
  if (!cached) return {};

  try {
    const parsed = JSON.parse(cached);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function patchState(patch) {
  state = { ...state, ...patch };
}

export function setFundCatalog(value) {
  fundCatalog = value;
}

export function setFundCatalogReady(value) {
  fundCatalogReady = value;
}

export function setEstimateStore(value) {
  estimateStore = value;
}

export function setHistoryStore(value) {
  historyStore = value;
}

export function setNewsStore(value) {
  newsStore = value;
}

export function patchNewsStore(patch) {
  newsStore = { ...newsStore, ...patch };
}

export function patchEstimateStore(patch) {
  estimateStore = { ...estimateStore, ...patch };
}

export function patchHistoryStore(patch) {
  historyStore = { ...historyStore, ...patch };
}

export function removeFundData(code) {
  const nextEstimateStore = { ...estimateStore };
  const nextHistoryStore = { ...historyStore };
  const nextNewsStore = { ...newsStore };
  delete nextEstimateStore[code];
  delete nextHistoryStore[code];
  delete nextNewsStore[code];
  estimateStore = nextEstimateStore;
  historyStore = nextHistoryStore;
  newsStore = nextNewsStore;
}

export function setEstimateRefreshTimer(value) {
  estimateRefreshTimer = value;
}

export function setDrawerFundCode(value) {
  drawerFundCode = value;
}

export function setCurrentUser(value) {
  currentUser = value;
}

export function setAuthStatus(message, tone = "") {
  authMessage = message;
  authTone = tone;
}

export function setSearchResults(value) {
  searchResults = value;
}

export function setSearchLoading(value) {
  searchLoading = value;
}

export function setSearchError(value) {
  searchError = value;
}

export function getNewsClickCount(id) {
  return Number(newsClickStore[id] || 0);
}

export function incrementNewsClick(id) {
  if (!id) return;
  newsClickStore = {
    ...newsClickStore,
    [id]: getNewsClickCount(id) + 1,
  };
  localStorage.setItem(NEWS_CLICK_STORAGE_KEY, JSON.stringify(newsClickStore));
}

export function setGoldQuote(value) {
  goldQuote = value;
}

export function setNewsFilter(value) {
  newsFilter = value;
}

export function setNewsSearchQuery(value) {
  newsSearchQuery = value;
}

export function isNewsFavorite(id) {
  return Boolean(newsFavoriteStore[id]);
}

export function toggleNewsFavorite(news) {
  if (!news?.id) return;

  if (newsFavoriteStore[news.id]) {
    const nextStore = { ...newsFavoriteStore };
    delete nextStore[news.id];
    newsFavoriteStore = nextStore;
  } else {
    newsFavoriteStore = {
      ...newsFavoriteStore,
      [news.id]: news,
    };
  }

  localStorage.setItem(NEWS_FAVORITE_STORAGE_KEY, JSON.stringify(newsFavoriteStore));
}

export function getNewsHistory(fundCode) {
  return newsHistoryStore[fundCode] || [];
}

export function addNewsHistory(fundCode, news) {
  if (!fundCode || !news?.id) return;

  const current = getNewsHistory(fundCode).filter((item) => item.id !== news.id);
  newsHistoryStore = {
    ...newsHistoryStore,
    [fundCode]: [{ ...news, fundCode }, ...current].slice(0, 20),
  };
  localStorage.setItem(NEWS_HISTORY_STORAGE_KEY, JSON.stringify(newsHistoryStore));
}
