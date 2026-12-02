import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { translations } from "@/i18n/translations";
import { blogPosts } from "@/data/blog-posts";

// 営業時間は 10:00〜23:00（完全予約制）。2026-12-02 に、閉店を 22:00 から 23:00 にした。
// 営業時間は、アクセス欄（5言語）・index.html の JSON-LD・特商法表記・エリアページ・
// ブログ記事・ブログ自動生成の前提に分かれて書かれている。
// 古い時刻がどこかに残ったり、自動生成のブログ記事（人の確認なしで公開される）で戻ってきたりしないようにする。
// 最後の予約が何時に始められるかは確かめていないので、「22時からの予約も可能」のようには書かない。
// （「21時以降の予約も可能」は、どちらにしても正しいので使ってよい）
//
// 見張りの方針：このテストが落ちると、週1回の自動記事はその週は公開されない（weekly-blog.yml）。
// そのため、「22時以降の食事は控えめに」のような、ジムの営業時間と関係のない一般的な話には反応させない。
// 見つけるのは、このジムの前の書き方（10:00〜22:00・22時まで対応・営業時間は22時まで など）と、
// 最後の予約の時刻を書いた文（22時からの予約・22時からでも間に合う・最終受付は22時 など）に絞る。

const root = path.resolve(__dirname, "../..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf-8");

const LANGS = Object.keys(translations) as (keyof typeof translations)[];

/** 全角の数字・記号をそろえ、HTML のタグを外す。段落・箇条書きの区切りは改行にして、となりの項目とつながらないようにする */
const plain = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/<\/?(?:p|li|ul|ol|h[1-6]|br|div|tr|td|th|table|section|blockquote)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");

// 「22時」「22:00」「夜10時」「午後10時」「夜の10時」
const T22 = String.raw`(?:22\s*(?:時|:\d{2})|(?:夜|午後)\s*の?\s*10\s*時)`;

// 前の営業時間（〜22:00）の書き方
const OLD_HOURS = [
  // 10:00〜22:00・10時〜22時・朝10時〜夜22時・午前10時から午後10時・10:00 – 22:00・10:00~22:00
  /(?:朝|午前)?\s*10\s*(?:時|:00)\s*(?:[〜~\-–—]|から)\s*(?:夜|午後)?\s*の?\s*(?:22\s*(?:時|:00)|10\s*時)/,
  // 営業時間は22時まで・営業は夜10時まで・閉店は22時
  new RegExp(String.raw`(?:営業(?:時間)?|閉店(?:時間|時刻)?)\s*(?:は|が|:)\s*` + T22),
  // 前のタイトル・説明文の書き方「22時まで対応」「22時まで・手ぶらOK」「22時までOK」
  /22\s*時まで\s*(?:対応|OK|・)/,
  /"closes":\s*"22:00"/,
  /(?:until|till)\s*(?:10\s*p\.?m\.?|22:00)/i,
];

// 最後の予約の開始時刻（確かめていない）を書いた文
const LAST_SLOT = [
  // 22時からの予約・22時からのご予約・22:00の枠・22時開始の枠・夜22時からでも予約・22時のセッション
  new RegExp(T22 + String.raw`\s*(?:台|以降|から|スタート|開始)?\s*(?:の|でも|も)?\s*ご?(?:予約|枠|受付|セッション)`),
  // 22時からでも間に合う・22時開始でも23時前には終わる・22時に始めても…終わる
  new RegExp(
    T22 +
      String.raw`\s*(?:から|スタート|開始|に始め(?:て)?)\s*(?:でも|も)[^。\n]{0,10}?(?:間に合|通え|ご?利用|可能|OK|大丈夫|受けられ|選べ|終わ)`,
  ),
  // 22時スタートのトレーニングも選べる
  new RegExp(
    T22 +
      String.raw`\s*(?:から|スタート|開始)\s*(?:の|でも|も)?\s*(?:トレーニング|レッスン)\s*(?:も|に|が|で)?\s*(?:可能|でき|選べ|対応|受けられ|OK)`,
  ),
  // 最終受付は22時・最後の枠は22時スタート・最終は22時の枠（前日23:59 の期限には反応しない）
  new RegExp(
    String.raw`(?:(?:最終|ラスト)\s*の?\s*(?:受付|予約枠|予約|枠|セッション)?|(?:最後|一番遅い|いちばん遅い)\s*の?\s*(?:受付|予約枠|予約|枠|セッション))` +
      String.raw`\s*(?:時刻|時間)?\s*(?:は|が|:)\s*(?:夜\s*)?(?:2[0-2]\s*(?:時|:\d{2})|(?:夜|午後)\s*の?\s*(?:9|10)\s*時)`,
  ),
];

