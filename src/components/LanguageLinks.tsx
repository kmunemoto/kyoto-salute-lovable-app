import { Link } from "react-router-dom";
import { HTML_LANG, LANG_PATH, LANGS, type Lang } from "@/i18n/translations";

type Props = {
  /** 今見ている言語（目印を付ける） */
  current?: Lang;
  /** 並べない言語 */
  exclude?: Lang;
  /** 読み上げ用のラベル（「言語」「Language」など） */
  label: string;
  className?: string;
  listClassName?: string;
  linkClassName?: string;
  currentClassName?: string;
};

/**
 * 言語ごとのホームへのリンク。
 * 画面上部の言語メニューはボタン（クリックで移動）なので、検索エンジンや AI はたどれない。
 * ここは普通のリンク（<a href>）にして、5つの言語のページを見つけてもらえるようにする。
 */
const LanguageLinks = ({ current, exclude, label, className, listClassName, linkClassName, currentClassName }: Props) => (
  <nav aria-label={label} className={className}>
    <ul className={listClassName}>
      {LANGS.filter((l) => l.code !== exclude).map((l) => (
        <li key={l.code}>
          <Link
            to={LANG_PATH[l.code]}
            lang={HTML_LANG[l.code]}
            hrefLang={HTML_LANG[l.code]}
            aria-current={l.code === current ? "true" : undefined}
            onClick={() => window.scrollTo(0, 0)}
            className={l.code === current ? currentClassName ?? linkClassName : linkClassName}
          >
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  </nav>
);

export default LanguageLinks;
