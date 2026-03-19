import { ESTIMATE_REFRESH_MS, GOLD_REFRESH_MS } from "./config.js";
import { elements } from "./dom.js";
import {
  authMessage,
  authTone,
  currentUser,
  estimateStore,
  fundCatalog,
  fundCatalogReady,
  getNewsClickCount,
  getNewsHistory,
  goldQuote,
  historyStore,
  isNewsFavorite,
  newsFilter,
  newsSearchQuery,
  newsFavoriteStore,
  newsStore,
  searchError,
  searchLoading,
  searchResults,
  state,
} from "./store.js";
import {
  buildTrendSeries,
  computeFundView,
  getFundByCode,
  getEstimateInfo,
  getDrawerFundCode,
} from "./services.js";
import { formatCurrency, formatPercent, isNewsWithinDays, safeNumber, toClassByProfit } from "./utils.js";

export function renderHeader() {
  const items = state.watchlistCodes.map(computeFundView).filter(Boolean);
  const latestTime = items
    .map((item) => item.estimate.estimateTime)
    .filter(Boolean)
    .sort()
    .at(-1);
  const hasRealtime = items.some((item) => !item.estimate.fallback);

  elements.marketStatus.textContent = hasRealtime ? "真实接口估值中" : "模拟估值兜底中";
  elements.marketStatus.className = `pill ${hasRealtime ? "" : "subtle"}`.trim();
  elements.refreshTime.textContent = latestTime ? `估值更新时间 ${latestTime}` : "估值更新时间 --";
}

export function renderGoldWidget() {
  const state = goldQuote;
  const data = state.data;

  if (state.loading && !data) {
    elements.goldWidget.innerHTML = `<div class="gold-widget-card"><div class="empty-state">正在拉取实时金价。</div></div>`;
    return;
  }

  if (!data?.items?.length) {
    elements.goldWidget.innerHTML = `
      <div class="gold-widget-card">
        <div class="gold-widget-head">
          <span>实时金价</span>
          <strong>${state.error ? "暂时不可用" : "--"}</strong>
        </div>
        <div class="empty-state">${state.error ? "金价接口暂时异常，稍后会自动重试。" : "金价数据准备中。"}</div>
      </div>
    `;
    return;
  }

  elements.goldWidget.innerHTML = `
    <div class="gold-widget-card">
      <div class="gold-widget-head">
        <div>
          <span>黄金快看</span>
          <strong>抓取时间 ${data.updatedAt || "--"}</strong>
        </div>
        <em>${GOLD_REFRESH_MS / 1000} 秒刷新</em>
      </div>
      <div class="gold-widget-list">
        ${data.items
          .map(
            (item) => `
              <div class="gold-item">
                <div class="gold-item-main">
                  <span>${item.code === "Au99.99" ? "上海9999" : "伦敦金"}</span>
                  <p>${item.unit || item.market}</p>
                  <div class="gold-item-meta">
                    <span>开 ${item.open?.toFixed?.(2) || "--"}</span>
                    <span>高 ${item.high?.toFixed?.(2) || "--"}</span>
                    <span>低 ${item.low?.toFixed?.(2) || "--"}</span>
                  </div>
                </div>
                <div class="gold-item-value">
                  <strong>${item.price.toFixed(2)}</strong>
                  <small>${item.unit || "参考价"}</small>
                  <em class="${toClassByProfit(item.changeRate)}">${formatPercent(item.changeRate)}</em>
                </div>
              </div>
            `
          )
          .join("")}
      </div>
      <div class="gold-widget-foot">数据来源 ${data.sourceLabel || "腾讯行情"}。上游参考时间 ${data.upstreamAt || "--"}，页面每 ${GOLD_REFRESH_MS / 1000} 秒轮询一次。</div>
    </div>
  `;
}

