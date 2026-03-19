import {
  fetchGoldQuoteApi,
  fetchFundEstimateApi,
  loginApi,
  loadPortfolioApi,
  logoutApi,
  meApi,
  registerApi,
  savePortfolioApi,
} from "./api.js";
import { elements } from "./dom.js";
import { renderAll, renderDrawer, renderFocusFundDetail, renderFundNews, renderPositionForm, renderWatchlist } from "./render.js";
import {
  buildFundFromEstimate,
  ensureFundsLoaded,
  ensureHistoryLoaded,
  ensureNewsLoaded,
  getFundByCode,
  loadRemoteFundCatalog,
  refreshEstimates,
  scheduleEstimateRefresh,
  searchFunds,
  upsertFunds,
} from "./services.js";
import {
  addNewsHistory,
  currentUser,
  goldQuote,
  incrementNewsClick,
  setNewsFilter,
  setNewsSearchQuery,
  toggleNewsFavorite,
  patchState,
  removeFundData,
  saveState,
  setAuthStatus,
  setCurrentUser,
  setDrawerFundCode,
  setGoldQuote,
  setSearchError,
  setSearchLoading,
  setSearchResults,
  state,
} from "./store.js";
import { GOLD_REFRESH_MS } from "./config.js";
import { safeNumber } from "./utils.js";

let syncTimer = null;
let searchTimer = null;
let goldTimer = null;

function rerender() {
  renderAll(handlers);
}

async function refreshGoldQuote() {
  setGoldQuote({ loading: true, error: false, data: goldQuote?.data || null });
  rerender();

  try {
    const data = await fetchGoldQuoteApi();
    setGoldQuote({ loading: false, error: false, data });
  } catch {
    setGoldQuote({ loading: false, error: true, data: null });
  }

  rerender();
}

function setFieldError(input, hasError) {
  input.classList.toggle("input-error", hasError);
}

function clearAuthFieldErrors() {
  setFieldError(elements.authEmail, false);
  setFieldError(elements.authPassword, false);
}

function validateAuthForm({ requireStrongPassword = false } = {}) {
  const email = elements.authEmail.value.trim();
  const password = elements.authPassword.value;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const passwordValid = requireStrongPassword ? password.length >= 6 : password.length > 0;

  setFieldError(elements.authEmail, !emailValid);
  setFieldError(elements.authPassword, !passwordValid);

  if (!emailValid) {
    setAuthStatus("请输入正确的邮箱地址。", "negative");
    rerender();
    return null;
  }

  if (!passwordValid) {
    setAuthStatus(requireStrongPassword ? "密码至少需要 6 位。" : "请输入密码。", "negative");
    rerender();
    return null;
  }

  return { email, password };
}

function scheduleAutoSync() {
  if (!currentUser) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    void syncPortfolioToCloud({ silent: true });
  }, 900);
}

async function loadCloudPortfolio() {
  if (!currentUser) return;

  try {
    const portfolio = await loadPortfolioApi();
    const hasCloudData = (portfolio.watchlistCodes || []).length > 0 || Object.keys(portfolio.positions || {}).length > 0;

    if (hasCloudData) {
      patchState({
        watchlistCodes: portfolio.watchlistCodes,
        positions: portfolio.positions || {},
        selectedFundCode: portfolio.watchlistCodes?.[0] || state.selectedFundCode,
      });
      await ensureFundsLoaded(portfolio.watchlistCodes || []);
      saveState();
      setAuthStatus("已从云端加载你的基金和持仓。", "positive");
      rerender();
      await refreshEstimates(rerender);
      await ensureNewsLoaded(portfolio.watchlistCodes?.[0] || state.selectedFundCode, rerender);
    } else {
      setAuthStatus("云端还没有数据，已保留当前本地组合。", "positive");
      rerender();
      await syncPortfolioToCloud({ silent: true });
    }
  } catch {
    setAuthStatus("云端组合加载失败，当前继续使用本地数据。", "negative");
    rerender();
  }
}

