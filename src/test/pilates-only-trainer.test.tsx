import { afterEach, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { ReactElement } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { translations, LANGS } from "@/i18n/translations";
import { LanguageProvider } from "@/i18n/LanguageContext";
import { blogPosts } from "@/data/blog-posts";
import { AREA_PAGES } from "@/data/area-pages";
import App from "@/App";
import Index from "@/pages/Index";
import AreaPage from "@/pages/AreaPage";
import BlogPost from "@/pages/BlogPost";
import Terms from "@/pages/Terms";
import Tokusho from "@/pages/Tokusho";

// ピラティスは、トレーナー紹介（米富さん）にだけ残す（2026-12-31 オーナーの判断）。
// 欄・メニュー・予約リンク・料金プラン・よくある質問・案内ページ・ブログ・規約・検索用の情報に戻さない。

const root = path.resolve(__dirname, "../..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf-8");
const LANG_CODES = LANGS.map((l) => l.code);

const PILATES = /ピラティス|pilates|普拉提|皮拉提斯|필라테스|PYLA|リフォーマー|reformer|核心床|리포머/i;
// ピラティス体験の予約メニュー（予約アプリ）
const PILATES_MENU = "8980f07c-987b-42f1-8c37-158f10eacb9f";

const page = (ui: ReactElement) => (
  <HelmetProvider>
    <MemoryRouter>{ui}</MemoryRouter>
  </HelmetProvider>
);

beforeAll(() => {
  window.scrollTo = () => {}; // jsdom には画面のスクロールがない
});
afterEach(cleanup);

describe("画面にピラティスが出るのは、トレーナー紹介だけ", () => {
  it.each(LANG_CODES)("%s: 文のデータ（translations）で、ピラティスに触れるのは trainer だけ", (lang) => {
    const { trainer, ...rest } = translations[lang];
    expect(JSON.stringify(rest).normalize("NFKC")).not.toMatch(PILATES);
    expect(JSON.stringify(trainer)).toMatch(PILATES);
  });

  it.each(LANG_CODES)("%s: ホームの画面（リンク先・画像の説明文も含む）で、トレーナー紹介のほかには出ない。2人の紹介は残っている", (lang) => {
    const { container } = render(page(<LanguageProvider lang={lang}><Index /></LanguageProvider>));
    const trainer = container.querySelector("#trainer")!;
    const { members } = translations[lang].trainer;
    for (const m of members) {
      for (const s of [m.name, m.role, m.qual, m.career, m.message, ...m.greetingParagraphs]) {
        expect(trainer.textContent, m.name).toContain(s);
      }
    }
    expect(trainer.querySelector("img")?.getAttribute("alt")).toBe(members[0].name);
    expect(container.querySelector("#pilates")).toBeNull();
    trainer.remove();
    expect(container.innerHTML.match(new RegExp(`.{0,40}(?:${PILATES.source}).{0,40}`, "i"))?.[0]).toBeUndefined();
    expect(container.innerHTML).not.toContain(PILATES_MENU);
  });

  it("メニューのリンク先の欄が、ホームに全部ある", () => {
    const { container } = render(page(<LanguageProvider lang="ja"><Index /></LanguageProvider>));
    const ids = [...container.querySelectorAll("header nav a[href*='#']")].map((a) => a.getAttribute("href")!.split("#")[1]);
    expect(ids).toContain("trainer");
    for (const id of ids) expect(container.querySelector(`#${id}`), id).not.toBeNull();
  });

  it("エリアページ・利用規約・特商法・ブログ記事にも出ない", () => {
    const area = (slug: string) => (
      <HelmetProvider>
        <MemoryRouter initialEntries={[`/area/${slug}`]}>
          <Routes>
            <Route path="/area/:slug" element={<LanguageProvider lang="ja"><AreaPage /></LanguageProvider>} />
          </Routes>
        </MemoryRouter>
      </HelmetProvider>
    );
    for (const ui of [...AREA_PAGES.map((a) => area(a.slug)), page(<Terms />), page(<Tokusho />)]) {
      const { container, unmount } = render(ui);
      expect(container.innerHTML).not.toMatch(PILATES);
      unmount();
    }
    for (const p of blogPosts) {
      expect([p.slug, p.title, p.category, p.metaDescription, p.content, p.thumbnail].join("\n").normalize("NFKC"), p.slug).not.toMatch(PILATES);
    }
  });
});

describe("前のページのリンクから来た人", () => {
  it("/pilates-trial は、ホームに送る", async () => {
    window.history.pushState({}, "", "/pilates-trial?utm_source=instagram");
    render(<HelmetProvider><App /></HelmetProvider>);
    await waitFor(() => expect(window.location.pathname).toBe("/"));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(translations.ja.hero.title1);
  });

  it.each(["personal-machine-pilates-kyoto", "machine-pilates-vs-personal-training-kyoto", "men-machine-pilates-kyoto"])(
    "消したブログ記事（/blog/%s）は「記事が見つかりません」と出て、一覧へ戻れる",
    (slug) => {
      render(
        <HelmetProvider>
          <MemoryRouter initialEntries={[`/blog/${slug}`]}>
            <Routes>
              <Route path="/blog/:slug" element={<BlogPost />} />
            </Routes>
          </MemoryRouter>
        </HelmetProvider>,
      );
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("記事が見つかりません");
      expect(screen.getByRole("link", { name: "一覧に戻る" }).getAttribute("href")).toBe("/blog");
    },
  );
});

describe("ファイルにも残っていない", () => {
  // ここに書いた行だけは、ピラティスの言葉があってよい
  const ALLOWED: Record<string, RegExp> = {
    "src/App.tsx": /^\s*<Route path="\/pilates-trial" element=\{<Navigate to="\/" replace \/>\} \/>$/,
    "scripts/generate-blog-post.mjs": /^- ピラティス（マシンピラティスを含む）には触れない。/,
    ".github/workflows/weekly-blog.yml": /^\s*# .*載せない話題（ピラティス）が入っていないことを/,
  };

  const walk = (dir: string): string[] =>
    fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
      const rel = `${dir}/${e.name}`;
      return e.isDirectory() ? (rel === "src/test" ? [] : walk(rel)) : [rel];
    });
  const files = [...walk("src"), ...walk("scripts"), ...walk("public"), ...walk(".github"), "index.html", "vite.config.ts"];

  it("コード・検索エンジン向けの情報・サイトマップ・自動ブログ・週次レポートに、ピラティスの言葉がない", () => {
    const hits = files
      .filter((f) => /\.(tsx?|css|json|mjs|html|xml|txt|ya?ml)$/.test(f))
      // トレーナー紹介がある translations は、上のテストで見ている
      .filter((f) => f !== "src/i18n/translations.ts")
      .flatMap((f) =>
        read(f)
          .split("\n")
          .filter((line) => (PILATES.test(line.normalize("NFKC")) || line.includes(PILATES_MENU)) && !ALLOWED[f]?.test(line))
          .map((line) => `${f}: ${line.trim().slice(0, 100)}`),
      );
    expect(hits).toEqual([]);
  });

  it("ピラティスの画像や部品のファイルがない", () => {
    expect(files.filter((f) => /pilates|reformer/i.test(f))).toEqual([]);
  });

  it("自動ブログ：ピラティスに触れない決まりがあり、公開の前にこのテストを通す", () => {
    const gen = read("scripts/generate-blog-post.mjs");
    expect(gen).toMatch(/\n- ピラティス（マシンピラティスを含む）には触れない。/);
    expect(read(".github/workflows/weekly-blog.yml")).toMatch(/- name: Run tests\n\s+if: steps\.generate\.outputs\.created == 'true'\n\s+run: npm test/);
  });
});

describe("利用規約の範囲", () => {
  // 「ピラティス」と書かなくても、月額プランの回には、有効期間・遅刻・キャンセルなどの決まりが同じように効くようにしておく。
  // 体験や追加セッションまで含めると、有効期間が体験の日から始まるように読めるので、月額プランの回だけにする
  it("本サービスは「パーソナルトレーニングその他のサービス」で、「トレーニング」は月額プランの回すべてを含む", () => {
    const terms = read("src/pages/Terms.tsx");
    expect(terms).toContain("パーソナルトレーニングその他のサービス（以下「本サービス」）");
    expect(terms).toContain("本規約で「トレーニング」というときは、内容にかかわらず、月額プランの各回として当ジムが実施するすべてのセッションを含むものとします。");
  });
});
