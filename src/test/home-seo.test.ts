import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { translations } from "@/i18n/translations";

// ホームのタイトル・説明文と、検索結果・共有したときの表示。

const root = path.resolve(__dirname, "../..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf-8");
const indexHtml = () => read("index.html");
const BASE = "https://kyoto-salute.com";

describe("検索結果に出るタイトル・説明文", () => {
  // 2026-10-31 に「中京区」がタイトルから消えたことがある。地名（京都市中京区・御所南・丸太町駅）が欠けないように見張る
  it("ホーム：タイトルは「京都市中京区のパーソナルジム Salute御所南」で始まり、丸太町駅も入る", () => {
    const { title } = translations.ja.meta;
    expect(title.startsWith("京都市中京区のパーソナルジム Salute御所南")).toBe(true);
    expect(title).toContain("丸太町駅");
  });

  it("ホーム：タイトルは、スマホの検索結果で途中で切れない長さ（全角30文字分まで）", () => {
    const width = [...translations.ja.meta.title].reduce((w, c) => w + (c.charCodeAt(0) < 0x100 ? 0.5 : 1), 0);
    expect(width).toBeLessThanOrEqual(30);
  });

  it("ホーム：説明文に、場所・指導の内容・料金があり、効果を約束する言い方がない", () => {
    const { description } = translations.ja.meta;
    const trialFee = translations.ja.cta.paragraphs[0].match(/体験料は(¥[\d,]+)/)![1];
    for (const s of ["御所南・中京区", "完全個室", "丸太町駅徒歩8分", "栄養士トレーナー", "ダイエット", "ボディメイク", `体験${trialFee}`]) {
      expect(description).toContain(s);
    }
    // 1回あたりの金額が料金表と合っているかは、pricing-consistency.test.ts が見ている
    expect(description).toMatch(/1回¥[\d,]+〜/);
    expect(description).not.toMatch(/改善|治|痩せ|矯正/);
  });

  it("ホーム：index.html の title・og:title・twitter:title が、日本語の meta.title と同じ", () => {
    const titles = [
      ...indexHtml().matchAll(/<title>([^<]*)<\/title>|(?:property="og:title"|name="twitter:title") content="([^"]*)"/g),
    ].map((m) => m[1] ?? m[2]);
    expect(titles).toHaveLength(3);
    for (const t of titles) expect(t).toBe(translations.ja.meta.title);
  });

  it("index.html：Lovable が足した重複タグ（og・twitter の2つ目と、プレビュー画面の画像）がない", () => {
    const html = indexHtml();
    for (const key of ['property="og:title"', 'property="og:description"', 'property="og:image"', 'name="twitter:title"', 'name="twitter:description"', 'name="twitter:image"']) {
      expect(html.split(key).length - 1, key).toBe(1);
    }
    expect(html).not.toContain("r2.dev");
    // 説明文は各ページの Helmet が置き換える（2つ並ばないように data-rh を付ける）
    expect(html).toMatch(/<meta name="description" content="[^"]*" data-rh="true">/);
  });

  it("index.html：画面の入れ物と、プログラムの読み込みがある（なくなると、画面が真っ白になる）", () => {
    expect(indexHtml()).toContain('<div id="root"></div>');
    expect(indexHtml()).toContain('<script type="module" src="/src/main.tsx"></script>');
  });

  // ブログの最新記事の日付だけを使っていたので、ホームの内容を変えても更新日が古いままだった
  it.each(["/", "/en", "/zh", "/zh-tw", "/ko", "/blog"])("サイトマップ：%s の更新日は、内容を変えた日（2026-12-31）より前にならない", (page) => {
    const lastmod = read("public/sitemap.xml").split(`<loc>${BASE}${page}</loc>`)[1]?.match(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/)?.[1];
    expect(lastmod, `サイトマップに ${page} がない`).toBeDefined();
    expect(lastmod! >= "2026-12-31", `${page} の更新日が ${lastmod}`).toBe(true);
  });

  it("利用規約・プライバシーポリシー・特商法：説明文を Helmet で出している（index.html の説明文を書き換えない）", () => {
    for (const file of ["src/pages/Terms.tsx", "src/pages/PrivacyPolicy.tsx", "src/pages/Tokusho.tsx"]) {
      const src = read(file);
      expect(src, file).toMatch(/<Helmet>[\s\S]*<meta name="description" content="[^"]+" \/>[\s\S]*<\/Helmet>/);
      expect(src, file).not.toContain("querySelector('meta[name=\"description\"]')");
    }
  });
});
