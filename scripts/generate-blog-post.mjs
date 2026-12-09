// Weekly blog post generator for Salute御所南.
// Generates one SEO-oriented Japanese article with the Claude API, creates a
// unique on-brand header image for it (see blog-image.mjs), inserts the post
// into src/data/blog-posts.ts, and registers it in public/sitemap.xml.
//
// Requires the ANTHROPIC_API_KEY environment variable.
// Run: node scripts/generate-blog-post.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { generateBlogImage } from "./blog-image.mjs";
import { writeSitemap } from "./generate-sitemap.mjs";
import { pilatesViolations } from "./blog-rules.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const POSTS_FILE = path.join(ROOT, "src/data/blog-posts.ts");
const ASSETS_DIR = path.join(ROOT, "src/assets/blog");

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-4-8";

const CATEGORIES = [
  "ダイエット",
  "ボディメイク",
  "女性向け",
  "健康・姿勢改善",
  "初心者向け",
  "料金・プラン",
  "エリアガイド",
  "比較・検討",
  "体験トレーニング",
  "食事アドバイス",
  "ジム選び",
  "マシンピラティス",
];

function today() {
  return new Date().toISOString().slice(0, 10);
}

function readPosts() {
  return fs.readFileSync(POSTS_FILE, "utf8");
}

function existingSlugs(src) {
  return [...src.matchAll(/slug:\s*"([^"]+)"/g)].map((m) => m[1]);
}

function existingTitles(src) {
  return [...src.matchAll(/title:\s*"([^"]+)"/g)].map((m) => m[1]);
}

// A valid JS identifier derived from the slug, used as the thumbnail import name.
function importVarName(slug) {
  return "blog_" + slug.replace(/-/g, "_");
}

// Insert a new asset import after the last existing "@/assets/blog/..." import.
function addThumbnailImport(src, importLine) {
  const re = /import\s+\w+\s+from\s+"@\/assets\/blog\/[^"]+";\n/g;
  let last = null;
  let m;
  while ((m = re.exec(src))) last = m;
  if (!last) throw new Error("No blog asset imports found in blog-posts.ts");
  const idx = last.index + last[0].length;
  return src.slice(0, idx) + importLine + src.slice(idx);
}

