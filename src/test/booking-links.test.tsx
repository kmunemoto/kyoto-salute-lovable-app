import { afterEach, beforeAll, expect, it } from "vitest";
import type { ReactElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LANGS } from "@/i18n/translations";
import { LanguageProvider } from "@/i18n/LanguageContext";
import { AREA_PAGES } from "@/data/area-pages";
import { blogPosts } from "@/data/blog-posts";
import AreaPage from "@/pages/AreaPage";
import BlogPost from "@/pages/BlogPost";
import Index from "@/pages/Index";

// 予約は、このサイトでいちばん大事な入口。予約アプリと LINE へのリンクの書き間違いを見張る。

const TRIAL = "https://app.kyoto-salute.com/trial"; // 体験の予約
const LINE = "https://lin.ee/UMVDzWF";
const KNOWN = [
  TRIAL,
  LINE,
  "https://app.kyoto-salute.com/auth", // 会員のログイン
  "https://app.kyoto-salute.com/drop-in/ceda19b0-d5e0-4928-ab2e-996a0b823af4", // 海外の方の都度払い
];

const open = (ui: ReactElement, url = "/", route = "*") =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={route} element={ui} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  ).container;

/** 画面にある、予約アプリと LINE へのリンク先。決まった行き先のほかがあれば落とす */
const bookingLinks = (container: HTMLElement) => {
  const hrefs = [...container.querySelectorAll('a[href*="//app."], a[href*="//lin."]')].map((a) => a.getAttribute("href")!);
  for (const href of hrefs) expect(KNOWN).toContain(href);
  return hrefs;
};

beforeAll(() => {
  window.scrollTo = () => {}; // jsdom には画面のスクロールがない
});
afterEach(cleanup);

it.each(LANGS.map((l) => l.code))("ホーム（%s）：体験の予約と LINE へのリンクがあり、行き先が正しい", (lang) => {
  const links = bookingLinks(open(<LanguageProvider lang={lang}><Index /></LanguageProvider>));
  expect(links).toContain(TRIAL);
  expect(links).toContain(LINE);
});

it.each(AREA_PAGES.map((a) => a.slug))("エリアページ（%s）：体験の予約と LINE へのリンクがあり、行き先が正しい", (slug) => {
  const links = bookingLinks(open(<LanguageProvider lang="ja"><AreaPage /></LanguageProvider>, `/area/${slug}`, "/area/:slug"));
  expect(links).toContain(TRIAL);
  expect(links).toContain(LINE);
});

it("ブログ記事：記事の下の案内と、スマホ下の固定ボタンの行き先が正しい", () => {
  const post = blogPosts.find((p) => p.category !== "For Visitors")!;
  bookingLinks(open(<BlogPost />, `/blog/${post.slug}`, "/blog/:slug"));
  for (const [name, href] of [["体験トレーニングを予約する", TRIAL], ["体験を予約", TRIAL], ["LINEから予約", LINE]]) {
    for (const a of screen.getAllByRole("link", { name })) expect(a.getAttribute("href"), name).toBe(href);
  }
});
