import { readFile } from "node:fs/promises";
import { encode } from "gpt-tokenizer/encoding/cl100k_base";

console.log("fixture,format,bytes,cl100k_base_tokens");
for (const name of ["disk", "plan", "confirm"]) {
  for (const [label, suffix] of [["YAML original", ".yaml"], ["TOON original", ".toon"], ["YAML uniform", "-table.yaml"], ["TOON uniform", "-table.toon"]]) {
    const text = await readFile(new URL(`./examples/${name}${suffix}`, import.meta.url), "utf8");
    console.log(`${name},${label},${Buffer.byteLength(text)},${encode(text).length}`);
  }
}
