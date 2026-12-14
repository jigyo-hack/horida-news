#!/usr/bin/env node
/**
 * ホリダニュース「本日の一押し」静的ページ生成（2026-12-13）
 *
 * GitHub Actions（snapshot.yml）がGAS公開JSONを取得した後に実行する。
 * data-top.json 内の ichioshi 情報から、Google Discover向けの
 * 個別URLページを生成する:
 *   - ichioshi.html（当日分。常に最新の一押し）
 *   - ichioshi-YYYY-MM-DD.html（その日のアーカイブ）
 *
 * ichioshi 情報が無い・壊れている場合は何も生成せず正常終了する
 * （既存ページは消さない）。
 *
 * 画像は固定の1枚 ichioshi-hero-face.jpg（1600x533、リポジトリ直下）。
 * 使い方: node gen-ichioshi.js [data-top.json] [出力先ディレクトリ]
 */
'use strict';
const fs = require('fs');
const path = require('path');

const SITE_BASE = 'https://jigyo-hack.github.io/horida-news/';
const HERO_IMAGE = SITE_BASE + 'ichioshi-hero-face.jpg';
const GA_ID = 'G-CBS10N8SET';

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function isHttpUrl(u) {
  return /^https?:\/\/[^\s"'<>]+$/.test(String(u || ''));
}

function formatDateJa(dateStr) {
  const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return Number(m[1]) + '年' + Number(m[2]) + '月' + Number(m[3]) + '日';
}

/** レビュー本文を段落HTMLにする（空行区切り。改行だけの段落は<br>でつなぐ） */
function reviewHtml(review) {
  return String(review || '')
    .split(/\n{2,}/)
    .map(function (para) { return para.trim(); })
    .filter(function (para) { return para !== ''; })
    .map(function (para) {
      return '<p>' + para.split('\n').map(esc).join('<br>') + '</p>';
    })
    .join('\n      ');
}

/** og:description 用にレビュー冒頭を切り取る */
function descriptionOf(review) {
  const flat = String(review || '').replace(/\s+/g, ' ').trim();
  const chars = Array.from(flat);
  if (chars.length <= 110) return flat;
  return chars.slice(0, 110).join('') + '…';
}

function buildPage(ichioshi, canonicalPath) {
  const dateJa = formatDateJa(ichioshi.date);
  const title = String(ichioshi.title || '');
  const author = String(ichioshi.author || '');
  const channel = String(ichioshi.channel || '');
  const pageTitle = '本日の一押し｜' + title + '｜ホリダニュース';
  const description = descriptionOf(ichioshi.review);
  const canonical = SITE_BASE + canonicalPath;

  const metaParts = [];
  if (author) metaParts.push('書き手：' + esc(author));
  if (channel) metaParts.push(esc(channel));
  if (dateJa) metaParts.push(dateJa + 'の一押し');

  const otherTitles = (Array.isArray(ichioshi.other_titles) ? ichioshi.other_titles : [])
    .map(function (t) { return String(t || '').trim(); })
    .filter(function (t) { return t !== ''; })
    .slice(0, 3);
  const otherBlock = otherTitles.length > 0 ? `
    <section class="other-works">
      <h2>この書き手の、ほかの作品</h2>
      <ul>
${otherTitles.map(function (t) { return '        <li>『' + esc(t) + '』</li>'; }).join('\n')}
      </ul>
      <p class="other-note">タイトルだけの紹介だ。気になったら元記事から辿ってほしい。</p>
    </section>` : '';

  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(pageTitle)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="max-image-preview:large">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="ホリダニュース">
<meta property="og:title" content="${esc(pageTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(HERO_IMAGE)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(pageTitle)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(HERO_IMAGE)}">
<meta property="article:published_time" content="${esc(String(ichioshi.date || ''))}T00:00:00+09:00">
<meta property="article:modified_time" content="${esc(String(ichioshi.date || ''))}T00:00:00+09:00">
<script type="application/ld+json">
${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: pageTitle,
    description: description,
    image: [HERO_IMAGE],
    datePublished: String(ichioshi.date || '') + 'T00:00:00+09:00',
    dateModified: String(ichioshi.date || '') + 'T00:00:00+09:00',
    author: { '@type': 'Person', name: 'ホリダ スタロウ' },
    publisher: { '@type': 'Organization', name: 'ホリダニュース' },
    mainEntityOfPage: canonical
  }).replace(/</g, '\\u003c')}
