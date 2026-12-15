import { build } from "vite";
import { writeFile, mkdir, readFile } from "node:fs/promises";

// Single static document. No localhost or cache priming required.
const result = await build({
  mode: "offline",
  build: {
    write: false,
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const output = (Array.isArray(result) ? result[0] : result).output;
const files = output.filter((item) => item.type === "chunk");
if (files.length !== 1) throw Error("Unexpected code splitting");
const css = output.find((item) => item.fileName.endsWith(".css")).source;
const icon = output.find((item) => item.fileName.endsWith(".png")).source;
const notices = [await readFile("LICENSE", "utf8")];
for (const name of [
  "three",
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "gan-web-bluetooth",
  "rxjs",
  "aes-js",
  "tslib",
]) {
  const path = "node_modules/" + name + "/LICENSE";
  const license = await readFile(path, "utf8").catch(() => readFile(path + ".txt", "utf8"));
  notices.push(name + "\n" + license);
}
const html = output
  .find((item) => item.fileName === "index.html")
  .source.replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/g, "")
  .replace(/<link[^>]+(?:stylesheet|modulepreload)[^>]*>/g, "")
  .replace(
    /<link[^>]+rel="icon"[^>]*>/,
    () => '<link rel="icon" href="data:image/png;base64,' + Buffer.from(icon).toString("base64") + '">',
  )
  .replace(
    "</head>",
    () =>
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; worker-src blob: data:; connect-src 'none'; media-src blob:; object-src 'none'\"><style>" +
      css +
      "</style></head>",
  )
  .replace(
    "</body>",
    () => '<script type="module">' + files[0].code.replace(/<\/script/gi, "<\\/script") + "</script></body>",
  );
await mkdir("offline", { recursive: true });
await writeFile("offline/Cuber.html", html + "\n<!--\n" + notices.join("\n\n").replaceAll("--", "- -") + "\n-->");
