import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { decode } from "@toon-format/toon";

const binary = process.env.TOON_RUST_BIN;
if (!binary) throw new Error("TOON_RUST_BIN is required");
function rust(source) {
  return spawnSync(binary, [], { input: source, encoding: "utf8" });
}

for (const name of ["disk", "plan", "confirm"]) {
  test(`${name}: JavaScript and Rust decode the same table`, async () => {
    const source = await readFile(new URL(`./examples/${name}-table.toon`, import.meta.url), "utf8");
    const result = rust(source);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), decode(source, { strict: true }));
  });
}

test("large integer: record exact Rust value and JavaScript rounding", () => {
  const exact = "9007199254740993";
  const source = `size: ${exact}\n`;
  const result = rust(source);
  assert.equal(result.status, 0, result.stderr);
  // Compare the Rust JSON text as text: JSON.parse would also round it.
  assert.match(result.stdout.trim(), /^\{"size":9007199254740993\}$/);
  const js = decode(source, { strict: true }).size;
  assert.equal(typeof js, "number");
  assert.equal(Number.isSafeInteger(js), false);
  assert.notEqual(BigInt(js).toString(), exact);
  assert.equal(BigInt(js).toString(), "9007199254740992");
});

test("both parsers refuse a truncated table", () => {
  const source = "items[2]{id}:\n  a\n";
  assert.throws(() => decode(source, { strict: true }));
  assert.notEqual(rust(source).status, 0);
});