export function renderDataStatusBanner() {
  const entries = state.watchlistCodes.map((code) => estimateStore[code]).filter(Boolean);
  const successCount = entries.filter((item) => item?.data && !item.error).length;
  const fallbackCount = entries.filter((item) => item?.error).length;
  const loadingCount = entries.filter((item) => item?.loading).length;
  const cacheCount = entries.filter((item) => item?.cacheHit).length;
  const totalCount = state.watchlistCodes.length;
  const modeText = fundCatalogReady ? "基金搜索已切到真实数据" : "基金搜索当前使用本地兜底";
  const estimateText =
    totalCount === 0
      ? "暂无估值请求"
      : `真实 ${successCount} / 兜底 ${fallbackCount}${cacheCount ? ` / 缓存 ${cacheCount}` : ""}${loadingCount ? ` / 刷新中 ${loadingCount}` : ""}`;

  elements.dataStatusBanner.innerHTML = `
    <div class="status-banner-item">
      <span>搜索状态</span>
      <strong>${modeText}</strong>
    </div>
    <div class="status-banner-item">
      <span>估值状态</span>
      <strong>${estimateText}</strong>
    </div>
    <div class="status-banner-item">
      <span>刷新频率</span>
      <strong>${ESTIMATE_REFRESH_MS / 1000} 秒</strong>
    </div>
  `;
}

export function renderBoardSummary() {
  const items = state.watchlistCodes.map(computeFundView).filter(Boolean);
  const totalMarketValue = items.reduce((sum, item) => sum + item.marketValue, 0);
  const totalTodayProfit = items.reduce((sum, item) => sum + item.todayProfit, 0);
  const totalProfit = items.reduce((sum, item) => sum + item.totalProfit, 0);
  const holdingCount = items.filter((item) => item.position.shares > 0).length;
  const avgEstimateRate =
    items.length > 0
      ? items.reduce((sum, item) => sum + item.estimate.estimatedChangeRate, 0) / items.length
      : 0;

  const cards = [
    ["自选基金数", String(items.length)],
    ["已录持仓数", String(holdingCount)],
    ["今日收益", formatCurrency(totalTodayProfit), toClassByProfit(totalTodayProfit)],
    ["累计盈亏", formatCurrency(totalProfit), toClassByProfit(totalProfit)],
    ["当前市值", formatCurrency(totalMarketValue)],
    ["平均估算涨跌", formatPercent(avgEstimateRate), toClassByProfit(avgEstimateRate)],
  ];

  elements.boardSummary.innerHTML = cards
    .map(
      ([label, value, className = ""]) => `
        <div class="summary-item">
          <span>${label}</span>
          <strong class="${className}">${value}</strong>
        </div>
      `
    )
    .join("");
}

export function renderWatchToolbar() {
  elements.sortSelect.value = state.sortBy;
  elements.holdingOnlyToggle.checked = state.holdingOnly;
}

export function renderAuthPanel() {
  const loggedIn = Boolean(currentUser);
  elements.authGuest.style.display = loggedIn ? "none" : "grid";
  elements.authUser.style.display = loggedIn ? "grid" : "none";
  elements.currentUserEmail.textContent = currentUser?.email || "--";
  elements.authStatus.className = `auth-status ${authTone}`.trim();
  elements.authStatus.innerHTML = `
    <span>${loggedIn ? "同步状态" : "使用说明"}</span>
    <strong>${authMessage}</strong>
  `;
}

