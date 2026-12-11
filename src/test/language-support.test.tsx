import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { translations, LANGS, HTML_LANG, type Lang } from "@/i18n/translations";
import { LanguageProvider } from "@/i18n/LanguageContext";
import { blogPosts } from "@/data/blog-posts";
import FAQSection from "@/components/FAQSection";
import Footer from "@/components/Footer";
import HeroSection from "@/components/HeroSection";

// 海外の方への言葉の扱い（オーナー確認）：
// - トレーナーは日本語で話す。英語などの外国語は話さない（2026-12-09）
// - 「多言語対応」のアピールはしない（2026-12-11）。トップの一文・言語リンク・説明文などには出さない
// - 英語・中国語・韓国語のよくある質問・/drop-in・英語ブログにもとからある言葉の質問の枠
//   （以前は「英語で案内できるか」という質問だった。/drop-in だけはもとから「日本語が話せなくても大丈夫？」）は、
//   「日本語が話せなくても大丈夫？」に「トレーナーは日本語で話し、セッション中は翻訳アプリを使う」という事実だけを短く答える
// 「簡単な英語で案内」「English-speaking trainer」のような、英語が話せるように読める書き方は、どの言語でもしない。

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

// 通じることを約束しすぎる言い方
const OVERPROMISE = [/言葉の壁(?:がな|はな|なし|をなく)|完璧に(?:通じ|伝わ)|no language barrier/i];

// 「どの言語でも」のような、多言語対応をうたう言い方
const ANY_LANGUAGE = /どの言語|何語でも|どんな言葉でも|ご自分の言葉|any (?:other )?language|all languages|(?:whatever )?your (?:own )?language|own language|任何语言|任何語言|母语|母語|모든 언어|어떤 언어|모국어/i;

/** 言語ごとの「翻訳アプリ」 */
const TOOL: Record<Lang, RegExp> = {
  ja: /翻訳アプリ/,
  en: /translation app/i,
  zh: /翻译软件/,
  zhTW: /翻譯App/,
  ko: /번역 앱/,
};
const ANY_TOOL = /翻訳|translation|翻译|翻譯|번역/i;

/** 「（DM・LINE も）翻訳して返信する」 */
const REPLY = /翻訳してお返事|we translate|翻译后回复|翻譯後回覆|번역해서 답장/i;

const findAll = (text: string, patterns: RegExp[]) =>
  patterns.map((re) => text.normalize("NFKC").match(re)?.[0]).filter((m): m is string => Boolean(m));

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
    "Our trainers speak Japanese and use a translation app to communicate with you during the session.",
    "English",
    "教练说日语，训练时会借助翻译软件与您沟通。",
    "트레이너는 일본어로 말하며, 트레이닝 중에는 번역 앱을 사용해 소통합니다.",
  ];
  it.each(SHOULD_MATCH)("見つける：%s", (s) => expect(findAll(s, [...SPEAKS_ENGLISH, ...OVERPROMISE])).not.toEqual([]));
  it.each(SHOULD_PASS)("正しい文には反応しない：%s", (s) => expect(findAll(s, [...SPEAKS_ENGLISH, ...OVERPROMISE])).toEqual([]));

  it("英語・中国語・韓国語の数字の欄に、前の職場の「月140組以上」を今の実績のように出さない", () => {
    for (const l of NON_JA) expect(JSON.stringify(translations[l].numbers.items), l).not.toMatch(/140/);
  });

  it("旅行者向けページ（/drop-in）と英語のブログ記事にも、前の職場の実績（月140組以上）を今のように書かない", () => {
    expect(read("src/pages/DropIn.tsx")).not.toMatch(/140\+?\s*clients/i);
    const post = blogPosts.find((p) => p.slug === "drop-in-personal-training-kyoto")!;
    expect(post.content).not.toMatch(/140\+?\s*clients/i);
  });
});

