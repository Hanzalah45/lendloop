import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const CODE_DIR = join(__dirname, "../../n8n/code");

export type Item = { json: Record<string, unknown> };

/**
 * Runs an n8n Code node source file the way n8n does: top-level `return`, `await` allowed,
 * with `$input`, `$env` and `require` in scope. Only the pieces our nodes use are provided.
 */
export async function runCodeNode(
  file: string,
  items: Item[],
  env: Record<string, string | undefined> = {},
): Promise<Item[]> {
  const source = readFileSync(join(CODE_DIR, `${file}.js`), "utf8");
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  const fn = new AsyncFunction("$input", "$env", "require", source);
  const $input = { first: () => items[0], all: () => items };
  return await fn($input, env, require);
}