export function renderFocusFundDetail() {
  const fundCode = state.selectedFundCode || state.watchlistCodes[0];
  const item = computeFundView(fundCode);

  if (!item) {
    elements.focusFundDetail.innerHTML = `<div class="empty-state">先添加一只基金，这里会展示当前选中基金的估值详情。</div>`;
    return;
  }

  const { fund, estimate, position, marketValue, todayProfit, totalProfit, totalProfitRate, costAmount, estimateTone, loadState } = item;
  const trendBars = buildTrendSeries(item)
    .map((value) => {
      const height = Math.min(100, Math.max(24, 52 + value * 1800));
      const className = value >= 0 ? "trend-bar up" : "trend-bar down";
      return `<span class="${className}" style="height:${height}px"></span>`;
    })
    .join("");

  const sourceText = loadState.error ? "真实接口异常，当前显示兜底估值" : estimate.fallback ? "当前显示本地兜底估值" : "当前显示真实基金估值";
  const holdingLabel = position.shares > 0 ? `${position.shares.toFixed(2)} 份` : "未录入";

  elements.focusFundDetail.innerHTML = `
    <div class="focus-header">
      <div>
        <p class="fund-type">${fund.type || "未知类型"}</p>
        <h3>${estimate.name || fund.name}</h3>
        <p class="code-line">${fund.code} · 官方净值 ${fund.latestNav.toFixed(4)}${estimate.latestNavDate ? ` · 净值日期 ${estimate.latestNavDate}` : ""}</p>
      </div>
      <span class="status-badge ${estimateTone}">${loadState.loading ? "估值刷新中" : estimate.fallback ? "兜底估值" : "实时估值中"}</span>
    </div>
    <div class="focus-metric-row">
      <div class="focus-metric">
        <span>估算净值</span>
        <strong>${estimate.estimatedNav.toFixed(4)}</strong>
      </div>
      <div class="focus-metric">
        <span>估算涨跌幅</span>
        <strong class="${toClassByProfit(estimate.estimatedChangeRate)}">${formatPercent(estimate.estimatedChangeRate)}</strong>
      </div>
      <div class="focus-metric">
        <span>估算涨跌额</span>
        <strong class="${toClassByProfit(estimate.estimatedChangeAmount)}">${estimate.estimatedChangeAmount.toFixed(4)}</strong>
      </div>
    </div>
    <div class="trend-card">
      <div class="trend-copy">
        <span>估值状态</span>
        <strong>${estimate.estimateTime || "--"}</strong>
        <p class="trend-note">${sourceText}</p>
      </div>
      <div class="trend-bars">${trendBars}</div>
    </div>
    <div class="focus-grid">
      <div class="focus-stat"><span>持有份额</span><strong>${holdingLabel}</strong></div>
      <div class="focus-stat"><span>成本净值</span><strong>${position.shares > 0 ? position.costNav.toFixed(4) : "--"}</strong></div>
      <div class="focus-stat"><span>投入成本</span><strong>${formatCurrency(costAmount)}</strong></div>
      <div class="focus-stat"><span>当前市值</span><strong>${formatCurrency(marketValue)}</strong></div>
      <div class="focus-stat"><span>今日收益</span><strong class="${toClassByProfit(todayProfit)}">${formatCurrency(todayProfit)}</strong></div>
      <div class="focus-stat"><span>累计盈亏</span><strong class="${toClassByProfit(totalProfit)}">${formatCurrency(totalProfit)}</strong></div>
    </div>
    <div class="focus-note">
      <span>持仓收益率</span>
      <strong class="${toClassByProfit(totalProfitRate)}">${position.shares > 0 ? formatPercent(totalProfitRate) : "--"}</strong>
    </div>
  `;
}