/** タグを外した文と、タグを残した文（meta の content なども見るため）の両方を調べる */
const findAll = (text: string, patterns: RegExp[]) => {
  const raw = text.normalize("NFKC");
  const body = plain(text);
  return patterns.map((re) => body.match(re)?.[0] ?? raw.match(re)?.[0]).filter((m): m is string => Boolean(m));
};

/** src の下（テストを除く）のファイルと、index.html・ブログ自動生成の前提 */
function siteFiles(): string[] {
  const files: string[] = ["index.html", "scripts/generate-blog-post.mjs"];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (rel !== path.join("src", "test")) walk(rel);
      } else if (/\.(ts|tsx|css|json|md|html)$/.test(entry.name)) {
        files.push(rel);
      }
    }
  };
  walk("src");
  return files;
}

/** 「最終更新日：2026年12月2日」→ "2026-12-02" */
const updatedOn = (src: string) => {
  const m = src.match(/最終更新日：(\d{4})年(\d{1,2})月(\d{1,2})日/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
};

const NEW_HOURS = /10\s*:\s*00\s*[〜~–-]\s*23\s*:\s*00/;

describe("営業時間（10:00〜23:00）", () => {
  it("前の営業時間（〜22:00）の書き方が、サイトのどこにも残っていない", () => {
    const hits = siteFiles().flatMap((file) => findAll(read(file), OLD_HOURS).map((m) => `${file}: ${m}`));
    expect(hits).toEqual([]);
  });

  it("最後の予約が何時に始められるかは、サイトのどこにも書かない（確かめていないため）", () => {
    const hits = siteFiles().flatMap((file) => findAll(read(file), LAST_SLOT).map((m) => `${file}: ${m}`));
    expect(hits).toEqual([]);
  });

  it("ブログ記事に、前の営業時間も最後の予約の時刻も書かれていない（自動生成の記事も含む）", () => {
    const hits = blogPosts.flatMap((post) =>
      [post.title, post.metaDescription, post.content]
        .flatMap((text) => findAll(text, [...OLD_HOURS, ...LAST_SLOT]))
        .map((m) => `${post.slug}: ${m}`),
    );
    expect(hits).toEqual([]);
    expect(blogPosts.some((post) => post.content.includes("10:00〜23:00"))).toBe(true);
  });

  it("index.html の JSON-LD（HealthClub）は、毎日 10:00〜23:00", () => {
    const html = read("index.html");
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) =>
      JSON.parse(m[1]),
    );
    const club = blocks.find((b) => b.openingHoursSpecification);
    expect(club).toBeTruthy();
    expect(club.openingHoursSpecification).toEqual([
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
        opens: "10:00",
        closes: "23:00",
      },
    ]);
  });

  it.each(LANGS)("アクセス欄の営業時間（%s）は 10:00〜23:00", (lang) => {
    expect(translations[lang].access.hoursText).toMatch(NEW_HOURS);
  });

  it("特商法表記・エリアページ・ブログ自動生成の前提も 10:00〜23:00", () => {
    expect(read("src/pages/Tokusho.tsx")).toContain("<p>10:00〜23:00（完全予約制）</p>");
    expect(read("src/pages/AreaPage.tsx")).toContain('title: "10:00〜23:00の完全予約制"');
    const gen = read("scripts/generate-blog-post.mjs");
    expect(gen).toContain("- 営業時間：10:00〜23:00（完全予約制）");
    expect(gen).toContain("最後の予約の開始時刻は確かめていないので");
  });
});

