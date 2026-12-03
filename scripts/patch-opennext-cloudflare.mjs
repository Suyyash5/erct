import fs from "node:fs";
import path from "node:path";

const pluginPath = path.resolve(
  process.cwd(),
  "node_modules/@opennextjs/cloudflare/dist/cli/build/patches/plugins/next-server.js"
);

if (!fs.existsSync(pluginPath)) {
  console.log("[patch-opennext-cloudflare] @opennextjs/cloudflare not installed yet; skipping.");
  process.exit(0);
}

let contents = fs.readFileSync(pluginPath, "utf8");

if (
  contents.includes("disableMiddlewareConfigRule") &&
  contents.includes("getMiddlewareConfig($$$PARAMS)")
) {
  console.log("[patch-opennext-cloudflare] getMiddlewareConfig patch already applied.");
  process.exit(0);
}

// Clean up any prior malformed replacement if present
contents = contents.replace(
  /\n\s*contents = patchCode\(contents, disableMiddlewareConfigRule\);/g,
  ""
);
contents = contents.replace(
  /export const disableMiddlewareConfigRule = `[\s\S]*?`;\n/g,
  ""
);

const callAnchor = "contents = patchCode(contents, disableNodeMiddlewareRule);";
const ruleAnchor = "export const disableNodeMiddlewareRule = `";

if (!contents.includes(callAnchor) || !contents.includes(ruleAnchor)) {
  console.warn("[patch-opennext-cloudflare] Expected anchor not found; skipping.");
  process.exit(0);
}

const ruleDefinition = [
  "export const disableMiddlewareConfigRule = `",
  "rule:",
  "  pattern:",
  "    selector: method_definition",
  '    context: "class { getMiddlewareConfig($$$PARAMS) { $$$_ } }"',
  "fix: |-",
  "  getMiddlewareConfig($$$PARAMS) {",
  "    // patched by open next",
  "  }",
  "`;",
].join("\n");

// Use function replacers so `$$$` is never collapsed by String.prototype.replace.
contents = contents.replace(
  callAnchor,
  () => `${callAnchor}\n                contents = patchCode(contents, disableMiddlewareConfigRule);`
);

contents = contents.replace(ruleAnchor, () => `${ruleDefinition}\n${ruleAnchor}`);

fs.writeFileSync(pluginPath, contents, "utf8");
console.log("[patch-opennext-cloudflare] Applied Next.js 16.5 getMiddlewareConfig patch.");
