import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const panelDir = resolve(__dirname, "..");
const entryFile = resolve(panelDir, "src", "main.tsx");
const distDir = resolve(panelDir, "dist-cep");
const assetsDir = resolve(distDir, "assets");

rmSync(distDir, { recursive: true, force: true });
mkdirSync(assetsDir, { recursive: true });

await build({
  entryPoints: [entryFile],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome58"],
  outfile: resolve(assetsDir, "app.js"),
  sourcemap: false,
  minify: false,
  jsx: "automatic",
  loader: {
    ".css": "css",
  },
  define: {
    "process.env.NODE_ENV": '"production"',
  },
});

const cssPath = resolve(assetsDir, "app.css");
const hasCss = existsSync(cssPath);

const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Illustrator Helper Panel</title>
    ${hasCss ? '<link rel="stylesheet" href="./assets/app.css" />' : ""}
  </head>
  <body>
    <div id="root"></div>
    <script>
      (function () {
        if (typeof window === "undefined" || window.CSInterface) {
          return;
        }

        function CSInterface() {}

        CSInterface.prototype.evalScript = function (script, callback) {
          if (window.__adobe_cep__ && typeof window.__adobe_cep__.evalScript === "function") {
            window.__adobe_cep__.evalScript(script, callback || function () {});
            return;
          }

          if (typeof callback === "function") {
            callback('{"ok":false,"data":null,"error":"CEP runtime not available."}');
          }
        };

        window.CSInterface = CSInterface;
      }());
    </script>
    <script src="./assets/app.js"></script>
  </body>
</html>
`;

writeFileSync(resolve(distDir, "index.html"), html, "utf-8");
