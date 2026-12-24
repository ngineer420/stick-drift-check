/* Run with:  node --test test/*.test.mjs
   The drift history is wired into hand-duplicated pages, so these tests read the HTML
   itself. Every page that runs the drift check loads the history, every /x/index.html
   still matches its /x.html twin, and no copy on those pages still promises that nothing
   is ever uploaded. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { NAME_MAX, PAD_MAX } from "../assets/js/history-core.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP = new Set(["assets", "tools", "test", "node_modules"]);
const MOUNT = '<div class="panel history" id="drift-history" hidden></div>';
const MODULE = '<script type="module" src="/assets/js/history.js"></script>';
const APP = /<script src="\/assets\/js\/app\.js\?v=\w+"><\/script>/;
const COPY_MOUNT = '<div class="copy-result" id="copy-result" hidden></div>';
const COPY_MODULE = /<script type="module" src="\/assets\/js\/copy\.js\?v=\w+"><\/script>/g;

function read(rel) {
  return readFileSync(join(ROOT, rel), "utf8");
}

function htmlFiles(dir = ROOT) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || SKIP.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...htmlFiles(path));
    else if (entry.name.endsWith(".html")) out.push(relative(ROOT, path));
  }
  return out.sort();
}

function count(text, needle) {
  return text.split(needle).length - 1;
}

const pages = htmlFiles();
const driftPages = pages.filter((p) => read(p).includes('id="calib-btn"'));

test("six drift pages, each shipped twice, run the drift check", () => {
  assert.equal(driftPages.length, 12, driftPages.join(", "));
});

test("every drift page mounts the history inside the tester, after the stick cards", () => {
  for (const page of driftPages) {
    const html = read(page);
    assert.equal(count(html, MOUNT), 1, page + ": mount");
    assert.equal(count(html, MODULE), 1, page + ": module");
    const tester = html.indexOf('<section id="tester"');
    const sticks = html.indexOf('<div class="sticks">');
    const mount = html.indexOf(MOUNT);
    const end = html.indexOf("</section>", tester);
    assert.ok(tester < sticks && sticks < mount && mount < end, page + ": mount position");
    const app = html.search(APP);
    assert.ok(app !== -1 && html.indexOf(MODULE) > app, page + ": module after app.js");
  }
});

test("no other page loads the history", () => {
  for (const page of pages) {
    if (driftPages.includes(page)) continue;
    assert.equal(read(page).includes("/assets/js/history.js"), false, page);
  }
});

test("every drift page mounts Copy result between the stick cards and the history", () => {
  for (const page of driftPages) {
    const html = read(page);
    assert.equal(count(html, COPY_MOUNT), 1, page + ": mount");
    assert.equal((html.match(COPY_MODULE) || []).length, 1, page + ": module");
    const mount = html.indexOf(COPY_MOUNT);
    assert.ok(html.indexOf('<div class="sticks">') < mount && mount < html.indexOf(MOUNT), page + ": mount position");
    assert.ok(html.search(COPY_MODULE) > html.search(APP), page + ": module after app.js");
    // The copied text links to this address.
    assert.match(html, /<link rel="canonical" href="https:\/\/stickdriftcheck\.com\/[a-z0-9-]+\/">/, page + ": canonical");
  }
});

test("no other page loads Copy result", () => {
  for (const page of pages) {
    if (driftPages.includes(page)) continue;
    assert.equal(/copy\.js|copy-result/.test(read(page)), false, page);
  }
});

test("Copy result sends nothing over the network", () => {
  for (const file of ["assets/js/copy.js", "assets/js/copy-core.js"]) {
    assert.doesNotMatch(read(file), /\bfetch\b|XMLHttpRequest|sendBeacon|WebSocket|EventSource|sch3ma\.js/, file);
  }
});

test("a versioned asset has one version, on every page that loads it", () => {
  let last = "";
  for (const asset of ["css/styles.css", "js/app.js", "js/copy.js"]) {
    const found = new Set();
    for (const page of pages) {
      for (const [, query] of read(page).matchAll(new RegExp('"/assets/' + asset.replace(".", "\\.") + '([^"]*)"', "g"))) {
        found.add(query);
      }
    }
    assert.equal(found.size, 1, asset + ": " + [...found].join(", "));
    last = [...found][0];
    assert.match(last, /^\?v=\w+$/, asset);
  }
  assert.ok(read("assets/js/copy.js").includes('from "./copy-core.js' + last + '"'), "copy.js imports copy-core.js with its own version");
});

test("every /x/index.html matches its /x.html twin byte for byte", () => {
  let pairs = 0;
  for (const page of pages) {
    if (!page.endsWith("/index.html")) continue;
    const flat = page.slice(0, -"/index.html".length) + ".html";
    if (!existsSync(join(ROOT, flat))) continue;
    pairs++;
    assert.equal(read(page), read(flat), page + " differs from " + flat);
  }
  assert.equal(pairs, 10, "twin pairs: the six drift pages and the four other tools");
});

test("no copy on a page with Save still says nothing is ever uploaded", () => {
  const promise = /nothing is uploaded|nothing uploaded|Nothing you do|no controller data (ever )?leaves your (device|browser)\./i;
  for (const page of [...driftPages, "index.html", "terms.html", "privacy.html"]) {
    assert.equal(promise.test(read(page)), false, page);
  }
});

test("the Save link lands on the privacy section that lists what is stored", () => {
  const privacy = read("privacy.html");
  assert.ok(privacy.includes('id="drift-history"'));
  for (const word of ["Save this check", "Delete this controller", "Delete all my data", "30 days"]) {
    assert.ok(privacy.includes(word), "privacy.html names " + word);
  }
  assert.ok(read("assets/js/history.js").includes('"/privacy.html#drift-history"'));
});

test("app.js announces the result that history.js listens for", () => {
  assert.ok(read("assets/js/app.js").includes('new CustomEvent("sdc:drift"'));
  assert.ok(read("assets/js/history.js").includes('addEventListener("sdc:drift"'));
});

test("the setup script and the page agree on the field limits", () => {
  const setup = read("tools/sch3ma_setup.mjs");
  assert.equal(Number(/\bname: \{[^}]*maxLength: (\d+)/.exec(setup)[1]), NAME_MAX);
  assert.equal(Number(/\bpad: \{[^}]*maxLength: (\d+)/.exec(setup)[1]), PAD_MAX);
  assert.match(setup, /controller: \{[^}]*on_delete: "cascade"/);
  assert.match(setup, /callback_url: "https:\/\/stickdriftcheck\.com\/signin\.html"/);
});

test("the sign-in page stays out of search and out of the sitemap", () => {
  assert.match(read("signin.html"), /<meta name="robots" content="noindex, nofollow">/);
  assert.equal(read("sitemap.xml").includes("signin"), false);
});

/* ================ the privacy policy points at something real ================

   The policy used to end with "Questions about this policy can be sent to the
   site owner via the contact link in the footer." There was no contact link in
   any footer, so the sentence was false from the day it was written.

   The address is written with HTML numeric character references, so the source
   bytes carry no plain address for a crawler to grep. A browser decodes them
   while parsing, which is why these assertions decode them too. */

