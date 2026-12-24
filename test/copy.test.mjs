/* Run with:  node --test test/*.test.mjs
   The Copy result button, on a stub of the few DOM calls that copy.js makes. */

import test from "node:test";
import assert from "node:assert/strict";

function node(tag) {
  const on = {};
  return {
    tag, hidden: false, textContent: "", value: "", children: [], focused: 0, selected: 0,
    setAttribute() {},
    append(...kids) { this.children.push(...kids); },
    addEventListener(type, fn) { on[type] = fn; },
    press() { return on.click(); },
    focus() { this.focused++; },
    select() { this.selected++; },
  };
}

const mount = node("div");
mount.hidden = true;
let execCopies = false;
let clipboard;
const listeners = {};

globalThis.document = {
  getElementById: (id) => (id === "copy-result" ? mount : null),
  querySelector: () => ({ href: "https://stickdriftcheck.com/stick-drift-test/" }),
  createElement: node,
  execCommand: () => execCopies,
};
globalThis.window = { addEventListener(type, fn) { listeners[type] = fn; } };
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { get clipboard() { return clipboard; } } });

await import("../assets/js/copy.js");
const [button, status, box] = mount.children;

const announce = (detail) => listeners["sdc:drift"]({ detail });
const result = (magnitude) => ({ pad: "Some Pad", threshold: 0.08, sticks: [{ label: "Stick", magnitude }] });
const settle = () => new Promise((r) => setTimeout(r, 100)); // longer than the gap in say()

test("the row shows with a result and hides without one", () => {
  assert.equal(mount.hidden, true);
  announce(result(0.2));
  assert.equal(mount.hidden, false);
  announce(null);
  assert.equal(mount.hidden, true);
  announce(result(NaN));
  assert.equal(mount.hidden, true);
});

test("a press copies the result on screen and says so", async () => {
  const copied = [];
  clipboard = { writeText: async (text) => { copied.push(text); } };
  announce(result(0.2));
  await button.press();
  await settle();
  assert.equal(copied.length, 1);
  assert.match(copied[0], /Stick: DRIFT, offset 0\.200/);
  assert.match(status.textContent, /^Copied\./);
  assert.equal(box.hidden, true);
});

test("a missing or refused clipboard opens the box with the text selected", async () => {
  for (const blocked of [undefined, { writeText: () => Promise.reject(new Error("no")) }]) {
    clipboard = blocked;
    announce(result(0.2));
    assert.equal(box.hidden, true);
    const before = box.selected;
    await button.press();
    await settle();
    assert.equal(box.hidden, false);
    assert.equal(box.selected, before + 1);
    assert.match(box.value, /Stick: DRIFT/);
    assert.match(status.textContent, /blocked the copy/);
  }
});

test("the older copy command closes the box when it works", async () => {
  clipboard = undefined;
  execCopies = true;
  announce(result(0.2));
  await button.press();
  await settle();
  execCopies = false;
  assert.equal(box.hidden, true);
  assert.match(status.textContent, /^Copied\./);
});

test("a clipboard answer that arrives after the result changed is dropped", async () => {
  for (const answer of ["resolve", "reject"]) {
    let late;
    clipboard = { writeText: () => new Promise((resolve, reject) => { late = { resolve, reject }; }) };
    announce(result(0.2));
    const press = button.press();
    announce(result(0.01));
    late[answer](new Error("late"));
    await press;
    await settle();
    assert.equal(status.textContent, "", answer);
    assert.equal(box.hidden, true, answer);
  }
});
