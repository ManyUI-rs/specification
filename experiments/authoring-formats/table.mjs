// Experimental adapter, not a supported ManyUI authoring format.
import assert from "node:assert/strict";

export function compileTable(value) {
  assert.deepEqual(Object.keys(value).sort(), ["authoring", "fit", "group_id", "group_label", "screen_id", "title", "widgets"]);
  assert.equal(value.authoring, "manyui-author/table-experiment1");
  assert.equal(value.fit, "whole");
  for (const key of ["screen_id", "title", "group_id", "group_label"]) assert.equal(typeof value[key], "string");
  assert.ok(Array.isArray(value.widgets));
  const children = value.widgets.map((row) => {
    assert.deepEqual(Object.keys(row).sort(), ["enabled", "id", "text", "type"]);
    assert.equal(typeof row.id, "string");
    assert.equal(typeof row.text, "string");
    if (row.type === "choice") {
      assert.equal(typeof row.enabled, "boolean");
      return { type: "choice", id: row.id, label: row.text, enabled: row.enabled };
    }
    assert.ok(row.type === "text" || row.type === "warning");
    assert.equal(row.enabled, null);
    return { type: row.type, id: row.id, text: row.text };
  });
  return {
    authoring: "manyui-author/experiment1", fit: value.fit,
    document: { version: "manyui-document/1", screen_id: value.screen_id, title: value.title,
      root: { type: "group", id: value.group_id, label: value.group_label, children } },
  };
}
