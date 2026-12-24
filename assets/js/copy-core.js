/* stickdriftcheck.com — the text that Copy result puts on the clipboard, without the DOM
   and without the network. copy.js shows the button, and test/copy-core.test.mjs pins the
   wording. */

import { verdict } from "./history-core.js";

// The model name inside a raw Gamepad id. Chrome adds "(STANDARD GAMEPAD Vendor: 045e
// Product: 02ea)" or "(XInput STANDARD GAMEPAD)" after it, Firefox puts "045e-02ea-" in
// front, without padding the hex on every system. Safari writes that form too, or
// "Name Extended Gamepad". Its other ending, a plain " Gamepad", stays: a product can have
// that word in its name, and the id does not say which browser wrote it.
export function controllerName(id) {
  return String(id || "")
    .replace(/\s*\((?:XInput\s+)?(?:STANDARD GAMEPAD\s*)?(?:Vendor:[^)]*)?\)/gi, "")
    .replace(/^\s*[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, "")
    .replace(/(^|\s)Extended Gamepad\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim() || "Unknown controller";
}

// `sticks` is [{ label, magnitude }]. A stick without a finite magnitude was not measured,
// and it never gets a verdict. With no measured stick there is no result, so the text is
// empty.
//
// Each line except the last ends in two spaces, the Markdown line break. Without them
// Reddit joins the lines into one paragraph. Other places do not show them.
export function resultText({ pad, sticks, threshold, url }) {
  if (!sticks.some((s) => Number.isFinite(s.magnitude))) return "";
  return [
    "Controller: " + controllerName(pad),
    ...sticks.map(({ label, magnitude }) => label + ": " + (Number.isFinite(magnitude)
      ? verdict(magnitude, threshold) + ", offset " + magnitude.toFixed(3)
      : "not measured")),
    "Drift threshold: " + threshold.toFixed(2),
    "Tested at " + url,
  ].join("  \n");
}
