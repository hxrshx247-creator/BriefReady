import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Puts the stylesheet inside the page and asks for both fonts at once. The page then paints
 *  in one request and can never appear without its styling. */
const instantPage = (): Plugin => ({
  name: "instant-page",
  apply: "build",
  enforce: "post",
  generateBundle(_, bundle) {
    const page = bundle["index.html"];
    const css = Object.values(bundle).find((f) => f.type === "asset" && f.fileName.endsWith(".css"));
    const fonts = Object.keys(bundle).filter((name) => /-latin-wght-normal.*\.woff2$/.test(name));
    if (page?.type !== "asset" || css?.type !== "asset" || fonts.length !== 2) throw new Error("instant-page: a file is missing from the build");
    const link = /<link rel="stylesheet"[^>]*>/;
    const html = String(page.source);
    if (!link.test(html)) throw new Error("instant-page: no stylesheet link in index.html");
    const preload = fonts.map((font) => `<link rel="preload" href="/${font}" as="font" type="font/woff2" crossorigin>\n    `).join("");
    page.source = html.replace(link, () => `${preload}<style>${String(css.source).trim()}</style>`);
    delete bundle[css.fileName];
  },
});

export default defineConfig({
  plugins: [react(), instantPage()],
  // In development the page and the API share one address, as they can when deployed.
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  preview: { proxy: { "/api": "http://127.0.0.1:8000" } },
});