export function renderFundNews() {
  const fundCode = state.selectedFundCode || state.watchlistCodes[0];
  const item = computeFundView(fundCode);

  if (!item) {
    elements.fundNews.innerHTML = `<div class="empty-state">先添加一只基金，这里会展示与当前基金相关的资讯。</div>`;
    return;
  }

  const newsState = newsStore[fundCode] || { loading: false, error: false, data: { items: [] } };
  const newsData = newsState.data || { items: [] };
  const rawNewsItems = newsState.data?.items || [];
  const newsItems = rawNewsItems
    .filter((news) => {
      if (newsFilter === "today") return isNewsWithinDays(news.publishedAt, 1);
      if (newsFilter === "3d") return isNewsWithinDays(news.publishedAt, 3);
      return true;
    })
    .filter((news) => {
      const query = newsSearchQuery.trim().toLowerCase();
      if (!query) return true;
      return `${news.title} ${news.summary} ${news.source}`.toLowerCase().includes(query);
    });

  if (newsState.loading && !newsItems.length) {
    elements.fundNews.innerHTML = `<div class="empty-state">正在整理 ${item.fund.name} 的相关新闻。</div>`;
    return;
  }

  if (!newsItems.length) {
    elements.fundNews.innerHTML = `<div class="empty-state">${newsState.error ? "新闻暂时加载失败，先保留这个专栏占位。" : "当前还没有这只基金的新闻内容。"}</div>`;
    return;
  }

  const topClicks = [...newsItems]
    .map((news) => ({
      id: news.id,
      title: news.title,
      clicks: getNewsClickCount(news.id),
    }))
    .filter((news) => news.clicks > 0)
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 3);
  const favoriteItems = Object.values(newsFavoriteStore)
    .filter((news) => news?.fundCode === fundCode)
    .slice(0, 3);
  const historyItems = getNewsHistory(fundCode).slice(0, 5);

  elements.fundNews.innerHTML = `
    <div class="news-headline">
      <div class="news-headline-top">
        <span>当前跟踪</span>
        <div class="news-tags">
          <span class="news-tag">${newsData.sourceLabel || "模拟资讯流"}</span>
          <span class="news-tag subtle">刷新时间 ${newsData.updatedAt || "--"}</span>
        </div>
      </div>
      <strong>${item.fund.name}</strong>
      <p class="news-headline-desc">${newsData.keyword ? `当前按“${newsData.keyword}”抓取实时资讯。` : "当前显示这只基金对应的资讯流。"} </p>
    </div>
    <div class="news-search-bar">
      <input type="text" data-news-search value="${newsSearchQuery}" placeholder="在当前基金新闻里搜关键词，例如 白酒 / 茅台 / 港股" />
      <button type="button" class="news-filter-btn ${newsSearchQuery ? "active" : ""}" data-news-clear-search>清空</button>
    </div>
    <div class="news-filters">
      <button type="button" class="news-filter-btn ${newsFilter === "all" ? "active" : ""}" data-news-filter="all">全部</button>
      <button type="button" class="news-filter-btn ${newsFilter === "today" ? "active" : ""}" data-news-filter="today">只看今天</button>
      <button type="button" class="news-filter-btn ${newsFilter === "3d" ? "active" : ""}" data-news-filter="3d">最近三天</button>
    </div>
    ${
      historyItems.length
        ? `
          <div class="news-ranking">
            <div class="news-ranking-head">
              <span>最近浏览</span>
              <strong>当前基金最近点开过的新闻</strong>
            </div>
            <div class="news-ranking-list">
              ${historyItems
                .map(
                  (news, index) => `
                    <div class="news-ranking-item">
                      <span class="news-ranking-no">${index + 1}</span>
                      <p>${news.title}</p>
                      <strong>${news.publishedAt}</strong>
                    </div>
                  `
                )
                .join("")}
            </div>
          </div>
        `
        : ""
    }
    ${
      favoriteItems.length
        ? `
          <div class="news-ranking">
            <div class="news-ranking-head">
              <span>已收藏</span>
              <strong>你留下来的资讯</strong>
            </div>
            <div class="news-ranking-list">
              ${favoriteItems
                .map(
                  (news) => `
                    <div class="news-ranking-item">
                      <span class="news-ranking-no">藏</span>
                      <p>${news.title}</p>
                      <strong>${news.publishedAt}</strong>
                    </div>
                  `
                )
                .join("")}
            </div>
          </div>
        `
        : ""
    }
    ${
      topClicks.length
        ? `
          <div class="news-ranking">
            <div class="news-ranking-head">
              <span>点击最多</span>
              <strong>你最近最常点的资讯</strong>
            </div>
            <div class="news-ranking-list">
              ${topClicks
                .map(
                  (news, index) => `
                    <div class="news-ranking-item">
                      <span class="news-ranking-no">${index + 1}</span>
                      <p>${news.title}</p>
                      <strong>${news.clicks} 次</strong>
                    </div>
                  `
                )
                .join("")}
            </div>
          </div>
        `
        : ""
    }
    <div class="news-list">
      ${newsItems
        .map(
          (news) => `
            <a class="news-item ${news.url === "#" ? "news-item-disabled" : ""}" data-news-id="${news.id}" href="${news.url}" target="_blank" rel="noreferrer">
              <div class="news-main">
                <div class="news-title-row">
                  <h3>${news.title}</h3>
                  <button type="button" class="news-favorite-btn ${isNewsFavorite(news.id) ? "active" : ""}" data-news-favorite="${news.id}">${isNewsFavorite(news.id) ? "已收藏" : "收藏"}</button>
                </div>
                <p>${news.summary}</p>
              </div>
              <div class="news-meta">
                <span>${news.source}</span>
                <strong>${news.publishedAt}</strong>
                <em class="news-clicks">点击 ${getNewsClickCount(news.id)}</em>
              </div>
            </a>
          `
        )
        .join("")}
    </div>
    ${!newsItems.length ? `<div class="empty-state">当前筛选条件下没有匹配到新闻，换个关键词或放宽时间试试。</div>` : ""}
  `;
}

