import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { encode } from "@toon-format/toon";
import { init } from "./engine.mjs";
import { compilePublicTable, MAX_ROWS, MAX_SOURCE_BYTES, MAX_STRING_BYTES } from "./author-compiler.mjs";

const engine = await init(await readFile(new URL("./manyui_web.wasm", import.meta.url)));
const bytes = (value) => new TextEncoder().encode(typeof value === "string" ? value : encode(value));
const validate = (document) => {
  const instance = engine.engine();
  try { return instance.show(document).ok; } finally { instance.drop(); }
};
const base = () => ({ authoring: "manyui-author/table-experiment1", fit: "whole", screen_id: "plan", title: "Plan", group_id: "root", group_label: "", widgets: [
  { type: "warning", id: "target", text: "Serial 000123", enabled: null },
  { type: "choice", id: "back", text: "Retour", enabled: true },
] });
const rejected = (input, validator = validate) => assert.throws(() => compilePublicTable(input, validator), { message: "public authoring input refused" });

test("table compiles to a validated public document with opaque serial", () => {
  const result = compilePublicTable(bytes(base()), validate);
  assert.equal(result.document.root.children[0].text, "Serial 000123");
  assert.equal(result.document.root.children[1].enabled, true);
  assert.equal(result.fit, "whole"); // Metadata, not rendering enforcement.
});

test("malformed and unsupported inputs are refused without source in errors", () => {
  for (const input of [bytes("x: 1\nx: 2\n"), bytes("items[2]{id}:\n  a\n"), new Uint8Array([0xff]), new Uint8Array(MAX_SOURCE_BYTES + 1), bytes({ ...base(), extra: "private-marker" }), bytes({ ...base(), authoring: "unknown" }), bytes({ ...base(), widgets: [{ type: "slot", id: "x", text: "x", enabled: null }] }), bytes({ ...base(), widgets: [{ type: "text", id: "x", text: 9007199254740992, enabled: null }] })]) rejected(input);
  rejected("not bytes");
});

test("bounds, duplicate IDs and validator failures are fail-closed", () => {
  rejected(bytes({ ...base(), title: "a".repeat(MAX_STRING_BYTES + 1) }));
  rejected(bytes({ ...base(), widgets: Array.from({ length: MAX_ROWS + 1 }, (_, i) => ({ type: "text", id: `i${i}`, text: "x", enabled: null })) }));
  rejected(bytes({ ...base(), widgets: [{ type: "text", id: "same", text: "a", enabled: null }, { type: "text", id: "same", text: "b", enabled: null }] }));
  rejected(bytes(base()), () => false);
  rejected(bytes(base()), () => { throw new Error("private-marker"); });
});