const CONTACT = "hello@goodbotbad.bot";

function decodeEntities(text) {
  return text.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

test("every footer carries a working contact link", () => {
  for (const rel of pages) {
    const footer = (read(rel).match(/<div class="footer-links">[\s\S]*?<\/div>/) || [])[0];
    assert.ok(footer, `${rel} has no footer-links block`);
    const decoded = decodeEntities(footer);
    assert.ok(decoded.includes(`mailto:${CONTACT}`), `${rel}: no contact link in the footer`);
    assert.match(decoded, />Contact</, `${rel}: the contact link is not labelled`);
  }
});

test("the address is not sitting in the source as plain text", () => {
  // Light obfuscation only. It stops a crawler that greps the HTML. It does not
  // pretend to stop one that runs a browser, and it must never cost a real
  // visitor the link.
  for (const rel of pages) {
    assert.ok(!read(rel).includes(CONTACT), `${rel}: plain address in the source`);
  }
});

test("the privacy policy's contact claim is accurate", () => {
  const html = read("privacy.html");
  const section = (html.match(/<h2>Contact<\/h2>[\s\S]*?<\/p>/) || [""])[0];
  const plain = decodeEntities(section.replace(/<[^>]+>/g, " "));
  assert.ok(plain.includes(CONTACT), "the policy does not name the address");
  assert.match(plain, /footer/i, "the policy does not mention the footer");
  assert.doesNotMatch(html, /contact link in the footer\.\s*<\/p>/,
    "the old sentence, which pointed at a link that did not exist, is back");
});
