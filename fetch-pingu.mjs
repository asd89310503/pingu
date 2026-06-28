// fetch-pingu.mjs
// 快照 build 腳本：讀「Pingu 管理」Notion 資料庫 → 下載圖片 → 產生 data.json
//
// 用法：
//   1. 在本資料夾建立 .env（已被 .gitignore 排除），內容：
//        NOTION_TOKEN_B=ntn_xxxxxxxx
//   2. 執行： node fetch-pingu.mjs
//
// 安全：金鑰只在本機 .env / 環境變數，永不寫進 repo。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATABASE_ID = "37dfb280ccbe806baf94c23e7efb293c"; // Pingu 管理
const NOTION_VERSION = "2022-06-28";
const IMAGES_DIR = path.join(__dirname, "images");
const DATA_FILE = path.join(__dirname, "data.json");

// --- 讀 .env（極簡 parser，無外部相依） ---
function loadEnv() {
  const envPath = path.join(__dirname, ".env");
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}
loadEnv();

const TOKEN = process.env.NOTION_TOKEN_B;
if (!TOKEN) {
  console.error("❌ 找不到 NOTION_TOKEN_B。請在 .env 設定，或用環境變數提供。");
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${TOKEN}`,
  "Notion-Version": NOTION_VERSION,
  "Content-Type": "application/json",
};

// --- 取得所有 Pingu（含分頁） ---
async function queryAllPingus() {
  const results = [];
  let cursor = undefined;
  do {
    const res = await fetch(`https://api.notion.com/v1/databases/${DATABASE_ID}/query`, {
      method: "POST",
      headers,
      body: JSON.stringify({ page_size: 100, start_cursor: cursor }),
    });
    if (!res.ok) {
      throw new Error(`Notion 查詢失敗 HTTP ${res.status}: ${await res.text()}`);
    }
    const json = await res.json();
    results.push(...json.results);
    cursor = json.has_more ? json.next_cursor : undefined;
  } while (cursor);
  return results;
}

// --- 屬性萃取小工具 ---
const getTitle = (p) => (p?.title || []).map((t) => t.plain_text).join("").trim();
const getRichText = (p) => (p?.rich_text || []).map((t) => t.plain_text).join("").trim();
// 取 rich_text 上的第一個超連結（Notion 把連結放在 href 或 text.link.url）
const getRichTextLink = (p) => {
  for (const t of p?.rich_text || []) {
    const url = t.href || t.text?.link?.url;
    if (url) return url;
  }
  return null;
};
const getNumber = (p) => (typeof p?.number === "number" ? p.number : null);
const getSelect = (p) => p?.select?.name || null;
const getFirstFileUrl = (p) => {
  const f = (p?.files || [])[0];
  if (!f) return null;
  return (f.file || f.external)?.url || null;
};

// --- 壓縮圖片（用 macOS 內建 sips；其他平台會自動略過） ---
const MAX_EDGE = 1400; // 最長邊縮到 1400px
const JPG_QUALITY = 72;
let sipsWarned = false;
function compressImage(filepath, ext, beforeBytes) {
  try {
    const args = ["-Z", String(MAX_EDGE)];
    if (ext === "jpg" || ext === "jpeg") args.push("-s", "formatOptions", String(JPG_QUALITY));
    execFileSync("sips", [...args, filepath], { stdio: "ignore" });
    const after = fs.statSync(filepath).size;
    const kb = (n) => Math.round(n / 1024);
    console.log(`    ↳ 壓縮：${kb(beforeBytes)}KB → ${kb(after)}KB`);
  } catch (e) {
    if (!sipsWarned) {
      console.warn("  ⚠️ 找不到 sips（非 macOS？）→ 圖片不壓縮，照原圖使用。");
      sipsWarned = true;
    }
  }
}

// --- 下載圖片到本機 ---
async function downloadImage(url, id) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = res.headers.get("content-type") || "";
    let ext = "jpg";
    if (ct.includes("png")) ext = "png";
    else if (ct.includes("webp")) ext = "webp";
    else if (ct.includes("gif")) ext = "gif";
    else {
      const m = new URL(url).pathname.match(/\.(png|jpe?g|webp|gif)$/i);
      if (m) ext = m[1].toLowerCase().replace("jpeg", "jpg");
    }
    const filename = `${id}.${ext}`;
    const filepath = path.join(IMAGES_DIR, filename);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(filepath, buf);
    compressImage(filepath, ext, buf.length);
    return `images/${filename}`;
  } catch (e) {
    console.warn(`  ⚠️ 圖片下載失敗（${id}）：${e.message} → 用預設圖`);
    return null;
  }
}

async function main() {
  console.log("🐧 開始抓取 Pingu 管理…");
  let pages;
  try {
    pages = await queryAllPingus();
  } catch (e) {
    console.error(`❌ ${e.message}`);
    console.error("→ 保留現有 data.json，不覆寫。");
    process.exit(1);
  }

  if (pages.length === 0) {
    console.error("❌ 資料庫 0 筆，疑似異常 → 保留現有 data.json，不覆寫。");
    process.exit(1);
  }

  if (!fs.existsSync(IMAGES_DIR)) fs.mkdirSync(IMAGES_DIR, { recursive: true });

  const pingus = [];
  let totalSpent = 0;
  for (const page of pages) {
    const props = page.properties;
    const id = page.id.replace(/-/g, "");
    const name = getTitle(props["名稱"]) || "未命名 Pingu";
    const price = getNumber(props["價錢"]);
    const purchaseInfo = getRichText(props["購買資訊"]);
    const purchaseUrl = getRichTextLink(props["購買資訊"]);
    const imageUrl = getFirstFileUrl(props["圖片"]);
    console.log(`  • ${name}`);
    const image = imageUrl ? await downloadImage(imageUrl, id) : null;
    if (typeof price === "number") totalSpent += price;
    pingus.push({ id, name, image, purchaseInfo: purchaseInfo || null, purchaseUrl: purchaseUrl || null, price });
  }

  const data = {
    generatedAt: new Date().toISOString(),
    count: pingus.length,
    totalSpent,
    pingus,
  };
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
  console.log(`✅ 完成：${pingus.length} 隻 Pingu，總花費 ${totalSpent} 元 → data.json`);
}

main();
