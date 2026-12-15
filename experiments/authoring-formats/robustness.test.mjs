import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { decode, encode } from "@toon-format/toon";

const binary = process.env.TOON_RUST_BIN;
if (!binary) throw new Error("TOON_RUST_BIN is required");
const rust = (input) => spawnSync(binary, [], { input, encoding: "utf8" });

test("strings and nested public values round-trip without coercion", () => {
  const expected = { serial: "000123", largeSerial: "9007199254740993", empty: "",
    accents: "Écran à vérifier", arabic: "مرحبا بالعالم", hebrew: "שלום עולם",
    punctuation: "a,b: \"c\"\nligne", zero: "0", truth: "true", nil: "null",
    nested: [{ id: "001", label: "un, deux" }, { id: "1", label: "line\nbreak" }],
    absent: null, enabled: false };
  const source = encode(expected);
  assert.deepEqual(decode(source, { strict: true }), expected);
  const result = rust(source);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), expected);
});

// Measure outcomes independently: accepting malformed input is a finding, not
// proof of suitability for authoring. Never echo input or parsed values.
for (const [name, source] of Object.entries({
  duplicate_key: "key: first\nkey: second\n",
  truncated_table: "items[2]{id}:\n  a\n",
  unterminated_string: 'label: "unterminated\n',
  excessive_table_rows: "items[1]{id}:\n  a\n  b\n",
})) {
  test(`strict parser outcomes: ${name}`, (t) => {
    let js = "accepted";
    try { decode(source, { strict: true }); } catch { js = "rejected"; }
    const result = rust(source);
    assert.equal(result.error, undefined);
    const native = result.status === 0 ? "accepted" : "rejected";
    t.diagnostic(`JS=${js}; Rust=${native}`);
    assert.equal(js, "rejected");
    assert.equal(native, "rejected");
  });
}

test("invalid UTF-8 rejected at the byte boundary", () => {
  const input = Buffer.from([0x6b, 0x65, 0x79, 0x3a, 0x20, 0xff]);
  assert.throws(() => new TextDecoder("utf-8", { fatal: true }).decode(input));
  const result = rust(input);
  assert.equal(result.error, undefined);
  assert.notEqual(result.status, 0);
});
