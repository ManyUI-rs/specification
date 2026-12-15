// Experimental public fixtures only; this is not an installer runtime.
import { decode } from "@toon-format/toon";
import { compileTable } from "./table.mjs";

export const MAX_SOURCE_BYTES = 65536;
export const MAX_ROWS = 256;
export const MAX_STRING_BYTES = 4096;
const encoder = new TextEncoder();
const utf8 = new TextDecoder("utf-8", { fatal: true });

// Requiring bytes makes UTF-8 validation an explicit boundary. The validator
// must synchronously validate the entire returned document against ManyUI.
export function compilePublicTable(bytes, validateDocument) {
  try {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength > MAX_SOURCE_BYTES ||
        typeof validateDocument !== "function") throw new Error();
    const table = decode(utf8.decode(bytes), { strict: true });
    if (!table || typeof table !== "object" || !Array.isArray(table.widgets) ||
        table.widgets.length > MAX_ROWS) throw new Error();
    for (const value of [table.screen_id, table.title, table.group_id, table.group_label,
      ...table.widgets.flatMap((row) => [row?.type, row?.id, row?.text])]) {
      if (typeof value !== "string" || encoder.encode(value).byteLength > MAX_STRING_BYTES) throw new Error();
    }
    const result = compileTable(table);
    if (validateDocument(result.document) !== true) throw new Error();
    return result;
  } catch {
    // No source, parser details, content or user-supplied values in errors.
    throw new Error("public authoring input refused");
  }
}
