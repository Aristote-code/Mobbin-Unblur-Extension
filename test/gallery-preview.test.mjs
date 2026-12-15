import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";

const script = await fs.readFile(new URL("../gallery-preview.js", import.meta.url), "utf8");

test("later cards open their supplied thumbnail while native viewer links are preserved", () => {
  const thumbnail = "https://bytescale.mobbin.com/example/image/file.webp?enc=preview";
  const variants = `${thumbnail}&w=1440 1440w, ${thumbnail}&w=720 720w`;
  const dom = new JSDOM(`
    <main>
      <a href="/screens/example"><img alt="n8n screen"></a>
      <div class="pointer-events-none"><img alt="n8n screen" srcset="${variants}"></div>
    </main>`, {
    url: "https://mobbin.com/apps/n8n/version/screens",
    runScripts: "outside-only",
  });
  const { window } = dom;
  const { document } = window;
  window.HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  window.HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new window.Event("close"));
  };
  window.eval(script);

  const images = [...document.querySelectorAll("img")];
  const [nativeCard, previewCard] = images;
  const { sync } = window.ScreenClearGalleryPreview;
  assert.equal(sync(images).has(previewCard), true);
  assert.equal(sync(images).has(nativeCard), false);
  assert.equal(document.querySelectorAll(".screenclear-preview-trigger").length, 1);

  const trigger = document.querySelector(".screenclear-preview-trigger");
  trigger.click();
  const dialog = document.querySelector("dialog[open]");
  const displayedImage = dialog.querySelector("img");
  assert.equal(displayedImage.src, thumbnail + "&w=720");
  assert.equal(displayedImage.style.getPropertyValue("filter"), "blur(6px)");
  assert.equal(displayedImage.style.getPropertyPriority("filter"), "important");
  dialog.querySelector("button").click();
  assert.equal(document.querySelector("dialog"), null);

  trigger.click();
  previewCard.parentElement.remove();
  sync([nativeCard]);
  assert.equal(document.querySelector("dialog"), null);
  window.close();
});