function buildPrompt(titles) {
  return `あなたは京都市中京区・御所南のパーソナルジム「Salute御所南」のWebマーケティング担当者です。
SEOに強く、お客様（見込み客）の役に立つ日本語のブログ記事を1本書いてください。

# ジムの基本情報（記事内で自然に織り込むこと）
- 店名：パーソナルジム Salute御所南
- 立地：地下鉄丸太町駅から徒歩8分、京阪神宮丸太町駅から徒歩8分、御所南・丸太町通り沿い
- 完全個室・完全予約制のマンツーマン指導
- トレーナーは栄養士資格を保有（食事面もサポート）
- パーソナルトレーニングに加えて、リフォーマー（専用マシン）を使ったマシンピラティスも選べる。ご入会後、月額プランの1回ごとにどちらかを選べる（追加料金なし）。マシンピラティスも1回50分（ピラティスについてはストレッチを書かない）。マシンピラティスもトレーナーとの1対1で、トレーナーがバネの強さで負荷を調整し、動きを確認しながら進める。呼吸に合わせてゆっくり動く（「バネが動きを支えてくれる」「無理なく」とは書かない。体幹や姿勢は「〜づくりを目指す」と書き、効果を約束しない）。マシンピラティスの体験もある（2026年11月25日から。体験料¥3,000（税込）、体験当日の入会で¥0。体験は1回60分でカウンセリングを含む（ご入会後のマシンピラティスは1回50分なので混同しない）。持ち物は不要で、ウェア・タオル・お水は無料で用意している（「手ぶらでOK」など、手ぶらを勧める書き方はしない）。体験料は当日払い。専用の予約ページから前日までに予約でき、LINEからも予約できる。曜日や時間帯は担当トレーナーのシフトで変わるので書かない。予約ページのURLは書かず、リンクする場合は https://kyoto-salute.com/pilates-trial を使う）
- 料金：入会金¥0、1回¥4,750〜、縛りのない月額制
- 手ぶらOK（ウェア・シューズ・タオル・お水を無料レンタル）
- 予約の変更・キャンセルは専用アプリから行う。前日23:59までに手続きすれば回数は消化されない。当日（0:00以降）の変更・キャンセルと、予約当日に来店がない場合は1回分の消化になる。当日に日程を変更した場合も、変更前の予約が消化扱いになる。例外として、同じ日の中で、予約より後ろの時間への変更は、予約の開始時刻までにアプリで手続きすれば消化されない（ブログで触れる必要はない。触れるときは「同じ日の中で、予約より後ろの時間への変更は、予約の開始時刻までにアプリで手続きすれば消化されません」という言い方だけにする）。振替の予約は空き状況に応じて先着順。ジムの都合で変更をお願いする場合は消化しない。キャンセル料（金銭）はかからない（「当日キャンセル無料」「当日でも変更できる」「いつでも変更・キャンセルできる」とは書かない）
- 営業時間：10:00〜23:00（完全予約制）。最後の予約の開始時刻は確かめていないので、「◯時からでも間に合う」「最終受付は◯時」のようには書かない
- 言葉：トレーナーは日本語で話す。海外の方とは翻訳アプリを使って、その方の言葉（英語・中国語・韓国語など）でやり取りする。LINE・InstagramのDMも翻訳して返信する。トレーナーが英語などの外国語を話せるように読める書き方はしない。「どの言語でも」「何語でも」のように書くときは、同じ文に「翻訳アプリで」と書き、アプリが対応している言葉に限る。「言葉の壁がない」「完璧に通じる」のような約束はしない。「英語対応」「多言語対応」「外国語対応」という言葉は使わない
- 体験トレーニングを実施中（体験料¥3,000。体験当日にご入会の場合は¥0、当日ご入会されない場合は¥3,000）
- 公式Instagram：https://www.instagram.com/salute_goshominami/

# 執筆ルール
- 1200〜1800文字程度の日本語。
- 本文はHTMLで記述。使用可能タグは <p> <h2> <h3> <ul> <li> <strong> <a> のみ。<html>や<body>は不要。
- 見出し<h2>を3〜5個、必要に応じて<h3>や箇条書きを使う。
- 読者の悩みに共感→解決策→Salute御所南の特徴、という流れにする。
- 誇大広告・医療効果の断定・他店の誹謗はしない。
- 最後の段落で体験トレーニングへの誘導と、Instagramへのリンク（<a href="https://www.instagram.com/salute_goshominami/" target="_blank" rel="noopener noreferrer">公式Instagram</a>）を入れる。
- カテゴリーは次から1つ選ぶ：${CATEGORIES.join(" / ")}
- slugは内容を表す英小文字とハイフンのみ（例：personal-gym-stretch-routine-kyoto）。末尾に -kyoto を付けてよい。
- metaDescriptionは110〜130文字程度。末尾に「完全個室・栄養士トレーナー・体験¥3,000（当日入会で¥0）。」のような訴求を入れる。
- カテゴリーが「マシンピラティス」の記事では、metaDescriptionの末尾を「完全個室・トレーナーと1対1・マシンピラティス体験¥3,000（当日入会で¥0）。」のようにし、「栄養士トレーナー」は付けない（マシンピラティスの担当は栄養士ではない）。最後の段落の誘導は、体験トレーニングではなくマシンピラティス体験（<a href="https://kyoto-salute.com/pilates-trial">マシンピラティス体験</a>）にする。担当トレーナーの名前や資格名は書かない。
- カテゴリーが「マシンピラティス」の記事では、次も守る。「パーソナルピラティス」「パーソナルマシンピラティス」はmetaDescriptionだけで使い、タイトル・見出し・本文では「トレーナーと1対1」と書く。「平日」「土日」「週末」「午前」「仕事帰り」のような日や時間帯も書かない。予約の変更・キャンセルに触れるときは時刻を書かず、「前日までにアプリで手続きすれば回数は消化されない」と書く。上の基本情報のうち「手ぶらOK」「営業時間」「栄養士資格」は書かず、「ウェア・タオル・お水は無料で用意している」「日時・空き状況は予約ページで確認できる」と書く。「改善」「治る」「痩せる」「矯正」「肩こり」「腰痛」「効果」「効く」「必ず」「No.1」「最安」「相場」は使わない。本文の最後の段落で、マシンピラティス体験のページ（https://kyoto-salute.com/pilates-trial）にリンクする。
- readTimeは「5分」「6分」のような表記。

# 既存記事のタイトル（テーマが重複しないようにする）
${titles.map((t) => `- ${t}`).join("\n")}

上記と重複しない新しいテーマで、JSONで出力してください。`;
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    slug: { type: "string" },
    title: { type: "string" },
    category: { type: "string", enum: CATEGORIES },
    readTime: { type: "string" },
    metaDescription: { type: "string" },
    content: { type: "string" },
  },
  required: ["slug", "title", "category", "readTime", "metaDescription", "content"],
};

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end !== -1) return JSON.parse(text.slice(start, end + 1));
    throw new Error("Could not parse JSON from model response");
  }
}

