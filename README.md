# FundPulse 基金脉搏

一个轻量的基金自选与实时估值工具，支持持仓录入、收益查看、账号同步、黄金快看和基金相关新闻，适合个人或小范围自用。

## 项目简介

FundPulse 是一个基于 `Cloudflare Pages + Functions + D1` 的小型基金工具站。

它的目标很直接：

- 录入自己的基金和持仓
- 快速看实时估值、今日收益、累计盈亏
- 登录后自动同步自选和持仓
- 顺手看当前基金相关新闻
- 在首页额外查看黄金行情

## 当前功能

- 基金搜索与添加自选
- 实时基金估值
- 持仓份额与成本净值录入
- 今日收益、累计盈亏、当前市值汇总
- 登录、注册、退出
- D1 云端同步组合
- 基金详情抽屉与历史净值
- 基金相关新闻专栏
- 黄金快看
  - 伦敦金
  - 上海 Au99.99

## 技术栈

- 前端：原生 HTML / CSS / JavaScript 模块
- 部署：Cloudflare Pages
- 接口层：Cloudflare Functions
- 数据库：Cloudflare D1
- 缓存：Cloudflare 默认缓存

## 项目结构

- `index.html`
- `styles.css`
- `src/main.js`
- `src/render.js`
- `src/services.js`
- `src/store.js`
- `src/api.js`
- `src/config.js`
- `src/utils.js`
- `functions/api/_shared.js`
- `functions/api/funds/search.js`
- `functions/api/funds/estimate.js`
- `functions/api/funds/history.js`
- `functions/api/funds/news.js`
- `functions/api/market/gold.js`
- `schema.sql`
- `wrangler.toml`

## 本地开发

不要直接双击 `index.html` 打开，推荐使用 Cloudflare 本地开发方式：

```bash
wrangler pages dev . --config wrangler.local.toml
```

如果本机还没安装 Wrangler：

```bash
npm install -g wrangler
```

## Cloudflare 初始化

### 1. 登录 Cloudflare

```bash
wrangler login
```

### 2. 创建 D1 数据库

```bash
wrangler d1 create your-d1-database-name
```

公开仓库里的 [wrangler.toml](/Users/liuqy/Documents/基金web/wrangler.toml) 建议只保留模板配置。  
你自己的真实配置建议写到本地的 `wrangler.local.toml`，不要提交到 GitHub。

可以直接复制一份：

```bash
cp wrangler.toml wrangler.local.toml
```

然后把返回的真实 `database_id` 填进 `wrangler.local.toml`。

### 3. 初始化表结构

```bash
wrangler d1 execute your-d1-database-name --file=./schema.sql
```

### 4. 本地预览

```bash
wrangler pages dev . --config wrangler.local.toml
```

## 部署

部署到 Cloudflare Pages：

```bash
wrangler pages deploy . --config wrangler.local.toml --project-name your-pages-project-name --commit-dirty=true
```

如果使用 Pages 控制台接 Git 仓库：

- Framework preset: `None`
- Build command: 留空
- Build output directory: `.`

然后在 Pages 项目里绑定 D1：

- Binding type: `D1 database`
- Variable name: `DB`
- Database: `your-d1-database-name`

## 主要接口

基金接口：

- `GET /api/funds/search?keyword=白酒`
- `GET /api/funds/estimate?code=161725`
- `GET /api/funds/history?code=161725`
- `GET /api/funds/news?code=161725`

黄金接口：

- `GET /api/market/gold`

账户接口：

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/user/portfolio`
- `PUT /api/user/portfolio`

## 数据说明

- 基金搜索、估值、历史净值、新闻数据走 Functions 代理
- 用户账号、会话、组合数据存储在 D1
- 页面保留兜底逻辑，第三方接口异常时不会整页不可用
- 黄金模块当前展示：
  - 伦敦金：第三方国际盘参考价
  - 上海 Au99.99：上海黄金交易所延时行情

## 适用场景

- 自己日常看基金估值
- 小范围内部使用
- 作为 Cloudflare Pages + Functions + D1 的轻量示例项目

## 说明

本项目内容仅供参考，不构成投资建议。基金估值和黄金行情均可能与最终成交或官方结算数据存在差异。
