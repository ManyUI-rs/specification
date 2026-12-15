import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const expected = ["confirmation-choice-en.json", "confirmation-choice-fr.json", "confirmation-phrase-en.json", "confirmation-phrase-fr.json", "plan-two-disks-en.json", "plan-two-disks-fr.json", "progress-en.json", "progress-fr.json"];
const hash = (data) => createHash("sha256").update(data).digest("hex");
export async function verifyFixtures(directory, manifest) {
  assert.equal(hash(manifest), "c9ae48d08ee3f9a060effebb4c5e469d153bdb19010328ffb64240e005ff1b7b");
  const hashes = new Map(manifest.toString("utf8").trimEnd().split("\n").map((line) => {
    const match = /^([a-f0-9]{64})  ([a-z0-9-]+\.json)$/.exec(line);
    assert.ok(match, "invalid public fixture manifest");
    return [match[2], match[1]];
  }));
  const files = (await readdir(directory)).filter((file) => file.endsWith(".json")).sort();
  assert.deepEqual(files, expected);
  assert.equal(hashes.size, expected.length);
  assert.deepEqual([...hashes.keys()].sort(), expected);
  for (const file of files) assert.equal(hash(await readFile(join(directory, file))), hashes.get(file), `fixture hash mismatch: ${file}`);
  return files;
}
