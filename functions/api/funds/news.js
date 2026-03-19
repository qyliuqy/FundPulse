import { buildFundNewsKeywords, error, fetchFundEstimate, fetchFundNews, handleOptions, json, withCors } from "../_shared.js";

function scoreNewsItem(item, keyword, fundName) {
  const haystack = `${item.title} ${item.summary}`.toLowerCase();
  const normalizedKeyword = String(keyword || "").toLowerCase();
  const normalizedFundName = String(fundName || "")
    .replace(/\(lof\).*/gi, "")
    .replace(/[abc]类?$/gi, "")
    .toLowerCase();

  let score = 0;
  if (normalizedKeyword && haystack.includes(normalizedKeyword)) score += 5;
  if (normalizedFundName && haystack.includes(normalizedFundName)) score += 4;

  const terms = [...new Set([normalizedKeyword, ...normalizedFundName.split(/[\s/（）()·\-]+/).filter((term) => term.length >= 2)])];
  terms.forEach((term) => {
    if (term && haystack.includes(term)) score += 1;
  });

  return score;
}

function rankNewsItems(items, keyword, fundName) {
  return [...items]
    .map((item) => ({
      ...item,
      _score: scoreNewsItem(item, keyword, fundName),
    }))
    .sort((a, b) => b._score - a._score)
    .slice(0, 5)
    .map(({ _score, ...item }) => item);
}

function buildMockNews(code, estimate) {
  const fundName = estimate.name || code;
  const baseKeywords = fundName.includes("白酒")
    ? ["白酒", "消费", "高端白酒"]
    : fundName.includes("沪港深")
      ? ["港股", "南向资金", "科技成长"]
      : fundName.includes("蓝筹")
        ? ["蓝筹", "核心资产", "机构调仓"]
        : ["基金", "板块轮动", "市场情绪"];

  return {
    fundCode: code,
    fundName,
    sourceLabel: "模拟资讯流",
    items: [
      {
        id: `${code}-1`,
        title: `${fundName}相关板块午后走强，${baseKeywords[0]}主题再度活跃`,
        summary: `这是一条模拟新闻，用来占位当前基金的资讯专栏。后面接入真实新闻源后，可以替换成真实标题、摘要和原文链接。`,
        source: "模拟资讯流",
        publishedAt: "今天 15:10",
        url: "#",
      },
      {
        id: `${code}-2`,
        title: `机构关注${baseKeywords[1]}方向，${fundName}或受情绪提振`,
        summary: `当前版本先按基金名称和主题词生成占位内容，后续可以接真实新闻搜索、行业资讯和重仓股快讯。`,
        source: "模拟资讯流",
        publishedAt: "今天 13:45",
        url: "#",
      },
      {
        id: `${code}-3`,
        title: `${baseKeywords[2]}讨论升温，${fundName}进入今日关注列表`,
        summary: `这个接口骨架已经准备好，后面只需要把这里的模拟数组替换成真实新闻抓取结果即可。`,
        source: "模拟资讯流",
        publishedAt: "今天 10:25",
        url: "#",
      },
    ],
    updatedAt: new Date().toLocaleString("zh-CN", { hour12: false }),
  };
}

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") return handleOptions();
  if (context.request.method !== "GET") return withCors(error("Method not allowed", 405));

  try {
    const { searchParams } = new URL(context.request.url);
    const code = (searchParams.get("code") || "").trim();
    if (!code) return withCors(error("Missing code", 400));

    const estimate = await fetchFundEstimate(code, context.env);
    const keywords = buildFundNewsKeywords(estimate.name || code);

    for (const keyword of keywords) {
      const items = rankNewsItems(await fetchFundNews(keyword, context.env, 8), keyword, estimate.name || code);
      if (items.length) {
        return withCors(
          json({
            ok: true,
            data: {
              fundCode: code,
              fundName: estimate.name || code,
              sourceLabel: "实时资讯",
              keyword,
              items,
              updatedAt: new Date().toLocaleString("zh-CN", { hour12: false }),
            },
          })
        );
      }
    }

    return withCors(json({ ok: true, data: buildMockNews(code, estimate) }));
  } catch (err) {
    return withCors(error(err instanceof Error ? err.message : "News failed"));
  }
}
