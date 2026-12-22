// Fills the page templates in src/ with each language in src/content and
// writes the finished pages. Run `npm run render` after editing any of them.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const read = (file) => readFileSync(join(here, file), "utf8");

/** The site's main address. Change it here and render again. */
export const SITE = "https://eduardolongen.vercel.app/";

const LANGUAGES = [
  { lang: "en", folder: "", base: "", other: "pt/" },
  { lang: "pt", folder: "pt/", base: "../", other: "../" },
];
const TEMPLATES = ["home", "portfolio", "work"];
// Addresses of the old blog. They only lead home.
const MOVED = ["blog.html", "mvc.html", "rails_routing.html", "begginers_guide.html"];

export const PAGES = [
  ...LANGUAGES.flatMap((language) =>
    TEMPLATES.map((template) => {
      const file = template === "home" ? "index.html" : `${template}.html`;
      return { ...language, template, out: language.folder + file, link: file === "index.html" ? "" : file };
    }),
  ),
  ...MOVED.map((out) => ({ ...LANGUAGES[0], template: "moved", out, link: "" })),
  { ...LANGUAGES[0], template: "404", out: "404.html", link: "" },
];

const escape = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export const readContent = (lang) => JSON.parse(read(`src/content/${lang}.json`));

export function render({ lang, folder, base, other, template, link }) {
  const content = readContent(lang);
  const values = {
    ...content,
    page: content[template],
    site: SITE,
    base,
    link,
    url: SITE + folder + link,
    otherHref: other + link || "./",
    strings: JSON.stringify(content[template]?.strings ?? {}).replace(/</g, "\\u003c"),
  };
  const look = (key) => {
    const value = key.split(".").reduce((at, part) => at?.[part], values);
    if (typeof value !== "string") throw new Error(`Missing text "${key}" in ${lang}.json`);
    return value;
  };
  return read(`src/${template}.html`)
    .replace(/\{\{> (\w+)\}\}\n?/g, (_, name) => read(`src/partials/${name}.html`))
    .replace(/\{\{\{([\w.]+)\}\}\}/g, (_, key) => look(key))
    .replace(/\{\{([\w.]+)\}\}/g, (_, key) => escape(look(key)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const page of PAGES) {
    const file = join(here, page.out);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, render(page));
    console.log(`wrote ${page.out}`);
  }
}