function escapeTemplate(s) {
  return s.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
}

function buildPostObject(post, thumbnailVar, date) {
  const content = escapeTemplate(post.content.trim());
  return `  {
    slug: ${JSON.stringify(post.slug)},
    title: ${JSON.stringify(post.title)},
    date: ${JSON.stringify(date)},
    category: ${JSON.stringify(post.category)},
    readTime: ${JSON.stringify(post.readTime)},
    thumbnail: ${thumbnailVar},
    metaDescription:
      ${JSON.stringify(post.metaDescription)},
    content: \`
${content}
    \`,
  },
`;
}

function insertPost(src, objectLiteral) {
  const anchor = "export const blogPosts: BlogPost[] = [\n";
  const idx = src.indexOf(anchor);
  if (idx === -1) throw new Error("Could not find blogPosts array anchor");
  const insertAt = idx + anchor.length;
  return src.slice(0, insertAt) + objectLiteral + src.slice(insertAt);
}


async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("ANTHROPIC_API_KEY is not set. Aborting.");
    process.exit(1);
  }

  const src = readPosts();
  const slugs = new Set(existingSlugs(src));
  const titles = existingTitles(src);
  const date = today();

  const client = new Anthropic();
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 8000,
    thinking: { type: "adaptive" },
    output_config: { format: { type: "json_schema", schema: SCHEMA } },
    messages: [{ role: "user", content: buildPrompt(titles) }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock) throw new Error("No text block in model response");

  const post = parseJson(textBlock.text);

  // Normalise the slug and guarantee uniqueness.
  post.slug = String(post.slug)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!post.slug) throw new Error("Model returned an empty slug");

  // マシンピラティスの記事は、決まりに反する言葉があれば書き込まずに止める（レビューなしで公開されるため）
  const violations = pilatesViolations(post);
  if (violations.length) {
    console.error(`マシンピラティスの記事に、使わない言葉がありました（公開しません）：${violations.join("、")}`);
    process.exit(1);
  }

  if (slugs.has(post.slug)) {
    console.log(`Slug "${post.slug}" already exists. Skipping to avoid a duplicate.`);
    process.exit(0);
  }

  // Generate a unique, on-brand header image for this post (Cloudflare AI photo
  // when credentials are set, otherwise a design card).
  await generateBlogImage(post.slug, post.category, ASSETS_DIR, { title: post.title });
  const thumbnailVar = importVarName(post.slug);
  const importLine = `import ${thumbnailVar} from "@/assets/blog/${post.slug}.webp";\n`;

  const objectLiteral = buildPostObject(post, thumbnailVar, date);
  let updated = addThumbnailImport(src, importLine);
  updated = insertPost(updated, objectLiteral);
  fs.writeFileSync(POSTS_FILE, updated);
  writeSitemap();

  console.log(`Created blog post: ${post.slug}`);
  console.log(`Title: ${post.title}`);
  // Expose values for the workflow (PR title/body).
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      `slug=${post.slug}\ntitle=${post.title}\ncreated=true\n`,
    );
  }
}

export { buildPostObject, insertPost, parseJson, escapeTemplate, importVarName, addThumbnailImport };

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
