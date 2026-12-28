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

/** Runs in the page itself, so it works when the app's own script does not arrive.
 *  It asks for the script again, then for a fresh page once in case an update replaced the file, then says so. */
const RETRY = `
      (() => {
        const waits = [300, 1000, 3000];
        let tries = 0;
        const started = () => document.getElementById("root")?.dataset.started;
        const again = () => {
          if (started()) return;
          const script = document.createElement("script");
          script.type = "module";
          script.crossOrigin = "";
          script.src = "__APP__?retry=" + ++tries;
          script.onerror = failed;
          document.head.append(script);
        };
        const giveUp = () => {
          if (started()) return;
          const root = document.getElementById("root");
          root.innerHTML = '<main class="load-failed" role="alert"><h1>BriefReady did not load</h1><p>Check your connection, then try again.</p><button class="button primary">Try again</button></main>';
          root.querySelector("button").onclick = () => location.reload();
        };
        const freshPage = async () => {
          try {
            if (sessionStorage.getItem("briefready.reloaded")) return giveUp();
            const page = await fetch(location.pathname, { cache: "no-store" });
            if (!page.ok || started()) return giveUp();
            sessionStorage.setItem("briefready.reloaded", "1");
            location.reload();
          } catch { giveUp(); }
        };
        const failed = () => (tries < waits.length ? setTimeout(again, waits[tries]) : freshPage());
        window.appFailed = failed;
        // A request that hangs never reports an error, so ask once more. Only the first copy to arrive starts.
        setTimeout(() => { if (!started() && !tries) again(); }, 8000);
      })();
    `;

const retryScript = (): Plugin => ({
  name: "retry-script",
  apply: "build",
  enforce: "post",
  generateBundle(_, bundle) {
    const page = bundle["index.html"];
    if (page?.type !== "asset") throw new Error("retry-script: no index.html in the build");
    const html = String(page.source);
    const tag = html.match(/<script type="module" crossorigin src="([^"]+)"><\/script>/);
    if (!tag) throw new Error("retry-script: no app script in index.html");
    page.source = html.replace(tag[0], () => `<script>${RETRY.replace("__APP__", tag[1])}</script>\n    ${tag[0].replace(" src=", ' onerror="appFailed()" src=')}`);
  },
});

export default defineConfig({
  plugins: [react(), instantPage(), retryScript()],
  // In development the page and the API share one address, as they can when deployed.
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  preview: { proxy: { "/api": "http://127.0.0.1:8000" } },
});
