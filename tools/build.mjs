// サイトのビルド: JSX → app.js、トップページの本文と構造化データ → index.html
// 使い方: npm install（初回のみ） → npm run build
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { transformSync } from "esbuild";
import React from "react";
import { renderToString } from "react-dom/server";

const SITE = "https://morisuku-studio.com/";
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const write = (f, s) => writeFileSync(new URL("../" + f, import.meta.url), s);

const source = ["data.js", "components.jsx", "components2.jsx", "app.jsx"].map(read).join("\n;\n");
const { code } = transformSync(source, { loader: "jsx", minify: true, format: "iife", target: "es2019", charset: "utf8" });
const mount = 'ReactDOM.hydrateRoot(document.getElementById("root"),React.createElement(window.App));\n';
const appJs = "/* 自動生成: 編集は data.js / *.jsx で行い npm run build */\n" + code + mount;
write("app.js", appJs);

// ブラウザ無しで一度描画し、検索エンジンが読める本文を作る
const win = {};
vm.runInNewContext(code, { window: win, React, console, Date, Intl });
const body = renderToString(React.createElement(win.App));

const business = {
  "@type": "LocalBusiness",
  "@id": SITE + "#studio",
  name: "もりすくスタジオ",
  alternateName: ["morisuku studio", "モリスクスタジオ"],
  description: "香川県高松市のコスプレ専用撮影スタジオ。中華・クラシックピンク・ネオン・ゲーミング・カラーペーパーの5ブースを、完全予約制で利用できます。",
  url: SITE,
  logo: SITE + "assets/Logo_square512.png",
  image: ["ogp.jpg", "hero-pink.webp", "hero-neon.webp", "hero-china.webp"].map(f => SITE + "assets/" + f),
  email: "info@morisuku-studio.com",
  address: { "@type": "PostalAddress", postalCode: "761-8084", addressRegion: "香川県", addressLocality: "高松市", streetAddress: "一宮町151-1", addressCountry: "JP" },
  openingHoursSpecification: [
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "09:00", closes: "22:30" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Saturday", "Sunday", "PublicHolidays"], opens: "09:00", closes: "19:30" },
  ],
  priceRange: "¥7,000〜",
  currenciesAccepted: "JPY",
  paymentAccepted: "現金",
  amenityFeature: ["駐車場8台", "更衣室2部屋"].map(name => ({ "@type": "LocationFeatureSpecification", name, value: true })),
  geo: { "@type": "GeoCoordinates", latitude: 34.28668, longitude: 134.03288 },
  hasMap: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("もりすくスタジオ 香川県高松市一宮町151-1"),
  foundingDate: "2026-08-01",
  maximumAttendeeCapacity: 15,
  makesOffer: [
    ["2ブース確保プラン 平日3時間（1〜4名）", 7000],
    ["2ブース確保プラン 平日6時間（1〜4名）", 12000],
    ["2ブース確保プラン 休日5時間（1〜4名）", 14000],
    ["完全貸切プラン 平日3時間（1〜8名）", 12000],
    ["完全貸切プラン 平日6時間（1〜8名）", 20000],
    ["完全貸切プラン 休日5時間（1〜8名）", 24000],
  ].map(([name, price]) => ({ "@type": "Offer", name, price, priceCurrency: "JPY", url: SITE + "#pricing" })),
  sameAs: ["https://x.com/morisuku_studio", "https://www.instagram.com/morisuku_studio/", "https://page.line.me/915fqrhh"],
};

// FAQ と構造化データの金額が、料金表（index）か貸出機材の表（guide）と違っていたら止める
const priceTables = body + read("guide.html");
const quoted = win.FAQS.flatMap(f => [...f.a.matchAll(/([\d,]+)円/g)].map(m => m[1])).concat(business.makesOffer.map(o => o.price.toLocaleString("en-US")));
const wrongPrices = [...new Set(quoted)].filter(p => !new RegExp(`¥${p}(?![\\d,])`).test(priceTables));
if (wrongPrices.length) throw new Error("料金表にない金額があります: " + wrongPrices.join(", "));
const jsonLd = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    business,
    { "@type": "WebSite", "@id": SITE + "#website", url: SITE, name: "もりすくスタジオ", alternateName: "morisuku studio", inLanguage: "ja", publisher: { "@id": SITE + "#studio" } },
    { "@type": "FAQPage", "@id": SITE + "#faqpage", mainEntity: win.FAQS.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
  ],
}).replace(/</g, "\\u003c");

const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 10);
const swap = (html, name, inner) => {
  const re = new RegExp(`(<!--${name}-->)[\\s\\S]*?(<!--/${name}-->)`);
  if (!re.test(html)) throw new Error(`index.html に ${name} の目印がありません`);
  return html.replace(re, (_, a, b) => a + inner + b);
};
let html = read("index.html");
html = swap(html, "BODY", `<div id="root">${body}</div>`);
html = swap(html, "JSONLD", `<script type="application/ld+json">${jsonLd}</script>`);
html = html.replace(/styles\.css\?v=[\w-]+/, "styles.css?v=" + hash(read("styles.css")))
           .replace(/app\.js\?v=[\w-]+/, "app.js?v=" + hash(appJs));
write("index.html", html);

// sitemap.xml: 中身が変わったページだけ更新日を今日にする
const root = fileURLToPath(new URL("..", import.meta.url));
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const lastmod = (f) => git("status", "--porcelain", "--", f) ? today : git("log", "-1", "--format=%cs", "--", f);
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${["index.html", "guide.html", "terms.html", "privacy.html", "tokutei.html"].map(f =>
  `  <url><loc>${SITE}${f === "index.html" ? "" : f}</loc><lastmod>${lastmod(f)}</lastmod></url>`).join("\n")}
</urlset>
`);
console.log(`app.js ${(appJs.length / 1024).toFixed(0)}KB / 本文 ${(body.length / 1024).toFixed(0)}KB / FAQ ${win.FAQS.length}件`);
