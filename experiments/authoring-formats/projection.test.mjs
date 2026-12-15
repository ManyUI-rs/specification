// This experiment reads only public synthetic exports produced by the isolated
// Installer fixture exporter. It does not execute a session or a renderer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { verifyFixtures } from "./fixture-integrity.mjs";
import { encode, decode } from "@toon-format/toon";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { init } from "./engine.mjs";

const directory = process.env.PROJECTION_FIXTURES;
const binary = process.env.TOON_RUST_BIN;
if (!directory || !binary) throw new Error("PROJECTION_FIXTURES and TOON_RUST_BIN are required");
// Trust the manifest from this checkout, not a manifest in the input directory.
const manifest = await readFile(new URL("./examples/installer-0471832/SHA256SUMS", import.meta.url));
const files = await verifyFixtures(directory, manifest);
const manyui = await init(await readFile(new URL("./manyui_web.wasm", import.meta.url)));

function safeNumbers(value) {
  if (typeof value === "number") assert.ok(Number.isSafeInteger(value), "unsafe numeric value");
  else if (Array.isArray(value)) value.forEach(safeNumbers);
  else if (value && typeof value === "object") Object.values(value).forEach(safeNumbers);
}

for (const file of files) {
  test(`public projection ${file}: YAML and TOON retain its document and metadata`, async () => {
    const fixture = JSON.parse(await readFile(join(directory, file), "utf8"));
    assert.deepEqual(Object.keys(fixture).sort(), ["document", "focused_choice", "locale", "name", "requires_full_view"]);
    assert.ok(["fr", "en"].includes(fixture.locale));
    assert.equal(typeof fixture.name, "string");
    assert.equal(typeof fixture.requires_full_view, "boolean");
    assert.ok(fixture.focused_choice === null || typeof fixture.focused_choice === "string");
    safeNumbers(fixture);
    const toon = encode(fixture);
    assert.deepEqual(decode(toon, { strict: true }), fixture);
    assert.deepEqual(parseYaml(stringifyYaml(fixture, { lineWidth: 0 })), fixture);
    const rust = spawnSync(binary, [], { input: toon, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
    assert.equal(rust.status, 0, "Rust TOON decoder refused fixture");
    assert.deepEqual(JSON.parse(rust.stdout), fixture);
    const engine = manyui.engine();
    try { assert.equal(engine.show(fixture.document).ok, true); }
    finally { engine.drop(); }
  });
}
