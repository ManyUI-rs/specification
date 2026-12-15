import { encode as toonEncode } from "@toon-format/toon";
import { stringify as yamlStringify } from "yaml";
import { encode as tokens } from "gpt-tokenizer/encoding/cl100k_base";
import { makeCorpus } from "./expanded-corpus.mjs";

console.log("fixture,format,bytes,cl100k_base_tokens");
for (const fixture of makeCorpus()) {
  for (const [format, source] of [["json-compact", JSON.stringify(fixture)], ["yaml", yamlStringify(fixture, { lineWidth: 0 })], ["toon", toonEncode(fixture)]]) {
    console.log(`${fixture.name},${format},${Buffer.byteLength(source)},${tokens(source).length}`);
  }
}