</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', '${GA_ID}');
</script>
<style>
  :root{
    --ink:#1a1a1a;
    --navy:#14213d;
    --gold:#d99a25;
    --red:#c1272d;
    --line:#e6e6e6;
  }
  *{box-sizing:border-box}
  body{
    margin:0;
    color:var(--ink);
    background:#dfe3e8;
    font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif;
    line-height:1.55;
    -webkit-tap-highlight-color:transparent;
  }
  .app{
    width:min(100%,760px);
    min-height:100vh;
    margin:0 auto;
    background:#fff;
    box-shadow:0 0 24px rgba(0,0,0,.14);
  }
  header.masthead{
    padding:8px 16px 10px;
    background:#fffdf6;
    border-bottom:4px double var(--navy);
    text-align:center;
  }
  .masthead-top{
    display:flex;
    justify-content:space-between;
    align-items:center;
    gap:12px;
    padding-bottom:6px;
    border-bottom:1px solid #d8cfb8;
    color:#5a5142;
    font-size:11.5px;
    font-weight:700;
    letter-spacing:.06em;
  }
  .masthead-title{
    display:flex;
    align-items:center;
    justify-content:center;
    gap:12px;
    margin-top:10px;
  }
  .logo-mark{
    position:relative;
    flex:0 0 40px;
    width:40px;height:40px;
    display:grid;place-items:center;
    border-radius:9px;
    background:var(--navy);
    color:#fff;
    font-family:"Hiragino Mincho ProN","Yu Mincho",serif;
    font-size:23px;
    font-weight:900;
    text-decoration:none;
  }
  .logo-mark::after{
    content:"★";
    position:absolute;
    top:-7px;right:-5px;
    color:var(--gold);
    font-size:16px;
    text-shadow:0 1px 0 #fff;
  }
  .site-name{
    margin:0;
    font-family:"Hiragino Mincho ProN","Yu Mincho",serif;
    font-size:31px;
    font-weight:900;
    line-height:1.2;
    letter-spacing:.14em;
  }
  .site-name a{color:inherit;text-decoration:none}
  .tagline{margin:5px 0 0;color:#5a5142;font-size:12px;font-weight:650;letter-spacing:.08em}
  main{padding:18px 20px 28px}
  .ichioshi-badge{
    display:inline-block;
    padding:6px 16px;
    border-radius:999px;
    background:var(--red);
    color:#fff;
    font-size:15px;
    font-weight:850;
    letter-spacing:.08em;
    box-shadow:0 2px 7px rgba(193,39,45,.35);
  }
  h1{
    margin:14px 0 0;
    font-family:"Hiragino Mincho ProN","Yu Mincho",serif;
    font-size:26px;
    font-weight:900;
    line-height:1.45;
  }
  .meta{margin:10px 0 0;color:#5a5142;font-size:13.5px;font-weight:650}
  figure.hero{margin:18px 0 0}
  figure.hero img{width:100%;height:auto;display:block;border-radius:12px}
  figure.hero figcaption{margin-top:8px;color:#5a5142;font-size:12.5px;text-align:center}
  .review{margin-top:20px}
  .review h2{
    margin:0 0 10px;
    font-size:17px;
    font-weight:850;
    color:var(--navy);
  }
  .review p{margin:0 0 14px;font-size:16px;line-height:1.9}
  .signature{margin-top:4px;color:#5a5142;font-size:14px;font-weight:750;text-align:right}
  .editor-face{display:flex;align-items:center;gap:12px;margin:0 0 12px}
  .editor-face img{width:72px;height:72px;object-fit:contain}
  .editor-face .who{font-size:14px;font-weight:850;color:var(--navy);line-height:1.5}
  .editor-face .who small{display:block;font-size:12px;font-weight:700;color:#5a5142}
  .other-works{
    margin-top:24px;
    padding:16px 18px;
    border:1px solid #d8cfb8;
    border-radius:12px;
    background:#fffdf6;
  }
  .other-works h2{margin:0 0 10px;font-size:16px;font-weight:850;color:var(--navy)}
  .other-works ul{margin:0;padding-left:1.2em}
  .other-works li{margin:0 0 6px;font-size:15.5px;line-height:1.7}
  .other-note{margin:10px 0 0;color:#5a5142;font-size:12.5px}
  .read-btn{
    display:block;
    margin-top:26px;
    padding:16px;
    border-radius:999px;
    background:var(--red);
    color:#fff;
    font-size:17px;
    font-weight:850;
    text-align:center;
    text-decoration:none;
    box-shadow:0 3px 10px rgba(193,39,45,.35);
  }
  .back-link{
    display:block;
    margin-top:18px;
    color:var(--navy);
    font-size:14.5px;
    font-weight:750;
    text-align:center;
  }
  footer{
    padding:16px 20px 24px;
    border-top:1px solid var(--line);
    color:#5a5142;
    font-size:12.5px;
    line-height:1.7;
    text-align:center;
  }
</style>
</head>
<body>
<div class="app">
  <header class="masthead">
    <div class="masthead-top">
      <span>${esc(dateJa)}</span>
      <span>AI編集長 ホリダ スタロウ</span>
    </div>
    <div class="masthead-title">
      <a class="logo-mark" href="./" aria-label="ホリダニュースの棚へ">ホ</a>
      <p class="site-name"><a href="./">ホリダニュース</a></p>
    </div>
    <p class="tagline">埋もれた記事を掘り出すAI編集長の棚</p>
  </header>
  <main>
    <span class="ichioshi-badge">本日の一押し</span>
    <h1>${esc(title)}</h1>
    <p class="meta">${metaParts.join('　')}</p>
    <figure class="hero">
      <img src="ichioshi-hero-face.jpg" alt="本日の一押しに選ばれた書き手へ贈る、祝福の花束と金のリボン" width="1600" height="533">
      <figcaption>本日の一押しに選ばれた書き手への、祝福の花束。</figcaption>
    </figure>
    <section class="review">
      <div class="editor-face">
        <img src="face-kandou-cut.webp" alt="AI編集長ホリダ スタロウ" width="72" height="72">
        <p class="who">ホリダ スタロウ<small>AI編集長・無名の書き手を掘り出す</small></p>
      </div>
      <h2>スタロウの熱血レビュー</h2>
      ${reviewHtml(ichioshi.review)}
      <p class="signature">ホリダ スタロウ（AI編集長）</p>
    </section>${otherBlock}
    <a class="read-btn" href="${esc(ichioshi.url)}" rel="noopener">元記事を読む</a>
    <a class="back-link" href="./">← 棚に戻る</a>
  </main>
  <footer>
    ホリダニュースは、AI編集長ホリダ スタロウがnoteなどで埋もれた面白い記事を掘り出して紹介する棚だ。<br>
    無名でも、面白ければ拾います。
  </footer>
</div>
</body>
</html>
`;
}

function main(argv) {
  const dataPath = argv[2] || 'data-top.json';
  const outDir = argv[3] || '.';
  let data;
  try {
    data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  } catch (err) {
    console.log('ichioshi: データを読めないため生成をスキップしました: ' + err.message);
    return 0;
  }
  const ichioshi = data && data.ichioshi;
  if (!ichioshi || typeof ichioshi !== 'object') {
    console.log('ichioshi: 一押し情報が無いため生成をスキップしました（既存ページはそのまま）。');
    return 0;
  }
  const date = String(ichioshi.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !String(ichioshi.title || '').trim() ||
      !String(ichioshi.review || '').trim() ||
      !isHttpUrl(ichioshi.url)) {
    console.log('ichioshi: 一押し情報が不完全なため生成をスキップしました（既存ページはそのまま）。');
    return 0;
  }
  const archiveName = 'ichioshi-' + date + '.html';
  fs.writeFileSync(path.join(outDir, 'ichioshi.html'), buildPage(ichioshi, 'ichioshi.html'));
  fs.writeFileSync(path.join(outDir, archiveName), buildPage(ichioshi, archiveName));
  // サイトマップを更新日付きで書き直し、Googleに「今日更新された」と伝える
  const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    '  <url>\n    <loc>https://jigyo-hack.github.io/horida-news/</loc>\n' +
    '    <lastmod>' + date + '</lastmod>\n    <changefreq>hourly</changefreq>\n    <priority>1.0</priority>\n  </url>\n' +
    '  <url>\n    <loc>https://jigyo-hack.github.io/horida-news/ichioshi.html</loc>\n' +
    '    <lastmod>' + date + '</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.9</priority>\n  </url>\n' +
    '  <url>\n    <loc>https://jigyo-hack.github.io/horida-news/' + archiveName + '</loc>\n' +
    '    <lastmod>' + date + '</lastmod>\n    <changefreq>never</changefreq>\n    <priority>0.8</priority>\n  </url>\n</urlset>\n';
  fs.writeFileSync(path.join(outDir, 'sitemap.xml'), sitemap);
  console.log('ichioshi: ichioshi.html と ' + archiveName + ' を生成しました。');
  return 0;
}

if (require.main === module) {
  process.exit(main(process.argv));
}

module.exports = { buildPage, main, esc, reviewHtml, descriptionOf, formatDateJa };
