import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyFixtures } from "./fixture-integrity.mjs";

const source = new URL("./examples/installer-0471832/", import.meta.url);
const manifest = await readFile(new URL("SHA256SUMS", source));
for (const kind of ["missing", "extra", "changed", "manifest"]) {
  test(`fixture integrity rejects ${kind}`, async () => {
    const directory = await mkdtemp(join(tmpdir(), "manyui-fixture-"));
    try {
      await cp(source, directory, { recursive: true });
      let candidate = manifest;
      if (kind === "missing") await unlink(join(directory, "progress-en.json"));
      if (kind === "extra") await writeFile(join(directory, "extra.json"), "{}");
      if (kind === "changed") await writeFile(join(directory, "progress-en.json"), "{}");
      if (kind === "manifest") candidate = Buffer.concat([manifest, Buffer.from("\n")]);
      await assert.rejects(verifyFixtures(directory, candidate));
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
}
