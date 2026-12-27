import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../src/worker.js";
import { resetRateLimits } from "../src/defense.js";
import { FACES_OF_THE_UNSPOKEN_BANK } from "../src/data/faces-of-the-unspoken-bank.js";
import { createTestDb } from "./d1-adapter.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OWNER_KEY = "phase3-owner-test-key";
const originalFetch = globalThis.fetch;

const VERBATIM_BANK = [
  [1, "Loyalty should be the starting point, especially when someone has given you no reason to question theirs.", "Loyalty isn't supposed to be a reward you earn by tolerating mistreatment."],
  [2, "Being family creates a bond. It doesn't create unlimited permission to disrespect someone.", "There's a difference between standing by your family and allowing your family to walk over you."],
  [3, "Family deserves consideration. But consideration should never mean abandoning your own self-respect.", "You can honor where you come from without accepting everything that comes with it."],
  [4, "Sometimes the people you defend the most are the same people you have to defend from.", "Loyalty means something when it protects people, not when it protects bad behavior."],
  [5, "Respect shouldn't disappear just because someone isn't in the room to demand it.", "Character shows up when there's nobody around to correct you."],
  [6, "If you have something to say about somebody, have enough respect to say it to them.", "Talking behind someone's back is easy. Having an honest conversation takes character."],
  [7, "Being understanding doesn't mean giving someone permission to keep crossing the same line.", "Compassion without boundaries can become self-neglect."],
  [8, "Some people only recognize your boundaries when they lose access to the things they were taking for granted.", "A boundary isn't an invitation to negotiate your dignity."],
  [9, "One mistake deserves a conversation. A repeated pattern deserves your attention.", "Don't get so caught up in explanations that you stop observing behavior."],
  [10, "I've learned to pay attention to what keeps happening, not just what people say happened.", "Patterns have a way of telling the truth that explanations sometimes avoid."],
  [11, "Never make someone feel small just because you think they won't stand up for themselves.", "The way you treat someone with less power says a lot about your character."],
  [12, "Sometimes standing up for someone means refusing to participate in the way they're being treated.", "You don't have to join a conversation just because everyone else is having it."],
  [13, "Family comes with obligations, but even obligations have limits.", "Being related doesn't make every expectation reasonable."],
  [14, "You can love somebody, wish them well, and still refuse to keep repeating the same cycle with them.", "Love doesn't require you to volunteer for the same hurt repeatedly."],
  [15, "Good intentions don't automatically make bad outcomes harmless.", "At some point, we have to take responsibility for what our actions actually do."],
  [16, "An explanation can help me understand what happened. It doesn't automatically make what happened acceptable.", "Understanding and excusing are two different things."],
  [17, "It's easy to recognize disrespect when you're the one receiving it. It's harder when you're the one giving it.", "Self-awareness starts when we apply our standards to ourselves."],
  [18, "Some people demand the consideration they rarely give.", "Before asking people to treat you differently, examine how you treat them."],
  [19, "Pay attention to who remembers you when they don't need something.", "Relationships shouldn't only exist when they're convenient."],
  [20, "Being useful to someone isn't the same as being valued by them.", "Learn the difference before you confuse access with appreciation."],
  [21, "Silence doesn't always mean agreement. Sometimes it means someone is observing.", "Not every reaction needs to happen immediately."],
  [22, "People can become so comfortable with your silence that they mistake it for acceptance.", "Choosing not to argue doesn't mean you didn't notice."],
  [23, "The truth doesn't become less true because somebody doesn't like hearing it.", "Discomfort isn't proof that something is wrong."],
  [24, "Sometimes the problem isn't that people don't understand what you're saying. It's that they don't want to consider it.", "You can explain yourself clearly and still not be received honestly."],
  [25, "Before you decide who somebody is, take the time to understand what you're actually seeing.", "Assumptions are easy. Understanding takes effort."],
  [26, "Everybody has a story you haven't heard. That doesn't mean every action deserves an excuse.", "You can have empathy and still hold people accountable."],
  [27, "Character isn't what you claim to be. It's what your decisions repeatedly show.", "Let your actions introduce you."],
  [28, "Watch how people treat others when there's nothing to gain and nothing to lose.", "That's when you get a clearer picture of what's underneath the presentation."],
  [29, "Knowing your worth doesn't require you to convince everybody else of it.", "You don't need universal approval to have standards."],
  [30, "Sometimes the most important person you need to stop disappointing is yourself.", "Self-respect is also about the promises you make to yourself."],
  [31, "Growth begins when you stop making everybody else responsible for what you need to change.", "Accountability isn't comfortable, but it gives you somewhere to start."],
  [32, "You cannot demand honesty from everyone around you while avoiding it in the mirror.", "The hardest conversation can be the one you have with yourself."],
  [33, "Having something to say doesn't mean you have to say it in the heat of the moment.", "Control your response before your response controls the situation."],
  [34, "Strength isn't always having the last word. Sometimes it's knowing when the conversation has reached its end.", "Not every argument deserves another minute of your life."],
  [35, "Growth isn't becoming someone who never makes mistakes. It's becoming someone who takes responsibility for them.", "Progress requires honesty, not perfection."],
  [36, "Don't let what somebody did to you become the excuse for what you do to somebody else.", "Pain can explain behavior. It doesn't have to define it."],
  [37, "Your future is affected by the decisions you keep making when nobody is watching.", "Discipline is built in private long before anybody sees the results."],
  [38, "Wanting a better life and consistently choosing better actions are two different things.", "Eventually, your habits have to catch up with your ambitions."],
  [39, "Every decision has a consequence, including the decisions we convince ourselves don't matter.", "Small choices have a way of becoming big patterns."],
  [40, "You can forgive someone without pretending their choices had no consequences.", "Forgiveness doesn't erase accountability."],
  [41, "Sometimes you don't need a different situation. You need a different way of looking at it.", "Perspective won't fix everything, but it can change what you do next."],
  [42, "Being right about what happened doesn't automatically make you right about how you handled it.", "Two things can be true at the same time. Examine both."],
  [43, "Love should make room for honesty, not make honesty feel dangerous.", "A relationship that cannot survive an honest conversation has something worth examining."],
  [44, "Don't confuse how long someone has been in your life with how well they treat you.", "History matters. So does the present."],
  [45, "Trust isn't built by promising you'll never disappoint someone. It's built by showing consistency.", "Let your behavior become something people don't have to question."],
  [46, "Once someone has to keep explaining why they deserve basic consideration, something is already wrong.", "Respect shouldn't be a recurring negotiation."],
  [47, "Being a father isn't just about being present. It's about making sure your children know they can count on you.", "Presence is a responsibility, not just a title."],
  [48, "I want my children to remember that they never had to question whether I was in their corner.", "The greatest legacy isn't what you leave behind. It's what you build into the people you love."],
  [49, "Protecting somebody doesn't mean controlling their life. Sometimes it means giving them the security to become their own person.", "Real protection makes room for growth."],
  [50, "Never let your pride become bigger than the responsibility you have to the people who depend on you.", "Love requires more than good intentions. It requires action."],
  [51, "Don't wait until somebody's absence teaches you the value of their presence.", "Appreciate the people who consistently show up."],
  [52, "Some of the strongest people you'll ever meet are the ones who quietly carried responsibilities nobody noticed.", "Give people their flowers while they're here."],
  [53, "What happened to you is part of your story. It doesn't have to become the rest of it.", "Your past deserves acknowledgment, not permanent control over your future."],
  [54, "Starting over doesn't mean you lost everything. Sometimes it means you finally understand what matters.", "Rebuilding can be an act of strength."],
  [55, "Don't become so focused on proving people wrong that you forget what you're trying to become.", "Build a life you're proud of, not just an argument you can win."],
  [56, "Who you are when nobody is watching matters more than who you pretend to be when everybody is.", "Your identity is built through the choices nobody applauds."],
  [57, "Not everything deserves a reaction. But everything worth learning from deserves your attention.", "Observe. Understand. Decide. Then move accordingly."],
  [58, "The more you pay attention, the less you have to assume.", "Sometimes the answer was in the behavior all along."],
  [59, "Some thoughts are difficult to say because they force us to confront things we'd rather leave alone.", "That's where honest reflection begins."],
  [60, "Everybody has a voice. Not everybody has the courage to say what they actually think.", "This is Faces of the Unspoken. Different faces. Different perspectives. One purpose: to give words to the thoughts people keep to themselves."]
];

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

