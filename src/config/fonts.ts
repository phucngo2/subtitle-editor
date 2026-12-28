// Bundled via @fontsource; the stylesheets register the faces for the DOM preview,
// and the libass renderer receives the same files through LIBASS_FONT_URLS.
import "@fontsource/inter/400.css";
import "@fontsource/inter/700.css";
import "@fontsource/livvic/400.css";
import "@fontsource/livvic/700.css";
import notoSansLatinUrl from "@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff2?url";
import notoSansVietnameseUrl from "@fontsource/noto-sans/files/noto-sans-vietnamese-400-normal.woff2?url";
import interLatin400Url from "@fontsource/inter/files/inter-latin-400-normal.woff2?url";
import interLatin700Url from "@fontsource/inter/files/inter-latin-700-normal.woff2?url";
import interVietnamese400Url from "@fontsource/inter/files/inter-vietnamese-400-normal.woff2?url";
import interVietnamese700Url from "@fontsource/inter/files/inter-vietnamese-700-normal.woff2?url";
import livvicLatin400Url from "@fontsource/livvic/files/livvic-latin-400-normal.woff2?url";
import livvicLatin700Url from "@fontsource/livvic/files/livvic-latin-700-normal.woff2?url";
import livvicVietnamese400Url from "@fontsource/livvic/files/livvic-vietnamese-400-normal.woff2?url";
import livvicVietnamese700Url from "@fontsource/livvic/files/livvic-vietnamese-700-normal.woff2?url";

/** Used by libass for glyphs missing from the subtitle's own font. */
export const LIBASS_FALLBACK_FONT_URL = notoSansLatinUrl;

/** Fonts registered with libass so ASS styles can use the bundled families. */
export const LIBASS_FONT_URLS = [
  notoSansVietnameseUrl,
  interLatin400Url,
  interLatin700Url,
  interVietnamese400Url,
  interVietnamese700Url,
  livvicLatin400Url,
  livvicLatin700Url,
  livvicVietnamese400Url,
  livvicVietnamese700Url,
];

/** Families the preview renderer has. Other fonts fall back to Noto Sans in the preview. */
export const BUNDLED_FONT_FAMILIES = ["Inter", "Livvic", "Noto Sans"];

export const FONT_FAMILIES = [
  "Arial",
  "Arial Black",
  "Calibri",
  "Cambria",
  "Comic Sans MS",
  "Courier New",
  "Georgia",
  "Helvetica",
  "Impact",
  "Inter",
  "Livvic",
  "Noto Sans",
  "Noto Serif",
  "Roboto",
  "Tahoma",
  "Times New Roman",
  "Trebuchet MS",
  "Verdana",
];