describe("多言語対応のアピールはしない（2026-12-11 オーナーの判断）", () => {
  it("「どの言語でも」のような、多言語対応をうたう文がない（画面の文・/drop-in・ブログ記事）", () => {
    const texts = [
      ...LANG_CODES.flatMap((l) => strings(translations[l])),
      read("src/pages/DropIn.tsx"),
      ...blogPosts.flatMap((p) => [p.title, p.metaDescription, p.content]),
    ];
    expect(texts.flatMap(sentences).filter((s) => ANY_LANGUAGE.test(s))).toEqual([]);
  });

  it.each(LANG_CODES)("%s: トップの一文・検索結果の説明文・お問い合わせ・単発プランのカードで、翻訳や言葉の対応をうたわない", (lang) => {
    const t = translations[lang];
    expect("langNote" in t.hero).toBe(false);
    expect(t.meta.description).not.toMatch(ANY_TOOL);
    expect(t.access.contactText).not.toMatch(ANY_TOOL);
    expect(t.pricing.dropIn.features.join(" ")).not.toMatch(ANY_TOOL);
  });

  it("日本語のよくある質問と、検索エンジン向けの FAQPage に、言葉の質問を足さない", () => {
    expect(translations.ja.faq.items.filter((i) => /日本語が話せ|海外の方|翻訳/.test(i.question + i.answer))).toEqual([]);
    expect(read("index.html")).not.toMatch(/日本語が話せない海外の方|翻訳アプリ/);
  });

  it.each(NON_JA)("%s: もとからある言葉の質問の枠では、日本語で話し翻訳アプリを使う、という事実だけを短く答える", (lang) => {
    const items = translations[lang].faq.items.filter((i) => TOOL[lang].test(i.answer));
    expect(items).toHaveLength(1);
    expect(items[0].answer).not.toMatch(REPLY);
    expect(items[0].answer).not.toMatch(ANY_LANGUAGE);
  });

  it("/drop-in と英語ブログ記事では、翻訳アプリは「日本語が話せなくても大丈夫？」の答えの1回だけ。翻訳して返信する・ご自分の言葉で、とはうたわない", () => {
    const count = (s: string) => (s.match(/translation app/gi) ?? []).length;
    const dropIn = read("src/pages/DropIn.tsx");
    expect(count(dropIn)).toBe(1);
    expect(dropIn).not.toMatch(REPLY);
    expect(dropIn).not.toMatch(ANY_LANGUAGE);
    const post = blogPosts.find((p) => p.slug === "drop-in-personal-training-kyoto")!;
    expect(count(post.content)).toBe(1);
    expect(count(post.metaDescription)).toBe(0);
    expect([post.title, post.metaDescription, post.content].join("\n")).not.toMatch(REPLY);
  });

  it("ブログ記事では、旅行者向けの英語の記事のほかは、翻訳アプリに触れない（自動生成の記事も含む）", () => {
    const hits = blogPosts
      .filter((p) => p.slug !== "drop-in-personal-training-kyoto")
      .filter((p) => /翻訳アプリ|translation app/i.test([p.title, p.metaDescription, p.content].join("\n")))
      .map((p) => p.slug);
    expect(hits).toEqual([]);
  });

  it("ブログ自動生成の前提に、外国語での対応には触れない決まりがある", () => {
    const gen = read("scripts/generate-blog-post.mjs");
    expect(gen).toContain("トレーナーは日本語で話す");
    expect(gen).toContain("外国語での対応（英語・多言語・翻訳アプリなど）には触れない");
    expect(gen).toContain("トレーナーが英語などの外国語を話せるように読める書き方はしない");
  });

  it.each(LANG_CODES)("%s: トップとページの一番下に、言語リンクの列を出さない（言語の切り替えは画面上部のメニューだけ）", (lang) => {
    const { container } = render(
      <MemoryRouter>
        <LanguageProvider lang={lang}>
          <HeroSection />
          <Footer />
        </LanguageProvider>
      </MemoryRouter>,
    );
    expect(container.querySelectorAll("a[hreflang]")).toHaveLength(0);
    for (const href of ["/en", "/zh", "/zh-tw", "/ko"]) expect(container.querySelector(`a[href="${href}"]`), href).toBeNull();
    cleanup();
  });

  it("/drop-in にも、言語リンクの列を置かない", () => {
    const dropIn = read("src/pages/DropIn.tsx");
    expect(dropIn).not.toMatch(/LanguageLinks|to="\/(?:en|zh|zh-tw|ko)"|href="\/(?:en|zh|zh-tw|ko)"/);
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

  it("<html lang> と hreflang は正しい言語コード。言語が合わない人には英語のページを案内する（x-default）", () => {
    expect(HTML_LANG).toEqual({ ja: "ja", en: "en", zh: "zh-Hans", zhTW: "zh-Hant", ko: "ko" });
    const index = read("src/pages/Index.tsx");
    expect(index).toContain("<html lang={HTML_LANG[lang]} />");
    expect(index).toContain('hrefLang="x-default" href={`${BASE}/en`}');
    expect(read("index.html")).toContain('<link rel="alternate" hreflang="x-default" href="https://kyoto-salute.com/en" />');
  });
});
