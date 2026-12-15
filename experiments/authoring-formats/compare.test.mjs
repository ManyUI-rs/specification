import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { decode } from "@toon-format/toon";
import { parseDocument } from "yaml";
import { init } from "./engine.mjs";
import { compileTable } from "./table.mjs";

const wasm = await readFile(new URL("./manyui_web.wasm", import.meta.url));
const manyui = await init(wasm);

function parseYaml(source) {
  const parsed = parseDocument(source, { version: "1.2", uniqueKeys: true });
  if (parsed.errors.length) throw parsed.errors[0];
  return parsed.toJS({ maxAliasCount: 0 });
}

function validateWrapper(value) {
  assert.deepEqual(Object.keys(value).sort(), ["authoring", "document", "fit"]);
  assert.equal(value.authoring, "manyui-author/experiment1");
  assert.equal(value.fit, "whole");
  const engine = manyui.engine();
  try {
    return engine.show(value.document);
  } finally {
    engine.drop();
  }
}

for (const name of ["disk", "plan", "confirm"]) {
  test(`${name}: YAML and TOON resolve to the same validated public document`, async () => {
    const yaml = parseYaml(await readFile(new URL(`./examples/${name}.yaml`, import.meta.url), "utf8"));
    const toon = decode(await readFile(new URL(`./examples/${name}.toon`, import.meta.url), "utf8"), { strict: true });
    assert.deepEqual(yaml, toon);
    assert.equal(validateWrapper(yaml).ok, true);
    const table = decode(await readFile(new URL(`./examples/${name}-table.toon`, import.meta.url), "utf8"), { strict: true });
    const tableYaml = parseYaml(await readFile(new URL(`./examples/${name}-table.yaml`, import.meta.url), "utf8"));
    assert.deepEqual(table, tableYaml);
    assert.deepEqual(compileTable(table), yaml);
    assert.equal(validateWrapper(compileTable(table)).ok, true);
  });
}

test("duplicate YAML keys and truncated TOON arrays are rejected", () => {
  assert.throws(() => parseYaml("fit: whole\nfit: scroll\n"));
  assert.throws(() => decode("items[2]:\n  - one\n", { strict: true }));
});

test("homogeneous rows reject incompatible types, missing fields and unknown types", () => {
  const base = { authoring: "manyui-author/table-experiment1", fit: "whole", screen_id: "s", title: "t", group_id: "g", group_label: "", widgets: [] };
  for (const row of [
    { type: "warning", id: "w", text: "danger", enabled: true },
    { type: "choice", id: "c", text: "ok", enabled: null },
    { type: "choice", id: "c", text: "ok" },
    { type: "slot", id: "s", text: "private", enabled: null },
    { type: "text", id: "x", text: "hi", enabled: null, extra: true },
  ]) assert.throws(() => compileTable({ ...base, widgets: [row] }));
});

test("compiled rows retain duplicate IDs for the engine to reject", () => {
  const base = { authoring: "manyui-author/table-experiment1", fit: "whole", screen_id: "s", title: "t", group_id: "g", group_label: "", widgets: [
    { type: "text", id: "duplicate", text: "one", enabled: null },
    { type: "warning", id: "duplicate", text: "two", enabled: null },
  ] };
  assert.equal(validateWrapper(compileTable(base)).ok, false);
});

test("private slots are refused by the existing ManyUI engine", () => {
  const value = {
    authoring: "manyui-author/experiment1", fit: "whole",
    document: { version: "manyui-document/1", screen_id: "private", title: "Private",
      root: { type: "slot", id: "private" } },
  };
  assert.equal(validateWrapper(value).ok, false);
});
