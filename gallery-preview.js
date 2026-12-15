(() => {
  "use strict";

  const galleryRoute = /^\/apps\/[^/]+\/[^/]+\/screens\/?$/;
  const controls = new Map();
  let active;

  function previewSource(img) {
    if (!galleryRoute.test(location.pathname) ||
        !img.closest("main") || !img.alt.endsWith(" screen") ||
        img.closest('a, button, [role="button"], [role="dialog"]')) return null;

    const wrapper = img.closest("picture")?.parentElement ?? img.parentElement;
    if (!wrapper?.classList.contains("pointer-events-none")) return null;

    // Use only the smallest thumbnail Mobbin actually supplied to this card.
    const variants = [...(img.getAttribute("srcset") ?? "")
      .matchAll(/(?:^|,)\s*(https:\/\/[^\s,]+)\s+(\d+)w(?=\s*(?:,|$))/g)];
    const match = variants.sort((a, b) => Number(a[2]) - Number(b[2]))[0];
    if (!match) return null;
    const url = URL.parse(match[1]);
    if (url?.origin !== "https://bytescale.mobbin.com" || !url.searchParams.has("enc")) return null;
    return url.href;
  }

  function showPreview(img, src) {
    const dialog = document.createElement("dialog");
    dialog.className = "screenclear-gallery-preview";
    dialog.setAttribute("aria-label", img.alt + " preview");
    const header = document.createElement("div");
    const title = document.createElement("span");
    title.textContent = "Screenshot preview";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "Close";
    close.autofocus = true;
    header.append(title, close);

    const image = document.createElement("img");
    image.alt = img.alt + " preview";
    image.draggable = false;
    // Mobbin’s global image styles can override the extension stylesheet.
    image.style.setProperty("filter", "blur(6px)", "important");
    image.src = src;
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = "Full screenshot requires Mobbin access.";
    image.addEventListener("error", () => {
      image.hidden = true;
      status.textContent = "Mobbin’s preview could not be loaded.";
    });

    dialog.append(header, image, status);
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (active?.dialog === dialog) active = undefined;
    }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    active = { dialog, img, src };
  }

  function sync(images) {
    const previews = new Set();
    for (const img of images) {
      const src = previewSource(img);
      const wrapper = img.closest("picture")?.parentElement ?? img.parentElement;
      if (!src || !wrapper) continue;
      previews.add(img);
      const previous = controls.get(img);
      if (previous?.parentElement === wrapper) continue;
      previous?.remove();
      const button = document.createElement("button");
      button.className = "screenclear-preview-trigger";
      button.type = "button";
      button.textContent = "Open preview";
      button.setAttribute("aria-haspopup", "dialog");
      button.addEventListener("click", () => {
        const source = previewSource(img);
        if (source && !active) showPreview(img, source);
      });
      wrapper.append(button);
      controls.set(img, button);
    }
    for (const [img, button] of controls) {
      if (previews.has(img)) continue;
      button.remove();
      controls.delete(img);
    }
    if (active && (!previews.has(active.img) || previewSource(active.img) !== active.src)) {
      active.dialog.close();
    }
    return previews;
  }

  globalThis.ScreenClearGalleryPreview = { sync };
})();
