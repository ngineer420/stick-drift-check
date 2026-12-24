/* stickdriftcheck.com — the Copy result button. Loaded as a module on the drift pages,
   after app.js.

   app.js announces each finished check as an "sdc:drift" window event, with a null detail
   when no result is on screen. The button shows only while there is a result. The text goes
   to the visitor's clipboard and nowhere else: this module sends no request.

   The status line here is separate from #live-status, because app.js is the only writer of
   that one. */

import { resultText } from "./copy-core.js?v=20261224";

const mount = document.getElementById("copy-result");

function build() {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Copy result";

  const status = document.createElement("p");
  status.className = "copy-status";
  status.setAttribute("role", "status");

  const box = document.createElement("textarea");
  box.className = "copy-text";
  box.readOnly = true;
  box.rows = 7;
  box.hidden = true;
  box.setAttribute("aria-label", "Drift result to copy");

  mount.append(button, status, box);

  // The canonical link is the clean address on both copies of a page, without a query.
  const url = document.querySelector('link[rel="canonical"]').href;
  let text = "";
  let turn = 0;    // rises with each result and each press; older answers are dropped
  let timer = 0;

  function clear() {
    turn++;
    clearTimeout(timer);
    status.textContent = "";
    box.hidden = true;
  }

  // The gap after clear() lets a screen reader hear the same sentence a second time.
  function say(message) {
    clearTimeout(timer);
    timer = setTimeout(() => { status.textContent = message; }, 60);
  }

  function copyByHand() {
    box.hidden = false;
    box.focus();
    box.select();
    let copied = false;
    try { copied = document.execCommand("copy"); } catch { /* the text stays selected */ }
    if (copied) {
      box.hidden = true;
      button.focus();
      say("Copied. Paste it into your post.");
    } else {
      say("Your browser blocked the copy. The text is selected, so you can copy it yourself.");
    }
  }

  button.addEventListener("click", async () => {
    clear();
    const mine = turn;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // No clipboard API on this browser, or it refused.
      if (mine === turn) copyByHand();
      return;
    }
    if (mine === turn) say("Copied. Paste it into your post.");
  });

  window.addEventListener("sdc:drift", ({ detail }) => {
    clear();
    text = detail ? resultText({ pad: detail.pad, sticks: detail.sticks, threshold: detail.threshold, url }) : "";
    box.value = text;
    mount.hidden = text === "";
  });
}

if (mount) build();
