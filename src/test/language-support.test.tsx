import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { translations, LANGS, LANG_PATH, HTML_LANG, type Lang } from "@/i18n/translations";
import { LanguageProvider } from "@/i18n/LanguageContext";
import { blogPosts } from "@/data/blog-posts";
import FAQSection from "@/components/FAQSection";
import Footer from "@/components/Footer";
import HeroSection from "@/components/HeroSection";

// 海外の方への言葉の対応（2026-12-09 オーナー確認）：
// - トレーナーは日本語で話す。英語などの外国語は話さない
// - 海外の方とは、会話に支障の出ない翻訳アプリを使って、その方の言葉でやり取りする
// - LINE・Instagram の DM も、翻訳して返信する
// 「簡単な英語で案内」「English-speaking trainer」のような、英語が話せるように読める書き方は、どの言語でもしない。
// 「どの言語でも」と言うときは、翻訳アプリという条件を同じ文に書く。

const root = path.resolve(__dirname, "../..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf-8");
/** サイトのファイルを読む。ブログ自動生成の「言葉」の決まりの行は、禁止する言い方を説明のために引用しているので外す */
const readSite = (p: string) =>
  p.endsWith("generate-blog-post.mjs")
    ? read(p)
        .split("\n")
        .filter((l) => !l.startsWith("- 言葉："))
        .join("\n")
    : read(p);

const LANG_CODES = LANGS.map((l) => l.code);
const NON_JA = LANG_CODES.filter((l) => l !== "ja");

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

// 通じることを約束しすぎる言い方（オーナーの言う「会話に支障の出ない翻訳アプリ」より強い約束）
const OVERPROMISE = [/言葉の壁(?:がな|はな|なし|をなく)|完璧に(?:通じ|伝わ)|no language barrier/i];

// 「どの言語でも」のような言い方（同じ文に翻訳アプリの条件が要る）
const ANY_LANGUAGE = /どの言語|何語でも|どんな言葉でも|any (?:other )?language|all languages|任何语言|任何語言|모든 언어|어떤 언어/i;
const ANY_TOOL = /翻訳アプリ|translation app|翻译软件|翻譯App|번역 앱/i;

