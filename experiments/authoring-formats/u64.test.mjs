import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { encode, decode } from "@toon-format/toon";
import { validateTypedU64 } from "./expanded-corpus.mjs";

const binary = process.env.TOON_RUST_BIN;
if (!binary) throw new Error("TOON_RUST_BIN is required");
function rust(value) {
  return spawnSync(binary, ["--validate-u64"], { input: encode(value), encoding: "utf8" });
}

test("JS and Rust accept exactly typed canonical u64 strings, preserving value and type", () => {
  for (const decimal of ["0", "1", "9007199254740991", "9007199254740992", "9007199254740993", "18446744073709551615"]) {
    const value = { type: "u64", decimal };
    const toon = encode(value);
    assert.deepEqual(decode(toon, { strict: true }), value);
    assert.equal(validateTypedU64(value), decimal);
    const result = rust(value);
    assert.equal(result.status, 0, "Rust rejected a canonical value");
    // Both fields remain strings; no parsed value passes through Number.
    assert.deepEqual(JSON.parse(result.stdout), value);
  }
});

test("JS and Rust reject malformed, noncanonical and out-of-range values", () => {
  const invalid = ["", "00", "001", "-1", "+1", " 1", "1 ", "1.0", "1e3", "18446744073709551616", "１２", 1, null, true];
  for (const decimal of invalid) {
    const value = { type: "u64", decimal };
    assert.throws(() => validateTypedU64(value));
    assert.notEqual(rust(value).status, 0, "Rust accepted an invalid value");
  }
  for (const value of [{ type: "text", decimal: "1" }, { type: "u64" }, { type: "u64", decimal: "1", extra: true }]) {
    assert.throws(() => validateTypedU64(value));
    assert.notEqual(rust(value).status, 0, "Rust accepted an invalid wrapper");
  }
});

test("serials are opaque strings, including leading zeroes", () => {
  const value = { serial: "000123", size: { type: "u64", decimal: "123" } };
  const toon = encode(value);
  assert.deepEqual(decode(toon, { strict: true }), value);
  assert.equal(validateTypedU64(value.size), "123");
  assert.throws(() => validateTypedU64({ type: "u64", decimal: value.serial }));
});