export function renderDrawer() {
  const drawerFundCode = getDrawerFundCode();
  if (!drawerFundCode) {
    elements.drawer.classList.remove("drawer-open");
    elements.drawerContent.innerHTML = "";
    return;
  }

  const item = computeFundView(drawerFundCode);
  if (!item) {
    elements.drawer.classList.remove("drawer-open");
    elements.drawerContent.innerHTML = "";
    return;
  }

  const { fund, estimate, position, marketValue, todayProfit, totalProfit, totalProfitRate, costAmount, loadState } = item;
  const raw = estimate.raw || {};
  const sourceTag = loadState.error ? "兜底估值" : estimate.fallback ? "本地估值" : "真实接口";
  const historyState = historyStore[drawerFundCode] || { loading: false, error: false, data: { navSeries: [], accSeries: [] } };
  const navSeries = historyState.data?.navSeries || [];
  const accSeries = historyState.data?.accSeries || [];
  const navValues = navSeries.map((point) => point.nav);
  const minNav = navValues.length ? Math.min(...navValues) : 0;
  const maxNav = navValues.length ? Math.max(...navValues) : 0;
  const trendLine = navSeries
    .map((point, index) => {
      const x = navSeries.length === 1 ? 0 : (index / (navSeries.length - 1)) * 100;
      const y = maxNav === minNav ? 50 : 100 - ((point.nav - minNav) / (maxNav - minNav)) * 100;
      return `${x},${y}`;
    })
    .join(" ");
  const recentNavItems = navSeries
    .slice(-5)
    .reverse()
    .map(
      (point) => `
        <div class="api-item">
          <span>${point.date}</span>
          <strong>${point.nav.toFixed(4)}</strong>
        </div>
      `
    )
    .join("");

  elements.drawerContent.innerHTML = `
    <div class="drawer-summary">
      <div class="drawer-summary-main">
        <p class="fund-type">${fund.type || "未知类型"}</p>
        <h3>${estimate.name || fund.name}</h3>
        <p class="code-line">${fund.code} · 数据来源 ${sourceTag}</p>
      </div>
      <span class="status-badge ${item.estimateTone}">${loadState.loading ? "刷新中" : sourceTag}</span>
    </div>
    <div class="drawer-grid">
      <div class="focus-stat"><span>官方净值</span><strong>${estimate.latestNav.toFixed(4)}</strong></div>
      <div class="focus-stat"><span>净值日期</span><strong>${estimate.latestNavDate || "--"}</strong></div>
      <div class="focus-stat"><span>估算净值</span><strong>${estimate.estimatedNav.toFixed(4)}</strong></div>
      <div class="focus-stat"><span>估算时间</span><strong>${estimate.estimateTime || "--"}</strong></div>
      <div class="focus-stat"><span>估算涨跌额</span><strong class="${toClassByProfit(estimate.estimatedChangeAmount)}">${estimate.estimatedChangeAmount.toFixed(4)}</strong></div>
      <div class="focus-stat"><span>估算涨跌幅</span><strong class="${toClassByProfit(estimate.estimatedChangeRate)}">${formatPercent(estimate.estimatedChangeRate)}</strong></div>
    </div>
    <div class="drawer-section">
      <h3>持仓收益</h3>
      <div class="drawer-grid">
        <div class="focus-stat"><span>持有份额</span><strong>${position.shares > 0 ? position.shares.toFixed(2) : "--"}</strong></div>
        <div class="focus-stat"><span>成本净值</span><strong>${position.shares > 0 ? position.costNav.toFixed(4) : "--"}</strong></div>
        <div class="focus-stat"><span>投入成本</span><strong>${formatCurrency(costAmount)}</strong></div>
        <div class="focus-stat"><span>当前市值</span><strong>${formatCurrency(marketValue)}</strong></div>
        <div class="focus-stat"><span>今日收益</span><strong class="${toClassByProfit(todayProfit)}">${formatCurrency(todayProfit)}</strong></div>
        <div class="focus-stat"><span>累计盈亏</span><strong class="${toClassByProfit(totalProfit)}">${formatCurrency(totalProfit)}</strong></div>
        <div class="focus-stat"><span>收益率</span><strong class="${toClassByProfit(totalProfitRate)}">${position.shares > 0 ? formatPercent(totalProfitRate) : "--"}</strong></div>
      </div>
    </div>
    <div class="drawer-section">
      <h3>历史净值</h3>
      <div class="history-card">
        <div class="history-head">
          <span>最近 ${navSeries.length || 0} 条单位净值</span>
          <strong>${historyState.loading ? "加载中" : historyState.error ? "历史数据异常，显示缓存或空结果" : "真实历史净值"}</strong>
        </div>
        ${
          navSeries.length
            ? `
              <div class="history-chart">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="history-svg">
                  <polyline points="${trendLine}" class="history-line"></polyline>
                </svg>
              </div>
              <div class="api-grid">${recentNavItems}</div>
            `
            : `<div class="empty-state">暂无历史净值数据。</div>`
        }
      </div>
    </div>
    <div class="drawer-section">
      <h3>接口字段</h3>
      <div class="api-grid">
        <div class="api-item"><span>接口基金名</span><strong>${raw.name || "--"}</strong></div>
        <div class="api-item"><span>接口代码</span><strong>${raw.fundcode || fund.code}</strong></div>
        <div class="api-item"><span>单位净值</span><strong>${raw.dwjz || "--"}</strong></div>
        <div class="api-item"><span>估算净值</span><strong>${raw.gsz || "--"}</strong></div>
        <div class="api-item"><span>估算涨跌幅</span><strong>${raw.gszzl || "--"}</strong></div>
        <div class="api-item"><span>估值时间</span><strong>${raw.gztime || estimate.estimateTime || "--"}</strong></div>
        <div class="api-item"><span>历史净值条数</span><strong>${navSeries.length || accSeries.length || "--"}</strong></div>
      </div>
    </div>
  `;

  elements.drawer.classList.add("drawer-open");
}

