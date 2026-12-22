import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DOSSIERS } from "../../app/_ui/dossier";
import { PRIMITIVES } from "../../shared/primitives";

describe("seal dossiers", () => {
  it("has one for each of the twelve, quoting lines that are really in the source", () => {
    for (const { id } of PRIMITIVES) {
      const { file, code } = DOSSIERS[id];
      const source = readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
      expect(code.length, id).toBeGreaterThan(0);
      for (const line of code) expect(source, `${id}: ${line}`).toContain(line);
    }
  });
});
