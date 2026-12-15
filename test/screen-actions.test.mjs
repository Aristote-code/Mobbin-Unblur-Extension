import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";

const script = await fs.readFile(new URL("../screen-actions.js", import.meta.url), "utf8");
const screenURL = "https://mobbin.com/screens/385fd336-a28e-483b-92e3-2be5464cdf93";
const assetURL = "https://bytescale.mobbin.com/example/image/file.webp?enc=example";

test("PNG actions use the native viewer image and disappear when Copy is disabled", async () => {
  const dom = new JSDOM(`
    <div role="dialog" data-state="open">
      <div>
        <div data-sentry-component="ContextMenuTrigger">
          <div data-sentry-component="LetterboxedAspectRatio">
            <img data-sentry-component="CdnImg" src="${assetURL}">
          </div>
        </div>
        <div data-sentry-component="ScreenModalFooter">
          <span data-sentry-component="ScreenCopyButton"><button>Copy</button></span>
        </div>
      </div>
    </div>`, { url: screenURL, runScripts: "outside-only" });
  const { window } = dom;
  const img = window.document.querySelector("img");
  const nativeCopy = window.document.querySelector("button");
  Object.defineProperties(img, {
    complete: { value: true },
    naturalWidth: { value: 480, configurable: true },
    naturalHeight: { value: 800 },
  });
  img.getClientRects = nativeCopy.getClientRects = () => [{}];
  const png = new Blob(["test"], { type: "image/png" });
  window.fetch = async url => {
    assert.equal(url, assetURL);
    return {
      ok: true,
      headers: new Headers({ "content-type": "image/webp" }),
      blob: async () => new Blob(),
    };
  };
  window.createImageBitmap = async () => ({ width: 480, height: 800, close() {} });
  window.OffscreenCanvas = class {
    getContext() { return { drawImage() {} }; }
    async convertToBlob(options) {
      assert.equal(options.type, "image/png");
      return png;
    }
  };
  window.ClipboardItem = class {
    constructor(items) { this.items = items; }
  };
  let clipboard;
  Object.defineProperty(window.navigator, "clipboard", {
    value: { async write([item]) { clipboard = await item.items["image/png"]; } },
  });
  window.eval(script);

  const sync = window.ScreenClearScreenActions.sync;
  const controls = () => window.document.querySelector(".screenclear-screen-actions");
  sync();
  const firstControls = controls();
  sync();
  assert.equal(controls(), firstControls);
  controls().querySelector("button").click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(clipboard, png);
  assert.equal(controls().querySelector('[role="status"]').textContent, "PNG copied.");

  nativeCopy.disabled = true;
  sync();
  assert.equal(controls(), null);

  nativeCopy.disabled = false;
  Object.defineProperty(img, "naturalWidth", { value: 24 });
  sync();
  assert.equal(controls(), null);
  window.close();
});
