import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { encode as toonEncode, decode as toonDecode } from "@toon-format/toon";
import { parse as yamlParse, stringify as yamlStringify } from "yaml";
import { init } from "./engine.mjs";
import { canonicalU64, drives, makeCorpus, validateTypedU64 } from "./expanded-corpus.mjs";

const binary = process.env.TOON_RUST_BIN;
if (!binary) throw new Error("TOON_RUST_BIN is required");
const manyui = await init(await readFile(new URL("./manyui_web.wasm", import.meta.url)));

for (const fixture of makeCorpus()) {
  test(`${fixture.name}: YAML, TOON JS and Rust preserve the synthetic document`, () => {
    const toon = toonEncode(fixture);
    const yaml = yamlStringify(fixture, { lineWidth: 0 });
    assert.deepEqual(yamlParse(yaml), fixture);
    assert.deepEqual(toonDecode(toon, { strict: true }), fixture);
    const result = spawnSync(binary, [], { input: toon, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), fixture);
    const engine = manyui.engine();
    try { assert.equal(engine.show(fixture.document).ok, true); }
    finally { engine.drop(); }
  });
}

test("roles and disk identifiers remain distinct and exact", () => {
  const cases = makeCorpus().filter((fixture) => fixture.bindings.length);
  for (const fixture of cases) {
    const restored = toonDecode(toonEncode(fixture), { strict: true });
    assert.deepEqual(restored.bindings, drives);
    assert.equal(restored.bindings[0].role, "system");
    assert.equal(restored.bindings[0].serial, "000123");
    assert.equal(restored.bindings[1].role, "data");
    assert.equal(restored.bindings[1].serial, "9007199254740993");
    for (const binding of restored.bindings) {
      assert.equal(validateTypedU64(binding.size), binding.size.decimal);
      const rust = spawnSync(binary, ["--validate-u64"], { input: toonEncode(binding.size), encoding: "utf8" });
      assert.equal(rust.status, 0, "Rust refused a typed u64 binding");
      assert.deepEqual(JSON.parse(rust.stdout), binding.size);
    }
  }
});

test("strict canonical u64 parser accepts boundaries and rejects loss or invalid forms", () => {
  for (const value of ["0", "9007199254740991", "9007199254740992", "9007199254740993", "18446744073709551615"]) {
    assert.equal(canonicalU64(value).toString(), value);
  }
  for (const value of ["", "00", "001", "-1", "+1", "1.0", "1e3", "18446744073709551616", "１２", 1, null]) {
    assert.throws(() => canonicalU64(value));
  }
});
