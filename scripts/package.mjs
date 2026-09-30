// Builds dataharvest-<version>.zip with only the files Chrome needs (for the Web Store upload).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("manifest.json", "utf8"));
const files = ["manifest.json", "background.js", "extractor.js", "exporters.js", "popup.html", "popup.js", "popup.css", "icons"];
const out = `dataharvest-${version}.zip`;
if (process.platform === "win32") {
  execFileSync("powershell", ["-NoProfile", "-Command", `Compress-Archive -Force -Path ${files.join(",")} -DestinationPath ${out}`], { stdio: "inherit" });
} else {
  execFileSync("zip", ["-r", out, ...files], { stdio: "inherit" });
}
console.log(`Created ${out}`);