/** 文に分ける（。！？ と、英語の . ! ? のあとの空白で区切る）。HTML のタグは外す */
const sentences = (text: string) =>
  text
    .replace(/<[^>]+>/g, " ")
    .split(/(?<=[。！？])|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

/** translations の中の文字列をすべて集める */
const strings = (v: unknown): string[] =>
  typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === "object" ? Object.values(v).flatMap(strings) : [];

// トレーナーが英語（外国語）を話せるように読める書き方
const SPEAKS_ENGLISH = [
  /English[\s-]?speaking/i,
  /English[\s-]?friendly/i,
  /speaks?\s+(?:(?:basic|simple|some|fluent|good)\s+)?English/i,
  /(?:basic|simple|fluent|native)\s+English/i,
  /English\s+(?:OK|available)/i,
  /no Japanese (?:needed|required)/i,
  /bilingual/i,
  /簡単な英語|基本的な英語|英語(?:で|でも)(?:の)?ご?(?:案内|対応|指導)|英語対応|英語OK|英語可|英語も話せ|英語が話せるトレーナー|多言語対応|外国語対応/,
  /English spoken/i,
  /简单的?英语|英语沟通/,
  /簡單的?英[語文]|英語溝通/,
  /기본적인 영어|간단한 영어|영어 응대|영어로도 소통/,
];

/** 言語ごとの「翻訳アプリ」 */
const TOOL: Record<Lang, RegExp> = {
  ja: /翻訳アプリ/,
  en: /translation app/i,
  zh: /翻译软件/,
  zhTW: /翻譯App/,
  ko: /번역 앱/,
};

/** 言語ごとの「（DM・LINE も）翻訳して返信する」 */
const REPLY: Record<Lang, RegExp> = {
  ja: /翻訳してお返事します/,
  en: /we translate (?:your message )?and reply/i,
  zh: /翻译后回复/,
  zhTW: /翻譯後回覆/,
  ko: /번역해서 답장/,
};

const findAll = (text: string, patterns: RegExp[]) =>
  patterns.map((re) => text.normalize("NFKC").match(re)?.[0]).filter((m): m is string => Boolean(m));

describe("トレーナーが英語を話せるように読める書き方をしない", () => {
  it("サイトのどこにも残っていない（自動生成のブログ記事も含む）", () => {
    const hits = siteFiles().flatMap((file) =>
      findAll(readSite(file), [...SPEAKS_ENGLISH, ...OVERPROMISE]).map((m) => `${file}: ${m}`),
    );
    expect(hits).toEqual([]);
    const posts = blogPosts.flatMap((p) =>
      findAll([p.title, p.metaDescription, p.content].join("\n"), [...SPEAKS_ENGLISH, ...OVERPROMISE]).map((m) => `${p.slug}: ${m}`),
    );
    expect(posts).toEqual([]);
  });

  it("「どの言語でも」のように書く文には、同じ文に翻訳アプリの条件がある（画面の文・/drop-in・ブログ記事）", () => {
    const texts = [
      ...LANG_CODES.flatMap((l) => strings(translations[l])),
      read("src/pages/DropIn.tsx"),
      ...blogPosts.flatMap((p) => [p.title, p.metaDescription, p.content]),
    ];
    const bad = texts.flatMap(sentences).filter((s) => ANY_LANGUAGE.test(s) && !ANY_TOOL.test(s));
    expect(bad).toEqual([]);
  });

  it("翻訳アプリの条件の見張りが、言い切りを見つけ、条件付きの文は通す", () => {
    const check = (s: string) => sentences(s).filter((x) => ANY_LANGUAGE.test(x) && !ANY_TOOL.test(x));
    expect(check("Send us a DM in any language; we translate and reply.")).not.toEqual([]);
    expect(check("どの言語でも対応します。")).not.toEqual([]);
    expect(check("No. Our trainers use a translation app, so you can talk in English or any other language the app supports.")).toEqual([]);
  });

  it("英語のページ・中国語・韓国語の数字の欄に、前の職場の「月140組以上」を今の実績のように出さない", () => {
    for (const l of NON_JA) expect(JSON.stringify(translations[l].numbers.items), l).not.toMatch(/140/);
  });

  const SHOULD_MATCH = [
    "Our trainer speaks basic English.",
    "English-speaking trainer — no Japanese needed.",
    "English-friendly support",
    "Your trainer speaks English and guides you through the whole session.",
    "トレーナーが簡単な英語でご案内します。",
    "英語対応のパーソナルジムです。",
    "教练可以使用简单的英语进行训练沟通",
    "可提供簡單英語溝通",
    "트레이너는 기본적인 영어로 트레이닝을 진행할 수 있으며",
    "英語でご案内します。",
    "トレーナーは英語も話せます。",
    "多言語対応のジムです。",
    "English spoken.",
    "言葉の壁がないので安心です。",
    "No language barrier at all.",
  ];
  const SHOULD_PASS = [
    "No. Our trainers speak Japanese and use a translation app, so you can talk with us smoothly in English or any other language the app supports.",
    "Welcome, whatever your language — we talk through a translation app",
    "English",
    "トレーナーは日本語で話し、翻訳アプリを使って、英語・中国語・韓国語など、アプリが対応している言葉でスムーズにやり取りします。",
    "您可以用中文、英语等翻译软件支持的语言顺畅沟通。",
    "한국어·영어 등 번역 앱이 지원하는 언어로 원활하게 소통하실 수 있습니다.",
  ];
  it.each(SHOULD_MATCH)("見つける：%s", (s) => expect(findAll(s, [...SPEAKS_ENGLISH, ...OVERPROMISE])).not.toEqual([]));
  it.each(SHOULD_PASS)("正しい文には反応しない：%s", (s) => expect(findAll(s, [...SPEAKS_ENGLISH, ...OVERPROMISE])).toEqual([]));
});

describe("翻訳アプリで、ご自分の言葉のまま話せる", () => {
  it.each(LANG_CODES)("%s: よくあるご質問に、言葉の質問が1つあり、翻訳アプリでやり取りすること・メッセージも翻訳して返すことを書いている", (lang) => {
    const items = translations[lang].faq.items.filter((i) => TOOL[lang].test(i.answer));
    expect(items).toHaveLength(1);
    expect(items[0].answer).toMatch(REPLY[lang]);
    expect(items[0].answer).toMatch(/LINE/);
    expect(items[0].answer).toMatch(/Instagram/);
  });

  it("日本語の答えは、index.html の FAQPage（検索エンジン向け）と同じ文面", () => {
    const ja = translations.ja.faq.items.find((i) => TOOL.ja.test(i.answer))!;
    const blocks = [...read("index.html").matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) =>
      JSON.parse(m[1]),
    );
    const faq = blocks.find((b) => b["@type"] === "FAQPage");
    const q = faq.mainEntity.find((e: { name: string }) => e.name === ja.question);
    expect(q, "FAQPage に言葉の質問がない").toBeTruthy();
    expect(q.acceptedAnswer.text).toBe(ja.answer);
  });

  it.each(LANG_CODES)("%s: トップの最初の画面に、翻訳アプリの一文がある", (lang) => {
    expect(translations[lang].hero.langNote).toMatch(TOOL[lang]);
  });

  it.each(NON_JA)("%s: 単発プランのカード・検索結果の説明文・お問い合わせにも、翻訳アプリ（翻訳して返信）がある", (lang) => {
    const t = translations[lang];
    expect(t.pricing.dropIn.features.join(" ")).toMatch(TOOL[lang]);
    expect(t.meta.description).toMatch(TOOL[lang]);
    expect(t.access.contactText).toMatch(REPLY[lang]);
  });

  it("日本語のお問い合わせにも、翻訳して返すことを書いている", () => {
    expect(translations.ja.access.contactText).toMatch(REPLY.ja);
  });

  it("旅行者向けページ（/drop-in）と英語のブログ記事も、翻訳アプリで、前の職場の実績（月140組以上）を今のように書かない", () => {
    const dropIn = read("src/pages/DropIn.tsx");
    expect(dropIn).toMatch(TOOL.en);
    expect(dropIn).not.toMatch(/140\+?\s*clients/i);
    const post = blogPosts.find((p) => p.slug === "drop-in-personal-training-kyoto")!;
    expect(post.content).toMatch(TOOL.en);
    expect(post.content).not.toMatch(/140\+?\s*clients/i);
  });

  it("ブログ自動生成の前提に、言葉の決まりがある", () => {
    const gen = read("scripts/generate-blog-post.mjs");
    expect(gen).toContain("トレーナーは日本語で話す");
    expect(gen).toContain("翻訳アプリ");
    expect(gen).toContain("トレーナーが英語などの外国語を話せるように読める書き方はしない");
  });
});