async function syncPortfolioToCloud({ silent = false } = {}) {
  if (!currentUser) {
    if (!silent) {
      setAuthStatus("请先登录后再同步。", "negative");
      rerender();
    }
    return;
  }

  try {
    await savePortfolioApi({
      watchlistCodes: state.watchlistCodes,
      positions: state.positions,
    });
    setAuthStatus(silent ? "已自动同步到云端。" : "已成功同步到云端。", "positive");
    rerender();
  } catch {
    if (!silent) {
      setAuthStatus("同步失败，请稍后重试。", "negative");
      rerender();
    }
  }
}

async function handleAddFund(code) {
  let fund = getFundByCode(code);

  if (!fund) {
    try {
      const estimate = await fetchFundEstimateApi(code);
      fund = buildFundFromEstimate(code, estimate);
      upsertFunds([fund]);
    } catch {
      window.alert("这只基金暂时查不到估值，请确认基金代码后再试。");
      return;
    }
  }

  patchState({
    watchlistCodes: [code, ...state.watchlistCodes.filter((item) => item !== code)],
    selectedFundCode: code,
  });
  saveState();
  rerender();
  await refreshEstimates(rerender);
  await ensureNewsLoaded(code, rerender);
  scheduleAutoSync();
}

function handleRemoveFund(code) {
  const nextWatchlistCodes = state.watchlistCodes.filter((item) => item !== code);
  patchState({
    watchlistCodes: nextWatchlistCodes,
    positions: Object.fromEntries(Object.entries(state.positions).filter(([key]) => key !== code)),
    selectedFundCode: state.selectedFundCode === code ? nextWatchlistCodes[0] || "" : state.selectedFundCode,
  });
  removeFundData(code);
  saveState();
  rerender();
  scheduleAutoSync();
}

function handleSelectFund(code) {
  patchState({ selectedFundCode: code });
  saveState();
  renderPositionForm();
  renderFocusFundDetail();
  renderFundNews();
  renderWatchlist(handlers);
  void ensureNewsLoaded(code, rerender);
}

async function handleOpenDetail(code) {
  setDrawerFundCode(code);
  renderDrawer();
  await ensureHistoryLoaded(code, renderDrawer);
}

function handleCloseDrawer() {
  setDrawerFundCode("");
  renderDrawer();
}

const handlers = {
  onAddFund: handleAddFund,
  onRemoveFund: handleRemoveFund,
  onSelectFund: handleSelectFund,
  onOpenDetail: handleOpenDetail,
};

elements.searchInput.addEventListener("input", () => {
  const keyword = elements.searchInput.value.trim();
  rerender();

  if (searchTimer) clearTimeout(searchTimer);

  if (!keyword) {
    setSearchResults([]);
    setSearchLoading(false);
    setSearchError("");
    rerender();
    return;
  }

  searchTimer = setTimeout(async () => {
    await searchFunds(keyword);
    rerender();
  }, 250);
});

elements.positionFundSelect.addEventListener("change", (event) => {
  patchState({ selectedFundCode: event.target.value });
  saveState();
  renderPositionForm();
  renderFocusFundDetail();
  renderFundNews();
  renderWatchlist(handlers);
  void ensureNewsLoaded(event.target.value, rerender);
});

elements.positionForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const fundCode = elements.positionFundSelect.value;
  const shares = safeNumber(elements.positionShares.value);
  const costNav = safeNumber(elements.positionCostNav.value);

  if (!fundCode || shares <= 0 || costNav <= 0) {
    window.alert("请输入有效的基金、持有份额和成本净值。");
    return;
  }

  patchState({
    positions: {
      ...state.positions,
      [fundCode]: { shares, costNav },
    },
    selectedFundCode: fundCode,
  });
  saveState();
  rerender();
  scheduleAutoSync();
});

elements.sortSelect.addEventListener("change", (event) => {
  patchState({ sortBy: event.target.value });
  saveState();
  rerender();
});

elements.holdingOnlyToggle.addEventListener("change", (event) => {
  patchState({ holdingOnly: event.target.checked });
  saveState();
  rerender();
});