export function renderSearchResults(onAddFund) {
  const keyword = elements.searchInput.value.trim().toLowerCase();
  const list = keyword ? searchResults : fundCatalog.slice(0, 12);

  elements.searchResults.innerHTML = "";

  if (keyword && searchLoading) {
    elements.searchResults.innerHTML = `<div class="empty-state">正在搜索 ${keyword}，稍等一下就会出结果。</div>`;
    return;
  }

  if (!list.length) {
    if (/^\d{6}$/.test(keyword)) {
      elements.searchResults.innerHTML = `
        <div class="search-item search-item-direct">
          <div>
            <h3>直接添加基金代码 ${keyword}</h3>
            <p class="code-line">${searchError || "如果这只基金能查到估值，系统会自动补全名称并加入自选。"}</p>
          </div>
          <button type="button" data-code="${keyword}">按代码添加</button>
        </div>
      `;
      elements.searchResults.querySelector("button")?.addEventListener("click", () => onAddFund(keyword));
      return;
    }

    elements.searchResults.innerHTML = `<div class="empty-state">${searchError || "没有找到匹配的基金，请尝试其他代码或名称。"}</div>`;
    return;
  }

  if (searchError) {
    const tip = document.createElement("div");
    tip.className = "empty-state";
    tip.textContent = searchError;
    elements.searchResults.appendChild(tip);
  }

  list.slice(0, 12).forEach((fund) => {
    const estimate = getEstimateInfo(fund.code, fund);
    const node = elements.searchResultTemplate.content.firstElementChild.cloneNode(true);
    node.querySelector("h3").textContent = fund.name;
    node.querySelector(".code-line").textContent = `${fund.code} · ${fund.type || "未知类型"}`;
    node.querySelector(".search-metrics").innerHTML = `
      <div class="metric-item">
        <span class="metric-label">官方净值</span>
        <span class="metric-value">${safeNumber(estimate.latestNav, safeNumber(fund.latestNav)).toFixed(4)}</span>
      </div>
      <div class="metric-item">
        <span class="metric-label">估算涨跌</span>
        <span class="metric-value ${toClassByProfit(estimate.estimatedChangeRate)}">${formatPercent(safeNumber(estimate.estimatedChangeRate))}</span>
      </div>
    `;

    const addButton = node.querySelector("button");
    const alreadyInList = state.watchlistCodes.includes(fund.code);
    addButton.textContent = alreadyInList ? "已加入自选" : "加入自选";
    addButton.disabled = alreadyInList;
    addButton.addEventListener("click", () => onAddFund(fund.code));

    elements.searchResults.appendChild(node);
  });
}

