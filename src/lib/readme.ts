const DARK_ONLY = /#gh-dark-mode-only$/;

function resolve(value: string, base: string): string | null {
  try {
    const url = new URL(value, base);
    return /^(https?|mailto):$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * GitHub already sanitizes this HTML. We drop active content again before
 * injecting it, and make relative links and images work outside github.com.
 */
export function prepareReadme(html: string, owner: string, repo: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const path = doc.querySelector("[data-path]")?.getAttribute("data-path") ?? "";
  const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
  const linkBase = `https://github.com/${owner}/${repo}/blob/HEAD/${folder}`;
  const imageBase = `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/${folder}`;

  doc
    .querySelectorAll(
      "script, style, iframe, object, embed, form, link, meta, base, source[media*='dark']",
    )
    .forEach((element) => element.remove());

  // Heading permalinks: keep the jump target, drop the icon.
  doc.querySelectorAll("a.anchor").forEach((anchor) => {
    if (anchor.id && anchor.parentElement) {
      anchor.parentElement.id = anchor.id;
    }
    anchor.remove();
  });

  doc.querySelectorAll("*").forEach((element) => {
    for (const { name } of Array.from(element.attributes)) {
      if (name.startsWith("on") || name === "style") {
        element.removeAttribute(name);
      }
    }
  });

  doc.querySelectorAll("a").forEach((link) => {
    const href = link.getAttribute("href") ?? link.getAttribute("xlink:href");
    link.removeAttribute("xlink:href");
    if (!href) return;

    if (href.startsWith("#")) {
      const prefixed = `user-content-${href.slice(1)}`;
      let id = prefixed;
      try {
        id = decodeURIComponent(prefixed);
      } catch {
        // Malformed escape: compare the raw value.
      }
      if (doc.getElementById(id)) {
        link.setAttribute("href", `#${prefixed}`);
      }
      return;
    }

    // "/x" means the repository root on GitHub, not the site root.
    const target = resolve(
      /^\/(?!\/)/.test(href)
        ? `https://github.com/${owner}/${repo}/blob/HEAD${href}`
        : href,
      linkBase,
    );
    if (!target) {
      link.removeAttribute("href");
      return;
    }
    link.setAttribute("href", target);
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
  });

  const resolveImage = (value: string): string | null =>
    resolve(
      /^\/(?!\/)/.test(value)
        ? `https://raw.githubusercontent.com/${owner}/${repo}/HEAD${value}`
        : value,
      imageBase,
    )?.replace(
      /^(https:\/\/github\.com\/[^/]+\/[^/]+)\/blob\//,
      "$1/raw/",
    ) ?? null;

  doc.querySelectorAll("img, video, source").forEach((media) => {
    const src = media.getAttribute("src");
    if (src && DARK_ONLY.test(src)) {
      media.remove();
      return;
    }
    if (src) {
      media.setAttribute("src", resolveImage(src) ?? "");
    }

    const srcset = media.getAttribute("srcset");
    if (srcset) {
      const [url, ...descriptor] = srcset.split(",")[0].trim().split(/\s+/);
      media.setAttribute(
        "srcset",
        [resolveImage(url) ?? "", ...descriptor].join(" "),
      );
    }
    if (media.tagName === "IMG") {
      media.setAttribute("loading", "lazy");
    }
  });

  return doc.body.innerHTML;
}