describe("見張りの書き方（自動生成の記事で、言い方を変えて戻ってきても見つける）", () => {
  const OLD_EXAMPLES = [
    "営業時間は10:00〜22:00の完全予約制です。",
    "営業時間は１０：００～２２：００です。",
    "10時〜22時まで営業しています。",
    "Salute御所南は朝10時〜夜22時の完全予約制です。",
    "午前10時から午後10時まで営業しています。",
    "10:00から22:00まで、完全予約制でご案内しています。",
    "営業時間は22時までなので、仕事が遅くなっても大丈夫です。",
    "Salute御所南の営業は22時までなので、仕事帰りにも通えます。",
    "閉店は22時です。",
    "仕事帰りにパーソナルジムを習慣にするコツ｜丸太町駅徒歩8分・22時まで対応",
    "丸太町駅から徒歩8分、22時まで・手ぶらOK・完全予約制のSalute御所南。",
    '<meta name="description" content="営業時間は10:00〜22:00の完全予約制" />',
    "Open until 10 pm.",
  ];
  const LAST_SLOT_EXAMPLES = [
    "22時からの予約も可能なので、残業後でも間に合います。",
    "22時からのご予約も可能です。",
    "<strong>22時</strong>からの予約も可能です。",
    "22:00からのご予約にも対応しています。",
    "夜22時からでも予約できます。",
    "22時の予約も可能なので、残業後でも間に合います。",
    "22時開始の枠もあります。",
    "22時のセッションにも対応しています。",
    "残業で遅くなった日も、22時からでも間に合います。",
    "1回50分なので、22時からでも23時前には終わります。",
    "22時に始めても、22時50分には終わります。",
    "22時スタートも可能です。",
    "22時スタートのトレーニングも選べます。",
    "最終受付は22:00です。",
    "最後の枠は22時スタートです。",
    "最終は22時の枠です。",
  ];
  const OK_EXAMPLES = [
    "営業時間は10:00〜23:00の完全予約制です。21時以降の予約も可能なので、残業のあとでも十分に間に合います。",
    "夜21時以降の予約も可能なので、残業後でも間に合います。",
    "営業時間は23時までなので、仕事が遅くなっても大丈夫です。",
    "一般的なジムは22時まで営業しているところが多いですが、Salute御所南は23時まで営業しています。",
    "仕事帰りに通うなら、営業時間は最低でも22時まで、できれば23時までのジムを選ぶと安心です。",
    "営業時間が長く、22時以降も開いているジムなら、残業の日でも通えます。",
    "22時まで開いているスーパーなら、仕事帰りでも高たんぱくなお惣菜を選べます。",
    "22時までに寝ると、翌日に疲れを残しにくくなります。",
    "22時以降の食事は控えめにしましょう。",
    "22時以降の間食は、回数を減らすだけでも違いが出ます。",
    "22時以降は、体の回復を優先する時間と考えましょう。",
    "22時以降のトレーニングは、寝つきに影響することがあります。",
    "22時からトレーニングをすると、寝る時間が遅くなりがちです。",
    "22時からは、翌日のトレーニングに疲れを残さないよう、寝る準備を始めましょう。",
    "<ul><li>夕食は22時以降にとらない</li><li>1回の食事量は腹八分目にする</li></ul>",
    "<ul><li>就寝は22時以降にずらさない</li><li>トレーニングは寝る3時間前までに終える</li></ul>",
    "月4回¥22,000・月6回¥30,000です。",
    "予約の変更・キャンセルは、前日23:59までにアプリで手続きすれば回数は消化されません。",
    "回数を消化しない変更・キャンセルの最終受付は、前日の23:59です。",
    "最終更新日：2026年12月2日",
  ];

  it.each(OLD_EXAMPLES)("前の営業時間として見つける：%s", (s) => {
    expect(findAll(s, OLD_HOURS)).not.toEqual([]);
  });

  it.each(LAST_SLOT_EXAMPLES)("最後の予約の時刻として見つける：%s", (s) => {
    expect(findAll(s, LAST_SLOT)).not.toEqual([]);
  });

  it.each(OK_EXAMPLES)("正しい文や、営業時間と関係のない文には反応しない：%s", (s) => {
    expect(findAll(s, [...OLD_HOURS, ...LAST_SLOT])).toEqual([]);
  });
});

describe("利用規約・特商法の最終更新日", () => {
  it("特商法の最終更新日は、営業時間を変えた日（2026-12-02）以降", () => {
    const d = updatedOn(read("src/pages/Tokusho.tsx"));
    expect(d >= "2026-12-02", `特商法の最終更新日 ${d}`).toBe(true);
  });

  it.each([
    ["terms", "src/pages/Terms.tsx"],
    ["tokusho", "src/pages/Tokusho.tsx"],
  ])("ページの最終更新日と、サイトマップの日付がそろっている（/%s）", (page, file) => {
    const m = read("scripts/generate-sitemap.mjs").match(new RegExp("/" + page + '`, "(\\d{4}-\\d{2}-\\d{2})"'));
    expect(m, `generate-sitemap.mjs に /${page} の日付がない`).not.toBeNull();
    expect(updatedOn(read(file))).toBe(m![1]);
  });
});
