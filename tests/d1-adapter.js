import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function normalizeParams(params) {
  return params.map((value) => (value === undefined ? null : value));
}

export function createTestDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(join(root, "schema/001_init.sql"), "utf8"));
  sqlite.exec(readFileSync(join(root, "schema/002_phase1.sql"), "utf8"));
  sqlite.exec(readFileSync(join(root, "schema/003_phase2_merchant.sql"), "utf8"));
  sqlite.exec(readFileSync(join(root, "schema/004_phase3_content_queue.sql"), "utf8"));
  sqlite.exec(readFileSync(join(root, "schema/005_brand_vault.sql"), "utf8"));

  function statement(sql, params = []) {
    return {
      bind(...nextParams) {
        return statement(sql, nextParams);
      },
      async run() {
        const result = sqlite.prepare(sql).run(...normalizeParams(params));
        return {
          success: true,
          meta: {
            last_row_id: Number(result.lastInsertRowid || 0),
            changes: result.changes
          }
        };
      },
      async all() {
        return {
          success: true,
          results: sqlite.prepare(sql).all(...normalizeParams(params))
        };
      },
      async first() {
        return sqlite.prepare(sql).get(...normalizeParams(params)) || null;
      }
    };
  }

  return {
    sqlite,
    prepare(sql) {
      return statement(sql);
    },
    async batch(statements) {
      const results = [];
      for (const item of statements) {
        results.push(await item.run());
      }
      return results;
    }
  };
}
