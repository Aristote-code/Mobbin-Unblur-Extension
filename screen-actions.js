(() => {
  "use strict";

  const footerSelector = '[data-sentry-component="ScreenModalFooter"]';
  const imageSelector = '[data-sentry-component="ContextMenuTrigger"] [data-sentry-component="LetterboxedAspectRatio"] img[data-sentry-component="CdnImg"]';

  function currentScreen() {
    const screenId = location.pathname.match(/^\/screens\/([a-f0-9-]{36})\/?$/i)?.[1];
    if (!screenId) return null;
    const dialog = document.querySelector('[role="dialog"][data-state="open"], [role="dialog"]:not([data-state])');
    const footer = dialog?.querySelector(footerSelector);
    const img = footer?.parentElement.querySelector(imageSelector);
    const copy = footer?.querySelector('[data-sentry-component="ScreenCopyButton"] button');
    if (!img || !copy || copy.textContent.trim() !== "Copy" ||
        copy.closest('[disabled], [aria-disabled="true"], [hidden], [inert]') ||
        !copy.getClientRects().length || !img.getClientRects().length ||
        !img.complete || img.naturalWidth < 256 || img.naturalHeight < 256) return null;
    const url = new URL(img.currentSrc || img.src, document.baseURI);
    if (url.origin !== "https://bytescale.mobbin.com") return null;
    return { screenId, footer, img, url: url.href };
  }

  async function pngFor(screen) {
    const response = await fetch(screen.url, {
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
      throw new Error("Screenshot image unavailable.");
    }
    const bitmap = await createImageBitmap(await response.blob());
    try {
      if (bitmap.width < 256 || bitmap.height < 256 || bitmap.width * bitmap.height > 32000000) {
        throw new Error("Screenshot dimensions are unsupported.");
      }
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      canvas.getContext("2d").drawImage(bitmap, 0, 0);
      const png = await canvas.convertToBlob({ type: "image/png" });
      const latest = currentScreen();
      if (latest?.screenId !== screen.screenId || latest.img !== screen.img || latest.url !== screen.url) {
        throw new Error("Screenshot changed.");
      }
      return png;
    } finally {
      bitmap.close();
    }
  }

  function download(png, screenId) {
    const url = URL.createObjectURL(png);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mobbin-${screenId}.png`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  let controls;
  let displayedScreen;

  function sync() {
    const screen = currentScreen();
    if (screen?.screenId === displayedScreen?.screenId &&
        screen?.footer === displayedScreen?.footer &&
        screen?.img === displayedScreen?.img &&
        screen?.url === displayedScreen?.url && controls?.isConnected) return;
    controls?.remove();
    displayedScreen = screen;
    if (!screen) return;

    controls = document.createElement("div");
    controls.className = "screenclear-screen-actions";
    const status = document.createElement("span");
    status.setAttribute("role", "status");
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy PNG";
    const save = document.createElement("button");
    save.type = "button";
    save.textContent = "Download PNG";
    controls.append(copy, save, status);
    screen.footer.append(controls);

    async function run(action) {
      const selected = currentScreen();
      if (selected?.screenId !== screen.screenId || selected.img !== screen.img ||
          selected.url !== screen.url) return;
      copy.disabled = save.disabled = true;
      status.textContent = "Preparing PNG…";
      try {
        if (action === "copy") {
          if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
            throw new Error("Image clipboard unavailable.");
          }
          const png = pngFor(screen);
          // Start the clipboard write inside the click gesture. Encoding can finish later.
          await Promise.all([
            png,
            Promise.resolve().then(() => navigator.clipboard.write([
              new ClipboardItem({ "image/png": png })
            ]))
          ]);
          status.textContent = "PNG copied.";
        } else {
          download(await pngFor(screen), screen.screenId);
          status.textContent = "Download started.";
        }
      } catch {
        status.textContent = action === "copy"
          ? "Couldn’t copy the PNG. Try Download PNG."
          : "Couldn’t download the PNG.";
      } finally {
        copy.disabled = save.disabled = false;
      }
    }

    copy.addEventListener("click", () => run("copy"));
    save.addEventListener("click", () => run("download"));
  }

  globalThis.ScreenClearScreenActions = { sync, imageSelector };
})();
