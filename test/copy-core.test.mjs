/* Run with:  node --test test/*.test.mjs
   The text that Copy result puts on the clipboard. */

import test from "node:test";
import assert from "node:assert/strict";
import { controllerName, resultText } from "../assets/js/copy-core.js";

const URL = "https://stickdriftcheck.com/stick-drift-test/";
const XBOX = "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02ea)";

function textFor(sticks, extra) {
  return resultText({ pad: XBOX, sticks, threshold: 0.08, url: URL, ...extra });
}

test("two sticks: a line each, and a Markdown line break after every line but the last", () => {
  assert.equal(textFor([
    { label: "Left stick", magnitude: 0.1532 },
    { label: "Right stick", magnitude: 0.0118 },
  ]), [
    "Controller: Xbox Wireless Controller  ",
    "Left stick: DRIFT, offset 0.153  ",
    "Right stick: PASS, offset 0.012  ",
    "Drift threshold: 0.08  ",
    "Tested at https://stickdriftcheck.com/stick-drift-test/",
  ].join("\n"));
});

test("a single Joy-Con gets one stick line", () => {
  const url = "https://stickdriftcheck.com/joy-con-drift-test/";
  assert.equal(textFor([{ label: "Joy-Con (L) stick", magnitude: 0.02 }], {
    pad: "Joy-Con (L) (STANDARD GAMEPAD Vendor: 057e Product: 2006)", url,
  }), [
    "Controller: Joy-Con (L)  ",
    "Joy-Con (L) stick: PASS, offset 0.020  ",
    "Drift threshold: 0.08  ",
    "Tested at " + url,
  ].join("\n"));
});

test("a stick that was not measured says so, and never shows as PASS", () => {
  for (const magnitude of [null, undefined, NaN, Infinity]) {
    const text = textFor([
      { label: "Left stick", magnitude: 0.2 },
      { label: "Right stick", magnitude },
    ]);
    assert.match(text, /^Right stick: not measured {2}$/m, String(magnitude));
    assert.doesNotMatch(text, /PASS/, String(magnitude));
  }
});

test("no measured stick gives no text", () => {
  assert.equal(textFor([]), "");
  assert.equal(textFor([{ label: "Left stick", magnitude: null }, { label: "Right stick", magnitude: NaN }]), "");
});

test("the threshold itself passes, and anything above it drifts", () => {
  assert.match(textFor([{ label: "Stick", magnitude: 0.08 }]), /Stick: PASS, offset 0\.080/);
  assert.match(textFor([{ label: "Stick", magnitude: 0.0811 }]), /Stick: DRIFT, offset 0\.081/);
});

test("the controller name loses what each browser adds to it", () => {
  const cases = [
    [XBOX, "Xbox Wireless Controller"],
    ["Wireless Controller (Vendor: 054c Product: 09cc)", "Wireless Controller"],
    ["Xbox 360 Controller (XInput STANDARD GAMEPAD)", "Xbox 360 Controller"],
    ["Some Pad (STANDARD GAMEPAD)", "Some Pad"],
    ["045e-02ea-Xbox Wireless Controller", "Xbox Wireless Controller"],
    ["79-6-Generic   USB  Joystick ", "Generic USB Joystick"],
    ["057e-2007-Joy-Con (R)", "Joy-Con (R)"],
    ["DualSense Wireless Controller Extended Gamepad", "DualSense Wireless Controller"],
    ["DualSense Wireless Controller", "DualSense Wireless Controller"],
    ["Generic Gamepad", "Generic Gamepad"],
  ];
  for (const [id, name] of cases) assert.equal(controllerName(id), name, id);
});

test("a controller with no usable name is called unknown", () => {
  for (const id of ["", "   ", null, undefined, "(STANDARD GAMEPAD Vendor: 0000 Product: 0000)", "045e-02ea-", " Extended Gamepad"]) {
    assert.equal(controllerName(id), "Unknown controller", String(id));
  }
  assert.match(textFor([{ label: "Stick", magnitude: 0.01 }], { pad: "" }), /^Controller: Unknown controller {2}$/m);
});