describe("Google や AI が読めるように", () => {
  it.each(LANG_CODES)("%s: よくあるご質問の答えは、閉じていてもページの中にある", (lang) => {
    render(
      <LanguageProvider lang={lang}>
        <FAQSection />
      </LanguageProvider>,
    );
    for (const item of translations[lang].faq.items) expect(screen.getByText(item.answer)).toBeInTheDocument();
    cleanup();
  });

  it.each(LANG_CODES)("%s: ページの一番下に、5つの言語へのリンク（普通のリンク）がある", (lang) => {
    const { container } = render(
      <MemoryRouter>
        <LanguageProvider lang={lang}>
          <Footer />
        </LanguageProvider>
      </MemoryRouter>,
    );
    for (const l of LANG_CODES) {
      const a = container.querySelector(`a[href="${LANG_PATH[l]}"][hreflang="${HTML_LANG[l]}"]`);
      expect(a, `${l} へのリンクがない`).not.toBeNull();
    }
    cleanup();
  });

  it("フッターの「今の言語」の目印は、言語ごとのホームでだけ付く（ブログ記事などでは付けない）", () => {
    const home = render(
      <MemoryRouter initialEntries={["/en"]}>
        <LanguageProvider lang="en">
          <Footer />
        </LanguageProvider>
      </MemoryRouter>,
    );
    expect(home.container.querySelector('a[aria-current="true"]')?.getAttribute("href")).toBe("/en");
    cleanup();
    const post = render(
      <MemoryRouter initialEntries={["/blog/drop-in-personal-training-kyoto"]}>
        <Footer />
      </MemoryRouter>,
    );
    expect(post.container.querySelector('a[aria-current]')).toBeNull();
    cleanup();
  });

  it("日本語のトップでは、翻訳アプリの一文と、ほかの4つの言語へのリンクを出す", () => {
    const { container } = render(
      <MemoryRouter>
        <LanguageProvider lang="ja">
          <HeroSection />
        </LanguageProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText(translations.ja.hero.langNote)).toBeInTheDocument();
    for (const l of NON_JA) expect(container.querySelector(`a[href="${LANG_PATH[l]}"]`), l).not.toBeNull();
    cleanup();
  });

  it("<html lang> と hreflang は正しい言語コード。言語が合わない人には英語のページを案内する（x-default）", () => {
    expect(HTML_LANG).toEqual({ ja: "ja", en: "en", zh: "zh-Hans", zhTW: "zh-Hant", ko: "ko" });
    const index = read("src/pages/Index.tsx");
    expect(index).toContain("<html lang={HTML_LANG[lang]} />");
    expect(index).toContain('hrefLang="x-default" href={`${BASE}/en`}');
    expect(read("index.html")).toContain('<link rel="alternate" hreflang="x-default" href="https://kyoto-salute.com/en" />');
  });
});