export function renderPositionForm() {
  const options = state.watchlistCodes
    .map((code) => {
      const fund = getFundByCode(code);
      return fund ? `<option value="${fund.code}">${fund.name} (${fund.code})</option>` : "";
    })
    .join("");

  elements.positionFundSelect.innerHTML = options || `<option value="">请先添加基金</option>`;
  elements.positionFundSelect.disabled = !state.watchlistCodes.length;

  if (!state.selectedFundCode && state.watchlistCodes.length) {
    state.selectedFundCode = state.watchlistCodes[0];
  }

  elements.positionFundSelect.value = state.selectedFundCode || "";

  const position = state.positions[state.selectedFundCode] || { shares: 0, costNav: 0 };
  elements.positionShares.value = position.shares ? String(position.shares) : "";
  elements.positionCostNav.value = position.costNav ? String(position.costNav) : "";

  [elements.positionShares, elements.positionCostNav].forEach((input) => {
    input.disabled = !state.watchlistCodes.length;
  });
  elements.positionForm.querySelector("button").disabled = !state.watchlistCodes.length;
}

export function renderWatchlist(handlers) {
  elements.watchlistGrid.innerHTML = "";
  let items = state.watchlistCodes.map(computeFundView).filter(Boolean);

  if (state.holdingOnly) {
    items = items.filter((item) => item.position.shares > 0);
  }

  const sorters = {
    todayProfit: (a, b) => b.todayProfit - a.todayProfit,
    totalProfit: (a, b) => b.totalProfit - a.totalProfit,
    estimatedChangeRate: (a, b) => b.estimate.estimatedChangeRate - a.estimate.estimatedChangeRate,
    marketValue: (a, b) => b.marketValue - a.marketValue,
  };

  if (sorters[state.sortBy]) {
    items = [...items].sort(sorters[state.sortBy]);
  }

  elements.watchlistEmpty.style.display = items.length ? "none" : "block";
  if (!items.length) {
    elements.watchlistEmpty.textContent = state.holdingOnly
      ? "当前没有已录入持仓的基金，先在左侧补充份额和成本净值。"
      : "还没有添加基金，先在左侧搜索一只基金。";
  }

  items.forEach((item) => {
    const { fund, estimate, position, marketValue, todayProfit, totalProfit, totalProfitRate, loadState } = item;
    const node = elements.fundCardTemplate.content.firstElementChild.cloneNode(true);
    const isSelected = state.selectedFundCode === fund.code;

    node.querySelector(".fund-type").textContent = fund.type || "未知类型";
    node.querySelector("h3").textContent = estimate.name || fund.name;
    node.querySelector(".code-line").textContent =
      position.shares > 0
        ? `${fund.code} · 持有 ${position.shares.toFixed(2)} 份 · 成本 ${position.costNav.toFixed(4)}`
        : `${fund.code} · 还未录入持仓`;
    node.querySelector(".fund-metrics").innerHTML = `
      <div class="metric-item">
        <span class="metric-label">估算净值</span>
        <span class="metric-value">${estimate.estimatedNav.toFixed(4)}</span>
      </div>
      <div class="metric-item">
        <span class="metric-label">估算涨跌幅</span>
        <span class="metric-value ${toClassByProfit(estimate.estimatedChangeRate)}">${formatPercent(estimate.estimatedChangeRate)}</span>
      </div>
      <div class="metric-item">
        <span class="metric-label">今日收益</span>
        <span class="metric-value ${toClassByProfit(todayProfit)}">${formatCurrency(todayProfit)}</span>
      </div>
      <div class="metric-item">
        <span class="metric-label">累计盈亏</span>
        <span class="metric-value ${toClassByProfit(totalProfit)}">${formatCurrency(totalProfit)}</span>
      </div>
      <div class="metric-item">
        <span class="metric-label">收益率</span>
        <span class="metric-value ${toClassByProfit(totalProfitRate)}">${position.shares > 0 ? formatPercent(totalProfitRate) : "--"}</span>
      </div>
      <div class="metric-item">
        <span class="metric-label">数据状态</span>
        <span class="metric-value ${loadState.error ? "" : "positive"}">${loadState.loading ? "刷新中" : loadState.error ? "兜底" : "真实"}</span>
      </div>
      <div class="metric-item">
        <span class="metric-label">当前市值</span>
        <span class="metric-value">${formatCurrency(marketValue)}</span>
      </div>
    `;

    if (isSelected) {
      node.classList.add("fund-card-active");
    }

    node.querySelector(".detail-btn").addEventListener("click", (event) => {
      event.stopPropagation();
      handlers.onOpenDetail(fund.code);
    });

    node.querySelector(".remove-btn").addEventListener("click", () => {
      handlers.onRemoveFund(fund.code);
    });

    node.addEventListener("click", (event) => {
      if (event.target.closest(".remove-btn") || event.target.closest(".detail-btn")) return;
      handlers.onSelectFund(fund.code);
    });

    elements.watchlistGrid.appendChild(node);
  });
}

export function renderAll(handlers) {
  renderHeader();
  renderGoldWidget();
  renderAuthPanel();
  renderDataStatusBanner();
  renderBoardSummary();
  renderFocusFundDetail();
  renderFundNews();
  renderSearchResults(handlers.onAddFund);
  renderPositionForm();
  renderWatchToolbar();
  renderWatchlist(handlers);
  renderDrawer();
}
