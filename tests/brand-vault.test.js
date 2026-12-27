import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../src/worker.js";
import { resetRateLimits } from "../src/defense.js";
import { createTestDb } from "./d1-adapter.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OWNER_KEY = "brand-vault-owner-test-key";

function createEnv(overrides = {}) {
  return {
    OWNER_ACCESS_KEY: OWNER_KEY,
    ALLOWED_ORIGIN: "",
    DB: createTestDb(),
    ...overrides
  };
}

async function call(env, path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }
  if (options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const request = new Request(`https://nexus.test${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });

  const response = await worker.fetch(request, env);
  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  return { response, data, text };
}

describe("Merchant Brand Vault", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("lists seeded brand folders with item counts", async () => {
    const env = createEnv();
    const listed = await call(env, "/api/merchant/vault", { token: OWNER_KEY });

    assert.equal(listed.response.status, 200);
    assert.equal(listed.data.success, true);
    assert.equal(listed.data.items.length, 9);
    assert.deepEqual(listed.data.brands, [
      { brand: "D.A.I.N.X. Media", count: 5 },
      { brand: "Faces of the Unspoken", count: 4 }
    ]);

    const avatar = listed.data.items.find((item) => item.id === "vault-fotu-avatar");
    assert.equal(avatar.brand, "Faces of the Unspoken");
    assert.equal(avatar.asset_type, "image");
    assert.equal(avatar.title, "Official Square Profile Picture");
    assert.equal(
      avatar.url,
      "https://faces-of-the-unspoken-media.dainxnexushub.workers.dev/media/faces-avatar-v3.jpg"
    );
    assert.deepEqual(avatar.tags, ["avatar", "profile", "porcelain"]);

    const caption = listed.data.items.find((item) => item.id === "vault-dainx-ad-caption");
    assert.equal(caption.asset_type, "script");
    assert.match(caption.content, /Founding Client Rate: \$199\/mo/);
    assert.match(caption.content, /Comment or DM "SAMPLE"/);
  });

  it("filters vault items by brand and asset type", async () => {
    const env = createEnv();
    const faces = await call(env, "/api/merchant/vault?brand=Faces%20of%20the%20Unspoken", {
      token: OWNER_KEY
    });
    const scripts = await call(env, "/api/merchant/vault?asset_type=script", { token: OWNER_KEY });
    const mediaScripts = await call(
      env,
      "/api/merchant/vault?brand=D.A.I.N.X.%20Media&asset_type=script",
      { token: OWNER_KEY }
    );
    const invalid = await call(env, "/api/merchant/vault?asset_type=audio", { token: OWNER_KEY });

    assert.equal(faces.response.status, 200);
    assert.equal(faces.data.items.length, 4);
    assert.ok(faces.data.items.every((item) => item.brand === "Faces of the Unspoken"));
    assert.equal(faces.data.brands.length, 2);

    assert.equal(scripts.data.items.length, 3);
    assert.ok(scripts.data.items.every((item) => item.asset_type === "script"));

    assert.equal(mediaScripts.data.items.length, 3);
    assert.equal(invalid.response.status, 400);
    assert.match(invalid.data.error, /asset_type filter/);
  });

  it("creates vault items and rejects incomplete payloads", async () => {
    const env = createEnv();
    const created = await call(env, "/api/merchant/vault", {
      method: "POST",
      token: OWNER_KEY,
      body: {
        brand: "Faces of the Unspoken",
        title: "Evening Quote Card Link",
        asset_type: "link",
        url: "https://example.test/evening-card",
        tags: ["evening", "card"]
      }
    });
    const missingBrand = await call(env, "/api/merchant/vault", {
      method: "POST",
      token: OWNER_KEY,
      body: { title: "No brand", asset_type: "note", content: "Missing brand." }
    });
    const missingUrl = await call(env, "/api/merchant/vault", {
      method: "POST",
      token: OWNER_KEY,
      body: { brand: "D.A.I.N.X. Media", title: "Broken image", asset_type: "image" }
    });
    const missingContent = await call(env, "/api/merchant/vault", {
      method: "POST",
      token: OWNER_KEY,
      body: { brand: "D.A.I.N.X. Media", title: "Empty script", asset_type: "script" }
    });
    const badType = await call(env, "/api/merchant/vault", {
      method: "POST",
      token: OWNER_KEY,
      body: { brand: "D.A.I.N.X. Media", title: "Audio", asset_type: "audio", url: "https://example.test/a.mp3" }
    });

    assert.equal(created.response.status, 200);
    assert.equal(created.data.item.brand, "Faces of the Unspoken");
    assert.equal(created.data.item.asset_type, "link");
    assert.deepEqual(created.data.item.tags, ["evening", "card"]);

    const listed = await call(env, "/api/merchant/vault?brand=Faces%20of%20the%20Unspoken", {
      token: OWNER_KEY
    });
    assert.equal(listed.data.items.length, 5);
    assert.equal(listed.data.brands.find((entry) => entry.brand === "Faces of the Unspoken").count, 5);

    assert.equal(missingBrand.response.status, 400);
    assert.equal(missingUrl.response.status, 400);
    assert.equal(missingContent.response.status, 400);
    assert.equal(badType.response.status, 400);
    assert.match(missingUrl.data.error, /url is required/);
    assert.match(missingContent.data.error, /content is required/);
  });

  it("patches and deletes vault items", async () => {
    const env = createEnv();
    const patched = await call(env, "/api/merchant/vault/vault-fotu-brand-guide", {
      method: "PATCH",
      token: OWNER_KEY,
      body: {
        title: "Updated Brand Identity Notes",
        tags: ["rules", "identity"]
      }
    });
    const missing = await call(env, "/api/merchant/vault/missing-id", {
      method: "PATCH",
      token: OWNER_KEY,
      body: { title: "Nope" }
    });
    const invalidPatch = await call(env, "/api/merchant/vault/vault-fotu-avatar", {
      method: "PATCH",
      token: OWNER_KEY,
      body: { asset_type: "note" }
    });
    const deleted = await call(env, "/api/merchant/vault/vault-dainx-fb-cover", {
      method: "DELETE",
      token: OWNER_KEY
    });
    const missingDelete = await call(env, "/api/merchant/vault/missing-id", {
      method: "DELETE",
      token: OWNER_KEY
    });

    assert.equal(patched.response.status, 200);
    assert.equal(patched.data.item.title, "Updated Brand Identity Notes");
    assert.deepEqual(patched.data.item.tags, ["rules", "identity"]);
    assert.equal(missing.response.status, 404);
    assert.equal(invalidPatch.response.status, 400);
    assert.match(invalidPatch.data.error, /content is required/);

    assert.equal(deleted.response.status, 200);
    assert.equal(deleted.data.deleted, true);
    assert.equal(missingDelete.response.status, 404);

    const listed = await call(env, "/api/merchant/vault?brand=D.A.I.N.X.%20Media", { token: OWNER_KEY });
    assert.equal(listed.data.items.length, 4);
    assert.equal(listed.data.items.some((item) => item.id === "vault-dainx-fb-cover"), false);
  });

  it("blocks unauthenticated vault reads and writes and logs Warrior events", async () => {
    const env = createEnv();
    const listed = await call(env, "/api/merchant/vault");
    const created = await call(env, "/api/merchant/vault", {
      method: "POST",
      body: { brand: "D.A.I.N.X. Media", title: "Secret", asset_type: "note", content: "Private." }
    });
    const patched = await call(env, "/api/merchant/vault/vault-fotu-avatar", {
      method: "PATCH",
      body: { title: "Nope" }
    });
    const deleted = await call(env, "/api/merchant/vault/vault-fotu-avatar", { method: "DELETE" });

    assert.equal(listed.response.status, 401);
    assert.equal(created.response.status, 401);
    assert.equal(patched.response.status, 401);
    assert.equal(deleted.response.status, 401);

    const events = await call(env, "/api/defense/events", { token: OWNER_KEY });
    assert.ok(
      events.data.events.some(
        (event) => event.event_type === "unauthorized" && String(event.route).startsWith("/api/merchant/vault")
      )
    );
  });

  it("returns 503 when the vault table has not been migrated", async () => {
    const env = createEnv();
    env.DB.sqlite.exec("DROP TABLE merchant_brand_vault");
    const listed = await call(env, "/api/merchant/vault", { token: OWNER_KEY });
    assert.equal(listed.response.status, 503);
    assert.match(listed.data.error, /005_brand_vault/);
  });

  it("keeps the Brand Vault UI wired and the migration idempotent", () => {
    for (const relative of ["script.js", "src/worker.js", "src/vault-memory.js", "src/defense.js"]) {
      const syntax = spawnSync(process.execPath, ["--check", join(root, relative)], { encoding: "utf8" });
      assert.equal(syntax.status, 0, `${relative}: ${syntax.stderr}`);
    }

    const html = readFileSync(join(root, "index.html"), "utf8");
    const frontend = readFileSync(join(root, "script.js"), "utf8");
    const styles = readFileSync(join(root, "styles.css"), "utf8");
    const schema = readFileSync(join(root, "schema/005_brand_vault.sql"), "utf8");
    const db = createTestDb();

    db.sqlite.exec(schema);
    const count = db.sqlite.prepare("SELECT COUNT(*) AS count FROM merchant_brand_vault").get();
    assert.equal(count.count, 9);

    assert.match(html, /data-merchant-tab="vault"/);
    assert.match(html, /Brand Vault/);
    assert.match(html, /\+ Add to Vault/);
    assert.match(html, /id="merchant-opportunities-pane"/);
    assert.match(html, /id="merchant-content-pane"/);
    assert.match(html, /Content Queue \(Faces of the Unspoken\)/);
    assert.match(frontend, /\/api\/merchant\/vault/);
    assert.match(frontend, /data-vault-copy=/);
    assert.match(frontend, /Copied!/);
    assert.match(frontend, /data-vault-download=/);
    assert.match(frontend, /data-vault-open=/);
    assert.match(frontend, /data-vault-delete=/);
    assert.match(frontend, /<video controls muted playsinline preload="metadata"/);
    assert.match(styles, /\.vault-card-actions/);
    assert.match(styles, /min-height:\s*44px/);
    assert.match(schema, /CREATE TABLE IF NOT EXISTS merchant_brand_vault/);
    assert.match(schema, /idx_merchant_brand_vault_brand_created/);
    assert.match(schema, /INSERT OR IGNORE INTO merchant_brand_vault/);
    assert.match(schema, /vault-fotu-avatar/);
    assert.match(schema, /vault-dainx-artist-dm/);
  });
});
