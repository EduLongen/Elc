import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { PAGES, readContent, render } from "../build.mjs";

const root = join(import.meta.dirname, "..");
const keys = (value, path = "") =>
  typeof value === "object" ? Object.entries(value).flatMap(([k, v]) => keys(v, `${path}.${k}`)) : [path];

test("both languages have the same texts", () => {
  assert.deepEqual(keys(readContent("pt")).sort(), keys(readContent("en")).sort());
});

for (const page of PAGES) {
  test(`${page.out} is up to date`, () => {
    assert.equal(readFileSync(join(root, page.out), "utf8"), render(page), "run `npm run render`");
  });

  test(`${page.out} only links to files that exist`, () => {
    for (const [, link] of render(page).matchAll(/(?:href|src)="(?!https?:)([^"#]+)"/g)) {
      const file = join(root, dirname(page.out), link);
      assert.ok(existsSync(link.endsWith("/") ? join(file, "index.html") : file), link);
    }
  });
}

test("the old blog addresses lead to the home page", () => {
  for (const out of ["blog.html", "mvc.html", "rails_routing.html", "begginers_guide.html"]) {
    const page = PAGES.find((p) => p.out === out);
    assert.ok(page, `${out} is missing`);
    assert.match(render(page), /<meta http-equiv="refresh" content="0; url=\.\/">/);
    assert.match(render(page), /<a href="\.\/">/);
  }
});

test("the front page hides its plain-text name before the first paint, and only brings it back if 3D fails", () => {
  for (const out of ["index.html", "pt/index.html"]) {
    const [head] = render(PAGES.find((p) => p.out === out)).split("<body");
    assert.match(head, /<script>document\.documentElement\.classList\.add\("blocks"\)<\/script>/, out);
    const [scene] = head.match(/<script[^>]*home\.js"[^>]*>/);
    assert.match(scene, /onerror="document\.documentElement\.classList\.remove\('blocks'\)"/, out);
  }
});

test("the not-found page works at any depth, so it uses no relative links", () => {
  const page = PAGES.find((p) => p.out === "404.html");
  assert.ok(page, "404.html is missing");
  const links = [...render(page).matchAll(/(?:href|src)="([^"]+)"/g)].map(([, link]) => link);
  assert.ok(links.includes("/"));
  for (const link of links) assert.match(link, /^(\/|https:|data:)/);
});

test("the share image has the size the pages state", () => {
  const png = readFileSync(join(root, "assets/img/share.png"));
  const head = readFileSync(join(root, "src/partials/head.html"), "utf8");
  const stated = ["width", "height"].map((side) => Number(head.match(`og:image:${side}" content="(\\d+)"`)[1]));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], stated);
});