elements.loginBtn.addEventListener("click", async () => {
  const auth = validateAuthForm();
  if (!auth) return;

  try {
    const payload = await loginApi(auth.email, auth.password);
    setCurrentUser(payload.user);
    setAuthStatus("登录成功，正在加载云端组合。", "positive");
    elements.authPassword.value = "";
    clearAuthFieldErrors();
    rerender();
    await loadCloudPortfolio();
  } catch {
    setAuthStatus("登录失败，请检查邮箱和密码。", "negative");
    rerender();
  }
});

elements.registerBtn.addEventListener("click", async () => {
  const auth = validateAuthForm({ requireStrongPassword: true });
  if (!auth) return;

  try {
    const payload = await registerApi(auth.email, auth.password);
    setCurrentUser(payload.user);
    setAuthStatus("注册成功，正在自动同步当前组合。", "positive");
    elements.authPassword.value = "";
    clearAuthFieldErrors();
    rerender();
    await syncPortfolioToCloud({ silent: true });
  } catch {
    setAuthStatus("注册失败，邮箱可能已存在或密码太短。", "negative");
    rerender();
  }
});

elements.logoutBtn.addEventListener("click", async () => {
  try {
    await logoutApi();
  } finally {
    setCurrentUser(null);
    clearAuthFieldErrors();
    setAuthStatus("已退出登录，当前继续使用本地数据。");
    rerender();
  }
});

elements.syncBtn.addEventListener("click", () => {
  void syncPortfolioToCloud();
});

elements.fundNews.addEventListener("click", (event) => {
  const clearSearchButton = event.target.closest("[data-news-clear-search]");
  if (clearSearchButton) {
    setNewsSearchQuery("");
    renderFundNews();
    return;
  }

  const filterButton = event.target.closest("[data-news-filter]");
  if (filterButton) {
    setNewsFilter(filterButton.dataset.newsFilter);
    renderFundNews();
    return;
  }

  const favoriteButton = event.target.closest("[data-news-favorite]");
  if (favoriteButton) {
    event.preventDefault();
    event.stopPropagation();
    const fundCode = state.selectedFundCode || state.watchlistCodes[0];
    const newsItems = newsStore[fundCode]?.data?.items || [];
    const targetNews = newsItems.find((news) => news.id === favoriteButton.dataset.newsFavorite);
    if (!targetNews) return;
    toggleNewsFavorite({ ...targetNews, fundCode });
    renderFundNews();
    return;
  }

  const link = event.target.closest(".news-item");
  if (!link) return;

  const newsId = link.dataset.newsId;
  incrementNewsClick(newsId);
  const fundCode = state.selectedFundCode || state.watchlistCodes[0];
  const newsItems = newsStore[fundCode]?.data?.items || [];
  const targetNews = newsItems.find((news) => news.id === newsId);
  if (targetNews) {
    addNewsHistory(fundCode, targetNews);
  }
  renderFundNews();
});

elements.fundNews.addEventListener("input", (event) => {
  const searchInput = event.target.closest("[data-news-search]");
  if (!searchInput) return;

  setNewsSearchQuery(searchInput.value);
  renderFundNews();
});

elements.drawerClose.addEventListener("click", handleCloseDrawer);
elements.drawerBackdrop.addEventListener("click", handleCloseDrawer);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    handleCloseDrawer();
  }
});

elements.authEmail.addEventListener("input", clearAuthFieldErrors);
elements.authPassword.addEventListener("input", clearAuthFieldErrors);

async function bootstrap() {
  try {
    const payload = await meApi();
    setCurrentUser(payload.user);
    if (payload.user) {
      setAuthStatus(`已登录 ${payload.user.email}，你的修改会自动同步。`, "positive");
    }
  } catch {
    setCurrentUser(null);
  }

  rerender();
  await loadRemoteFundCatalog();
  await ensureFundsLoaded(state.watchlistCodes);
  rerender();
  if (currentUser) {
    await loadCloudPortfolio();
  }
  await refreshGoldQuote();
  await refreshEstimates(rerender);
  await ensureNewsLoaded(state.selectedFundCode || state.watchlistCodes[0], rerender);
  scheduleEstimateRefresh(rerender);
    if (goldTimer) clearInterval(goldTimer);
    goldTimer = setInterval(() => {
      void refreshGoldQuote();
    }, GOLD_REFRESH_MS);
}

bootstrap();