describe("Phase 3 Merchant content queue", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("keeps all 60 original Faces of the Unspoken posts verbatim", () => {
    assert.equal(FACES_OF_THE_UNSPOKEN_BANK.length, 60);
    assert.equal(VERBATIM_BANK.length, 60);

    for (const [postNumber, quote, caption] of VERBATIM_BANK) {
      const post = FACES_OF_THE_UNSPOKEN_BANK.find((item) => item.post_number === postNumber);
      assert.ok(post, `missing bank post ${postNumber}`);
      assert.equal(post.quote_text, quote);
      assert.equal(post.caption, caption);
      assert.equal(post.source_type, "bank_original");
      assert.equal(post.day_number, Math.ceil(postNumber / 2));
      assert.equal(post.slot, postNumber % 2 === 1 ? "morning" : "evening");
      assert.equal(post.theme_style, post.slot === "morning" ? "silver" : "amber");
      assert.match(post.hashtags, /#FacesOfTheUnspoken/);
    }
  });

  it("seeds the 60-post bank idempotently", async () => {
    const env = createEnv();
    const first = await call(env, "/api/merchant/content/seed-unspoken", {
      method: "POST",
      token: OWNER_KEY,
      body: {}
    });
    const second = await call(env, "/api/merchant/content/seed-unspoken", {
      method: "POST",
      token: OWNER_KEY,
      body: {}
    });

    assert.equal(first.response.status, 200);
    assert.equal(first.data.inserted, 60);
    assert.equal(first.data.skipped, 0);
    assert.equal(first.data.total, 60);
    assert.equal(second.data.inserted, 0);
    assert.equal(second.data.skipped, 60);
    assert.equal(second.data.total, 60);

    const listed = await call(env, "/api/merchant/content", { token: OWNER_KEY });
    assert.equal(listed.data.posts.length, 60);
    assert.equal(listed.data.summary.total, 60);
    assert.equal(listed.data.posts[0].quote_text, VERBATIM_BANK[0][1]);
    assert.equal(listed.data.posts[59].caption, VERBATIM_BANK[59][2]);
  });

  it("blocks unauthenticated content reads and writes and logs Warrior events", async () => {
    const env = createEnv();
    const listed = await call(env, "/api/merchant/content");
    const created = await call(env, "/api/merchant/content", {
      method: "POST",
      body: { quote_text: "A private custom thought." }
    });
    const seeded = await call(env, "/api/merchant/content/seed-unspoken", { method: "POST", body: {} });
    const patched = await call(env, "/api/merchant/content/missing-id", {
      method: "PATCH",
      body: { status: "ready" }
    });
    const deleted = await call(env, "/api/merchant/content/missing-id", { method: "DELETE" });
    const dispatched = await call(env, "/api/merchant/content/missing-id/dispatch", { method: "POST", body: {} });

    assert.equal(listed.response.status, 401);
    assert.equal(created.response.status, 401);
    assert.equal(seeded.response.status, 401);
    assert.equal(patched.response.status, 401);
    assert.equal(deleted.response.status, 401);
    assert.equal(dispatched.response.status, 401);

    const events = await call(env, "/api/defense/events", { token: OWNER_KEY });
    assert.ok(events.data.events.some((event) => event.event_type === "unauthorized" && String(event.route).startsWith("/api/merchant/content")));
  });

  it("creates, filters, updates, dispatches, and deletes custom posts", async () => {
    const env = createEnv();
    await call(env, "/api/merchant/content/seed-unspoken", { method: "POST", token: OWNER_KEY, body: {} });

    const created = await call(env, "/api/merchant/content", {
      method: "POST",
      token: OWNER_KEY,
      body: {
        quote_text: "Melvin uploaded this original line for the queue.",
        caption: "A custom caption for launch day.",
        hashtags: "#FacesOfTheUnspoken #Custom",
        slot: "evening",
        theme_style: "amber",
        platforms: ["tiktok", "instagram"],
        media_kind: "quote_card"
      }
    });

    assert.equal(created.response.status, 200);
    assert.equal(created.data.post.source_type, "custom_upload");
    assert.equal(created.data.post.slot, "evening");
    assert.equal(created.data.post.theme_style, "amber");
    assert.equal(created.data.post.quote_text, "Melvin uploaded this original line for the queue.");

    const custom = await call(env, "/api/merchant/content?source_type=custom_upload", { token: OWNER_KEY });
    assert.equal(custom.data.posts.length, 1);
    assert.equal(custom.data.summary.custom, 1);
    assert.equal(custom.data.summary.total, 61);

    const morning = await call(env, "/api/merchant/content?slot=morning", { token: OWNER_KEY });
    assert.equal(morning.data.posts.length, 30);

    const posted = await call(env, `/api/merchant/content/${created.data.post.id}`, {
      method: "PATCH",
      token: OWNER_KEY,
      body: { status: "posted" }
    });
    assert.equal(posted.response.status, 200);
    assert.equal(posted.data.post.status, "posted");
    assert.ok(posted.data.post.posted_at);

    const dispatchReady = await call(env, `/api/merchant/content/${created.data.post.id}/dispatch`, {
      method: "POST",
      token: OWNER_KEY,
      body: {}
    });
    assert.equal(dispatchReady.response.status, 200);
    assert.equal(dispatchReady.data.configured, false);
    assert.equal(dispatchReady.data.post.status, "ready");
    assert.match(dispatchReady.data.message, /not connected yet/i);

    const deleted = await call(env, `/api/merchant/content/${created.data.post.id}`, {
      method: "DELETE",
      token: OWNER_KEY
    });
    assert.equal(deleted.response.status, 200);
    assert.equal(deleted.data.deleted, true);

    const afterDelete = await call(env, "/api/merchant/content?source_type=custom_upload", { token: OWNER_KEY });
    assert.equal(afterDelete.data.posts.length, 0);
  });

  it("marks a post posted when the social webhook returns 2xx", async () => {
    let webhookAuth = "";
    let webhookBody = null;
    globalThis.fetch = async (url, init) => {
      webhookAuth = init?.headers?.Authorization || "";
      webhookBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const env = createEnv({
      SOCIAL_POST_WEBHOOK_URL: "https://hooks.example.test/social",
      SOCIAL_POST_WEBHOOK_TOKEN: "webhook-secret-token"
    });

    const created = await call(env, "/api/merchant/content", {
      method: "POST",
      token: OWNER_KEY,
      body: { quote_text: "Dispatch this custom post.", caption: "Ready for the webhook." }
    });

    const dispatched = await call(env, `/api/merchant/content/${created.data.post.id}/dispatch`, {
      method: "POST",
      token: OWNER_KEY,
      body: {}
    });

    assert.equal(dispatched.response.status, 200);
    assert.equal(dispatched.data.configured, true);
    assert.equal(dispatched.data.post.status, "posted");
    assert.ok(dispatched.data.post.posted_at);
    assert.equal(webhookAuth, "Bearer webhook-secret-token");
    assert.equal(webhookBody.quote_text, "Dispatch this custom post.");
    assert.equal(JSON.stringify(dispatched.data).includes("webhook-secret-token"), false);
  });

  it("runs the scheduled handler for due items and stays safe without a webhook", async () => {
    const env = createEnv();
    const created = await call(env, "/api/merchant/content", {
      method: "POST",
      token: OWNER_KEY,
      body: {
        quote_text: "Scheduled custom post.",
        caption: "Due now.",
        scheduled_for: "2020-01-01T00:00:00.000Z"
      }
    });
    assert.equal(created.data.post.status, "scheduled");

    const result = await worker.scheduled({ cron: "11 12 * * *", scheduledTime: Date.now() }, env, {});
    assert.equal(result.ok, true);
    assert.equal(result.processed, 1);

    const listed = await call(env, "/api/merchant/content?source_type=custom_upload", { token: OWNER_KEY });
    assert.equal(listed.data.posts[0].status, "ready");
    assert.match(listed.data.posts[0].dispatch_note, /not connected yet/i);

    const missingTable = createEnv();
    missingTable.DB.sqlite.exec("DROP TABLE merchant_content_queue");
    const skipped = await worker.scheduled({ cron: "11 0 * * *", scheduledTime: Date.now() }, missingTable, {});
    assert.equal(skipped.ok, true);
    assert.equal(skipped.skipped, true);
  });

  it("exposes only the social dispatch boolean on public status", async () => {
    const unset = await call(createEnv(), "/api/ranger/status");
    assert.equal(unset.data.social_dispatch_configured, false);
    assert.equal(unset.data.merchant, "ACTIVE");

    const configured = await call(
      createEnv({
        SOCIAL_POST_WEBHOOK_URL: "https://hooks.example.test/social",
        SOCIAL_POST_WEBHOOK_TOKEN: "do-not-leak"
      }),
      "/api/ranger/status"
    );
    assert.equal(configured.data.social_dispatch_configured, true);
    assert.equal(configured.text.includes("do-not-leak"), false);
    assert.equal(configured.text.includes("SOCIAL_POST_WEBHOOK"), false);
  });

  it("keeps the content queue UI wired and the new modules syntactically valid", () => {
    for (const relative of [
      "script.js",
      "src/worker.js",
      "src/content-memory.js",
      "src/content-dispatch.js",
      "src/data/faces-of-the-unspoken-bank.js"
    ]) {
      const syntax = spawnSync(process.execPath, ["--check", join(root, relative)], { encoding: "utf8" });
      assert.equal(syntax.status, 0, `${relative}: ${syntax.stderr}`);
    }

    const html = readFileSync(join(root, "index.html"), "utf8");
    const frontend = readFileSync(join(root, "script.js"), "utf8");
    const wrangler = readFileSync(join(root, "wrangler.jsonc"), "utf8");
    const schema = readFileSync(join(root, "schema/004_phase3_content_queue.sql"), "utf8");

    assert.match(html, /Content Queue \(Faces of the Unspoken\)/);
    assert.match(html, /Load 60-Post Bank/);
    assert.match(html, /Dispatch Ready \(0\)/);
    assert.match(html, /id="content-dispatch-ready-btn"/);
    assert.match(html, /id="content-dispatch-feedback"/);
    assert.equal(html.includes("Send Next Ready"), false);
    assert.equal(html.includes("Send to Make"), false);
    assert.match(html, /content-preview-canvas/);
    assert.match(frontend, /\/api\/merchant\/content\/seed-unspoken/);
    assert.match(frontend, /data-toggle-ready=/);
    assert.match(frontend, /Mark Ready/);
    assert.match(frontend, /✓ Ready/);
    assert.match(frontend, /toggleContentReady/);
    assert.match(frontend, /status: nextStatus/);
    assert.match(frontend, /\/api\/merchant\/content\?status=ready&limit=100/);
    assert.match(frontend, /\/api\/merchant\/content\/\$\{encodeURIComponent\(post\.id\)\}\/dispatch/);
    assert.match(frontend, /dispatchReadyPosts/);
    assert.match(frontend, /Dispatching \$\{index \+ 1\}\/\$\{total\}/);
    assert.match(frontend, /Tap Mark Ready on at least one post first/);
    assert.match(frontend, /Dispatched \$\{dispatched\} ready post\(s\) to Make/);
    assert.equal(frontend.includes("Send to Make"), false);
    assert.equal(frontend.includes("data-dispatch-post"), false);
    assert.match(html, /Download PNG/);
    assert.match(frontend, /content-preview-canvas/);

    const styles = readFileSync(join(root, "styles.css"), "utf8");
    assert.match(styles, /\.content-ready-toggle/);
    assert.match(styles, /\.content-ready-toggle\.is-ready/);
    assert.match(styles, /#content-dispatch-ready-btn/);
    assert.match(styles, /min-height:\s*44px/);
    assert.match(styles, /min-height:\s*48px/);
    assert.match(styles, /\.content-dispatch-feedback/);
    assert.match(wrangler, /11 12 \* \* \*/);
    assert.match(wrangler, /11 0 \* \* \*/);
    assert.equal(wrangler.includes("r2_buckets"), false);
    assert.equal(wrangler.includes("MEDIA_BUCKET"), true);
    assert.match(schema, /CREATE TABLE IF NOT EXISTS merchant_content_queue/);
    assert.match(schema, /idx_merchant_content_queue_brand_status/);
  });
});
