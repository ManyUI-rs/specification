import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { encode as toonEncode } from "@toon-format/toon";
import { stringify as yamlStringify } from "yaml";
import { encode as tokens } from "gpt-tokenizer/encoding/cl100k_base";

const directory = process.env.PROJECTION_FIXTURES;
if (!directory) throw new Error("PROJECTION_FIXTURES is required");
const files = (await readdir(directory)).filter((file) => file.endsWith(".json")).sort();
if (!files.length) throw new Error("no public synthetic projection fixtures");
console.log("fixture,format,bytes,cl100k_base_tokens");
for (const file of files) {
  const fixture = JSON.parse(await readFile(join(directory, file), "utf8"));
  for (const [format, source] of [["json-compact", JSON.stringify(fixture)], ["yaml", yamlStringify(fixture, { lineWidth: 0 })], ["toon", toonEncode(fixture)]]) {
    console.log(`${file},${format},${Buffer.byteLength(source)},${tokens(source).length}`);
  }
}
