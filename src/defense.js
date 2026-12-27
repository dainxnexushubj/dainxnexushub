// D.A.I.N.X NEXUS
// WARRIOR DEFENSE LAYER
// Version 1.0 — Phase 1

const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 30;
const BURST_WINDOW_MS = 10_000;
const BURST_MAX = 10;
const MAX_BODY_BYTES = 16_384;
const MAX_CONTENT_BODY_BYTES = 800_000;
export const MAX_CONTENT_IMAGE_BYTES = 512 * 1024;

const rateBuckets = new Map();

export const PRIORITIES = ["LOW", "NORMAL", "HIGH", "CRITICAL"];
export const MISSION_STATUSES = ["planned", "in_progress", "completed", "blocked", "active"];
export const MERCHANT_STATUSES = ["idea", "validating", "building", "launched", "archived"];
export const MERCHANT_BUDGET_TIERS = ["$0 bootstrap", "low budget", "growth"];
export const MAX_OBJECTIVE_LENGTH = 2000;
export const MAX_NEXT_ACTION_LENGTH = 500;
export const MAX_MERCHANT_FOCUS_LENGTH = 200;
export const MAX_MERCHANT_GOAL_LENGTH = 2000;
export const CONTENT_SLOTS = ["morning", "evening", "custom"];
export const CONTENT_THEMES = ["silver", "amber"];
export const CONTENT_STATUSES = ["queued", "ready", "scheduled", "posted", "archived"];
export const CONTENT_SOURCE_TYPES = ["bank_original", "custom_upload", "adaptation"];
export const CONTENT_MEDIA_KINDS = ["quote_card", "image", "video"];
export const CONTENT_PLATFORMS = ["tiktok", "instagram", "youtube_shorts", "x"];
export const MAX_CONTENT_QUOTE_LENGTH = 1000;
export const MAX_CONTENT_CAPTION_LENGTH = 2000;
export const MAX_CONTENT_HASHTAG_LENGTH = 500;
export const MAX_CONTENT_MEDIA_URL_LENGTH = 750_000;
export const MAX_CONTENT_SEARCH_LENGTH = 40;
export const VAULT_ASSET_TYPES = ["image", "video", "script", "link", "note"];
export const VAULT_URL_TYPES = ["image", "video", "link"];
export const VAULT_CONTENT_TYPES = ["script", "note"];
export const MAX_VAULT_BRAND_LENGTH = 80;
export const MAX_VAULT_TITLE_LENGTH = 200;
export const MAX_VAULT_URL_LENGTH = 2000;
export const MAX_VAULT_CONTENT_LENGTH = 8000;
export const MAX_VAULT_TAG_LENGTH = 40;
export const MAX_VAULT_TAGS = 20;

export function resetRateLimits() {
  rateBuckets.clear();
}

export function getClientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export async function hashIp(ip, secret) {
  const encoder = new TextEncoder();
  const keyMaterial = secret || "dainx-defense-ip";
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(keyMaterial),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(ip || "unknown"));
  return [...new Uint8Array(signature)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

function timingSafeEqualBytes(leftBuffer, rightBuffer) {
  const left = new Uint8Array(leftBuffer);
  const right = new Uint8Array(rightBuffer);
  const length = Math.max(left.length, right.length);
  let diff = left.length === right.length ? 0 : 1;

  for (let index = 0; index < length; index += 1) {
    diff |= (left[index] || 0) ^ (right[index] || 0);
  }

  return diff === 0;
}

export async function timingSafeEqualText(provided, expected) {
  const encoder = new TextEncoder();
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(String(provided ?? ""))),
    crypto.subtle.digest("SHA-256", encoder.encode(String(expected ?? "")))
  ]);

  if (typeof crypto.subtle.timingSafeEqual === "function") {
    return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
  }

  return timingSafeEqualBytes(providedHash, expectedHash);
}

export function extractOwnerCredential(request) {
  const header = request.headers.get("Authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }

  const passcode = request.headers.get("X-Owner-Passcode");
  if (passcode) {
    return passcode.trim();
  }

  return "";
}

export async function authenticateOwner(request, env) {
  const expected = env?.OWNER_ACCESS_KEY;
  if (!expected) {
    return { ok: false, reason: "Owner access is not configured." };
  }

  const provided = extractOwnerCredential(request);
  if (!provided) {
    return { ok: false, reason: "Owner authentication required." };
  }

  const matches = await timingSafeEqualText(provided, expected);
  if (!matches) {
    return { ok: false, reason: "Owner authentication failed." };
  }

  return { ok: true, actor: "OWNER" };
}

export function checkRateLimit(ip, route) {
  const now = Date.now();
  const key = `${ip}|${route}`;
  const bucket = rateBuckets.get(key) || { hits: [] };
  bucket.hits = bucket.hits.filter((stamp) => now - stamp < RATE_WINDOW_MS);
  const burstHits = bucket.hits.filter((stamp) => now - stamp < BURST_WINDOW_MS);

  if (burstHits.length >= BURST_MAX || bucket.hits.length >= RATE_MAX) {
    rateBuckets.set(key, bucket);
    return {
      ok: false,
      reason: burstHits.length >= BURST_MAX
        ? "Burst rate limit exceeded."
        : "Sliding window rate limit exceeded."
    };
  }

  bucket.hits.push(now);
  rateBuckets.set(key, bucket);
  return { ok: true };
}

export function resolveAllowedOrigin(request, env) {
  const requestOrigin = new URL(request.url).origin;
  const configured = String(env?.ALLOWED_ORIGIN || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const incoming = request.headers.get("Origin");
  if (!incoming) {
    return configured[0] || requestOrigin;
  }

  if (incoming === requestOrigin) {
    return incoming;
  }

  if (configured.includes(incoming)) {
    return incoming;
  }

  return null;
}

export function corsHeaders(request, env) {
  const allowed = resolveAllowedOrigin(request, env);
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Owner-Passcode, Accept",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };

  if (allowed) {
    headers["Access-Control-Allow-Origin"] = allowed;
  }

  return headers;
}

export function securityHeaders() {
  return {
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' https:; manifest-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin"
  };
}

export function applyHeaders(response, request, env) {
  const headers = new Headers(response.headers);
  const extras = {
    ...securityHeaders(),
    ...corsHeaders(request, env)
  };

  for (const [key, value] of Object.entries(extras)) {
    headers.set(key, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export function jsonResponse(data, status, request, env) {
  return applyHeaders(
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    }),
    request,
    env
  );
}

export async function readJsonBody(request, options = {}) {
  const maxBytes = Number(options.maxBytes) > 0 ? Number(options.maxBytes) : MAX_BODY_BYTES;
  const allowEmpty = options.allowEmpty === true;
  const length = Number(request.headers.get("Content-Length") || "0");
  if (length > maxBytes) {
    return { ok: false, error: "Request body exceeds the allowed size." };
  }

  const text = await request.text();
  if (text.length > maxBytes) {
    return { ok: false, error: "Request body exceeds the allowed size." };
  }

  if (!text.trim()) {
    if (allowEmpty) {
      return { ok: true, body: {} };
    }
    return { ok: false, error: "JSON body is required." };
  }

  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, error: "Request body must be valid JSON." };
  }
}

export function validateMissionInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Mission payload must be a JSON object." };
  }

  const objective = typeof body.objective === "string"
    ? body.objective.trim()
    : typeof body.goal === "string"
      ? body.goal.trim()
      : "";

  if (!objective) {
    return { ok: false, error: "Mission objective is required." };
  }

  if (objective.length > MAX_OBJECTIVE_LENGTH) {
    return { ok: false, error: `Mission objective must be ${MAX_OBJECTIVE_LENGTH} characters or fewer.` };
  }

  const priority = String(body.priority || "NORMAL").trim().toUpperCase();
  if (!PRIORITIES.includes(priority)) {
    return { ok: false, error: "Priority must be one of LOW, NORMAL, HIGH, CRITICAL." };
  }

  return {
    ok: true,
    value: {
      objective,
      priority,
      unauthorized: body.unauthorized === true,
      bypass_governance: body.bypass_governance === true
    }
  };
}

export function validateMissionPatch(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Update payload must be a JSON object." };
  }

  const patch = {};

  if (body.status !== undefined) {
    const status = String(body.status).trim().toLowerCase();
    if (!MISSION_STATUSES.includes(status)) {
      return { ok: false, error: "Status must be one of planned, in_progress, completed, blocked." };
    }
    patch.status = status === "active" ? "in_progress" : status;
  }

  if (body.next_action !== undefined) {
    if (typeof body.next_action !== "string") {
      return { ok: false, error: "next_action must be a string." };
    }
    const nextAction = body.next_action.trim();
    if (nextAction.length > MAX_NEXT_ACTION_LENGTH) {
      return { ok: false, error: `next_action must be ${MAX_NEXT_ACTION_LENGTH} characters or fewer.` };
    }
    patch.next_action = nextAction;
  }

  if (!Object.keys(patch).length) {
    return { ok: false, error: "Provide status and/or next_action to update a mission." };
  }

  return { ok: true, value: patch };
}

function normalizeBudgetTier(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "$0 bootstrap" || raw === "bootstrap" || raw === "$0") {
    return "$0 bootstrap";
  }
  if (raw === "low budget" || raw === "low") {
    return "low budget";
  }
  if (raw === "growth") {
    return "growth";
  }
  return "";
}

export function validateMerchantInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Opportunity payload must be a JSON object." };
  }

  const focus = typeof body.focus === "string" ? body.focus.trim() : "";
  const goal = typeof body.goal === "string" ? body.goal.trim() : "";
  const budgetTier = normalizeBudgetTier(body.budget_tier);

  if (!focus) {
    return { ok: false, error: "Focus or niche is required." };
  }
  if (focus.length > MAX_MERCHANT_FOCUS_LENGTH) {
    return { ok: false, error: `Focus must be ${MAX_MERCHANT_FOCUS_LENGTH} characters or fewer.` };
  }
  if (!goal) {
    return { ok: false, error: "Goal is required." };
  }
  if (goal.length > MAX_MERCHANT_GOAL_LENGTH) {
    return { ok: false, error: `Goal must be ${MAX_MERCHANT_GOAL_LENGTH} characters or fewer.` };
  }
  if (!budgetTier) {
    return { ok: false, error: "Budget tier must be one of $0 bootstrap, low budget, growth." };
  }

  return {
    ok: true,
    value: {
      focus,
      goal,
      budget_tier: budgetTier,
      unauthorized: body.unauthorized === true,
      bypass_governance: body.bypass_governance === true
    }
  };
}

export function validateMerchantPatch(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Update payload must be a JSON object." };
  }

  if (body.status === undefined) {
    return { ok: false, error: "Provide status to update an opportunity." };
  }

  const status = String(body.status).trim().toLowerCase();
  if (!MERCHANT_STATUSES.includes(status)) {
    return { ok: false, error: "Status must be one of idea, validating, building, launched, archived." };
  }

  return { ok: true, value: { status } };
}

export function validateMerchantStatusFilter(value) {
  if (value == null || value === "") {
    return { ok: true, value: "" };
  }

  const status = String(value).trim().toLowerCase();
  if (!MERCHANT_STATUSES.includes(status)) {
    return { ok: false, error: "Status filter must be one of idea, validating, building, launched, archived." };
  }

  return { ok: true, value: status };
}

function clipText(value, max) {
  return String(value || "").trim().slice(0, max);
}

function decodedDataUrlBytes(dataUrl) {
  const match = String(dataUrl || "").match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return { ok: false, error: "Image data must be a base64 data URL." };
  }

  const mime = match[1].toLowerCase();
  if (!mime.startsWith("image/")) {
    return { ok: false, error: "Only image data URLs can be stored when R2 is not required." };
  }

  const padding = match[2].endsWith("==") ? 2 : match[2].endsWith("=") ? 1 : 0;
  const bytes = Math.floor((match[2].length * 3) / 4) - padding;
  if (bytes > MAX_CONTENT_IMAGE_BYTES) {
    return { ok: false, error: "Image data URLs must be 512KB or smaller." };
  }

  return { ok: true, bytes, mime };
}

function normalizePlatforms(value) {
  const raw = Array.isArray(value) ? value : ["tiktok", "instagram"];
  const platforms = [...new Set(raw.map((item) => String(item || "").trim().toLowerCase()).filter(Boolean))];
  if (!platforms.length) {
    return { ok: false, error: "Select at least one platform." };
  }
  if (platforms.some((platform) => !CONTENT_PLATFORMS.includes(platform))) {
    return { ok: false, error: "Platforms must be tiktok, instagram, youtube_shorts, or x." };
  }
  return { ok: true, value: platforms };
}

function normalizeMediaUrl(value) {
  if (value == null || value === "") {
    return { ok: true, value: "" };
  }
  if (typeof value !== "string") {
    return { ok: false, error: "media_url must be a string." };
  }

  const mediaUrl = value.trim();
  if (!mediaUrl) {
    return { ok: true, value: "" };
  }
  if (mediaUrl.length > MAX_CONTENT_MEDIA_URL_LENGTH) {
    return { ok: false, error: "media_url exceeds the allowed size." };
  }
  if (mediaUrl.startsWith("data:")) {
    const decoded = decodedDataUrlBytes(mediaUrl);
    if (!decoded.ok) {
      return decoded;
    }
    return { ok: true, value: mediaUrl };
  }
  if (/^https?:\/\//i.test(mediaUrl)) {
    return { ok: true, value: mediaUrl };
  }

  return { ok: false, error: "media_url must be an http(s) URL or a small image data URL." };
}

function normalizeScheduledFor(value) {
  if (value == null || value === "") {
    return { ok: true, value: null };
  }
  const stamp = String(value).trim();
  if (Number.isNaN(Date.parse(stamp))) {
    return { ok: false, error: "scheduled_for must be a valid ISO timestamp." };
  }
  return { ok: true, value: stamp };
}

export function validateContentCreate(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Content payload must be a JSON object." };
  }

  const quoteText = typeof body.quote_text === "string"
    ? body.quote_text.trim()
    : typeof body.quote === "string"
      ? body.quote.trim()
      : "";
  if (!quoteText) {
    return { ok: false, error: "Quote text is required." };
  }
  if (quoteText.length > MAX_CONTENT_QUOTE_LENGTH) {
    return { ok: false, error: `Quote text must be ${MAX_CONTENT_QUOTE_LENGTH} characters or fewer.` };
  }

  const caption = clipText(body.caption, MAX_CONTENT_CAPTION_LENGTH);
  if (typeof body.caption === "string" && body.caption.trim().length > MAX_CONTENT_CAPTION_LENGTH) {
    return { ok: false, error: `Caption must be ${MAX_CONTENT_CAPTION_LENGTH} characters or fewer.` };
  }

  const hashtags = clipText(body.hashtags, MAX_CONTENT_HASHTAG_LENGTH);
  if (typeof body.hashtags === "string" && body.hashtags.trim().length > MAX_CONTENT_HASHTAG_LENGTH) {
    return { ok: false, error: `Hashtags must be ${MAX_CONTENT_HASHTAG_LENGTH} characters or fewer.` };
  }

  const slot = String(body.slot || "custom").trim().toLowerCase();
  if (!CONTENT_SLOTS.includes(slot)) {
    return { ok: false, error: "Slot must be morning, evening, or custom." };
  }

  const theme = String(body.theme_style || (slot === "evening" ? "amber" : "silver")).trim().toLowerCase();
  if (!CONTENT_THEMES.includes(theme)) {
    return { ok: false, error: "Theme must be silver or amber." };
  }

  const mediaKind = String(body.media_kind || (body.media_url ? "image" : "quote_card")).trim().toLowerCase();
  if (!CONTENT_MEDIA_KINDS.includes(mediaKind)) {
    return { ok: false, error: "media_kind must be quote_card, image, or video." };
  }

  const platforms = normalizePlatforms(body.platforms);
  if (!platforms.ok) {
    return platforms;
  }

  const mediaUrl = normalizeMediaUrl(body.media_url);
  if (!mediaUrl.ok) {
    return mediaUrl;
  }

  const scheduled = normalizeScheduledFor(body.scheduled_for);
  if (!scheduled.ok) {
    return scheduled;
  }

  const dayNumber = body.day_number == null || body.day_number === ""
    ? null
    : Number(body.day_number);
  if (dayNumber != null && (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 366)) {
    return { ok: false, error: "day_number must be an integer from 1 to 366." };
  }

  return {
    ok: true,
    value: {
      brand: clipText(body.brand, 80) || "faces-of-the-unspoken",
      post_number: null,
      day_number: dayNumber,
      slot,
      theme_style: theme,
      expression_tag: clipText(body.expression_tag, 40) || "stoic",
      pillar: clipText(body.pillar, 80),
      quote_text: quoteText,
      caption,
      hashtags,
      source_type: "custom_upload",
      platforms: platforms.value,
      media_url: mediaUrl.value,
      media_kind: mediaKind,
      status: scheduled.value ? "scheduled" : "queued",
      scheduled_for: scheduled.value
    }
  };
}

export function validateContentPatch(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Update payload must be a JSON object." };
  }

  const patch = {};

  if (body.status !== undefined) {
    const status = String(body.status).trim().toLowerCase();
    if (!CONTENT_STATUSES.includes(status)) {
      return { ok: false, error: "Status must be queued, ready, scheduled, posted, or archived." };
    }
    patch.status = status;
  }

  if (body.slot !== undefined) {
    const slot = String(body.slot).trim().toLowerCase();
    if (!CONTENT_SLOTS.includes(slot)) {
      return { ok: false, error: "Slot must be morning, evening, or custom." };
    }
    patch.slot = slot;
  }

  if (body.theme_style !== undefined) {
    const theme = String(body.theme_style).trim().toLowerCase();
    if (!CONTENT_THEMES.includes(theme)) {
      return { ok: false, error: "Theme must be silver or amber." };
    }
    patch.theme_style = theme;
  }

  if (body.expression_tag !== undefined) {
    if (typeof body.expression_tag !== "string" || !body.expression_tag.trim()) {
      return { ok: false, error: "expression_tag must be a non-empty string." };
    }
    patch.expression_tag = clipText(body.expression_tag, 40);
  }

  if (body.caption !== undefined) {
    if (typeof body.caption !== "string") {
      return { ok: false, error: "caption must be a string." };
    }
    if (body.caption.trim().length > MAX_CONTENT_CAPTION_LENGTH) {
      return { ok: false, error: `Caption must be ${MAX_CONTENT_CAPTION_LENGTH} characters or fewer.` };
    }
    patch.caption = body.caption.trim();
  }

  if (body.hashtags !== undefined) {
    if (typeof body.hashtags !== "string") {
      return { ok: false, error: "hashtags must be a string." };
    }
    if (body.hashtags.trim().length > MAX_CONTENT_HASHTAG_LENGTH) {
      return { ok: false, error: `Hashtags must be ${MAX_CONTENT_HASHTAG_LENGTH} characters or fewer.` };
    }
    patch.hashtags = body.hashtags.trim();
  }

  if (body.platforms !== undefined) {
    const platforms = normalizePlatforms(body.platforms);
    if (!platforms.ok) {
      return platforms;
    }
    patch.platforms = platforms.value;
  }

  if (body.media_url !== undefined) {
    const mediaUrl = normalizeMediaUrl(body.media_url);
    if (!mediaUrl.ok) {
      return mediaUrl;
    }
    patch.media_url = mediaUrl.value;
  }

  if (body.media_kind !== undefined) {
    const mediaKind = String(body.media_kind).trim().toLowerCase();
    if (!CONTENT_MEDIA_KINDS.includes(mediaKind)) {
      return { ok: false, error: "media_kind must be quote_card, image, or video." };
    }
    patch.media_kind = mediaKind;
  }

  if (body.scheduled_for !== undefined) {
    const scheduled = normalizeScheduledFor(body.scheduled_for);
    if (!scheduled.ok) {
      return scheduled;
    }
    patch.scheduled_for = scheduled.value;
  }

  if (!Object.keys(patch).length) {
    return { ok: false, error: "Provide at least one content field to update." };
  }

  return { ok: true, value: patch };
}

export function validateContentFilters(searchParams) {
  const filters = {
    brand: clipText(searchParams.get("brand"), 80) || "faces-of-the-unspoken",
    status: "",
    slot: "",
    source_type: "",
    search: clipText(searchParams.get("search"), MAX_CONTENT_SEARCH_LENGTH)
  };

  const status = searchParams.get("status");
  if (status) {
    const normalized = String(status).trim().toLowerCase();
    if (!CONTENT_STATUSES.includes(normalized)) {
      return { ok: false, error: "Status filter must be queued, ready, scheduled, posted, or archived." };
    }
    filters.status = normalized;
  }

  const slot = searchParams.get("slot");
  if (slot) {
    const normalized = String(slot).trim().toLowerCase();
    if (!CONTENT_SLOTS.includes(normalized)) {
      return { ok: false, error: "Slot filter must be morning, evening, or custom." };
    }
    filters.slot = normalized;
  }

  const sourceType = searchParams.get("source_type");
  if (sourceType) {
    const normalized = String(sourceType).trim().toLowerCase();
    if (!CONTENT_SOURCE_TYPES.includes(normalized)) {
      return { ok: false, error: "source_type filter must be bank_original, custom_upload, or adaptation." };
    }
    filters.source_type = normalized;
  }

  return { ok: true, value: filters };
}

export function contentBodyLimit() {
  return MAX_CONTENT_BODY_BYTES;
}

function normalizeVaultTags(value) {
  if (value == null || value === "") {
    return { ok: true, value: [] };
  }

  const raw = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : null;

  if (!raw) {
    return { ok: false, error: "tags must be an array of strings." };
  }

  const tags = [...new Set(raw.map((item) => String(item || "").trim().toLowerCase()).filter(Boolean))];
  if (tags.length > MAX_VAULT_TAGS) {
    return { ok: false, error: `Provide ${MAX_VAULT_TAGS} tags or fewer.` };
  }
  if (tags.some((tag) => tag.length > MAX_VAULT_TAG_LENGTH)) {
    return { ok: false, error: `Each tag must be ${MAX_VAULT_TAG_LENGTH} characters or fewer.` };
  }

  return { ok: true, value: tags };
}

function normalizeVaultUrl(value, required) {
  if (value == null || value === "") {
    if (required) {
      return { ok: false, error: "url is required for image, video, and link assets." };
    }
    return { ok: true, value: "" };
  }
  if (typeof value !== "string") {
    return { ok: false, error: "url must be a string." };
  }

  const url = value.trim();
  if (!url) {
    if (required) {
      return { ok: false, error: "url is required for image, video, and link assets." };
    }
    return { ok: true, value: "" };
  }
  if (url.length > MAX_VAULT_URL_LENGTH) {
    return { ok: false, error: `url must be ${MAX_VAULT_URL_LENGTH} characters or fewer.` };
  }
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, error: "url must be an http(s) URL." };
  }

  return { ok: true, value: url };
}

function normalizeVaultContent(value, required) {
  if (value == null || value === "") {
    if (required) {
      return { ok: false, error: "content is required for script and note assets." };
    }
    return { ok: true, value: "" };
  }
  if (typeof value !== "string") {
    return { ok: false, error: "content must be a string." };
  }

  const content = value.trim();
  if (!content) {
    if (required) {
      return { ok: false, error: "content is required for script and note assets." };
    }
    return { ok: true, value: "" };
  }
  if (content.length > MAX_VAULT_CONTENT_LENGTH) {
    return { ok: false, error: `content must be ${MAX_VAULT_CONTENT_LENGTH} characters or fewer.` };
  }

  return { ok: true, value: content };
}

function vaultPayloadNeeds(assetType) {
  return {
    url: VAULT_URL_TYPES.includes(assetType),
    content: VAULT_CONTENT_TYPES.includes(assetType)
  };
}

export function validateVaultCreate(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Vault payload must be a JSON object." };
  }

  const brand = typeof body.brand === "string" ? body.brand.trim() : "";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const assetType = String(body.asset_type || "").trim().toLowerCase();

  if (!brand) {
    return { ok: false, error: "brand is required." };
  }
  if (brand.length > MAX_VAULT_BRAND_LENGTH) {
    return { ok: false, error: `brand must be ${MAX_VAULT_BRAND_LENGTH} characters or fewer.` };
  }
  if (!title) {
    return { ok: false, error: "title is required." };
  }
  if (title.length > MAX_VAULT_TITLE_LENGTH) {
    return { ok: false, error: `title must be ${MAX_VAULT_TITLE_LENGTH} characters or fewer.` };
  }
  if (!VAULT_ASSET_TYPES.includes(assetType)) {
    return { ok: false, error: "asset_type must be image, video, script, link, or note." };
  }

  const needs = vaultPayloadNeeds(assetType);
  const url = normalizeVaultUrl(body.url, needs.url);
  if (!url.ok) {
    return url;
  }
  const content = normalizeVaultContent(body.content, needs.content);
  if (!content.ok) {
    return content;
  }
  const tags = normalizeVaultTags(body.tags);
  if (!tags.ok) {
    return tags;
  }

  return {
    ok: true,
    value: {
      brand,
      title,
      asset_type: assetType,
      url: url.value,
      content: content.value,
      tags: tags.value
    }
  };
}

export function validateVaultPatch(body, current = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Update payload must be a JSON object." };
  }

  const patch = {};

  if (body.brand !== undefined) {
    if (typeof body.brand !== "string" || !body.brand.trim()) {
      return { ok: false, error: "brand must be a non-empty string." };
    }
    const brand = body.brand.trim();
    if (brand.length > MAX_VAULT_BRAND_LENGTH) {
      return { ok: false, error: `brand must be ${MAX_VAULT_BRAND_LENGTH} characters or fewer.` };
    }
    patch.brand = brand;
  }

  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return { ok: false, error: "title must be a non-empty string." };
    }
    const title = body.title.trim();
    if (title.length > MAX_VAULT_TITLE_LENGTH) {
      return { ok: false, error: `title must be ${MAX_VAULT_TITLE_LENGTH} characters or fewer.` };
    }
    patch.title = title;
  }

  if (body.asset_type !== undefined) {
    const assetType = String(body.asset_type).trim().toLowerCase();
    if (!VAULT_ASSET_TYPES.includes(assetType)) {
      return { ok: false, error: "asset_type must be image, video, script, link, or note." };
    }
    patch.asset_type = assetType;
  }

  if (body.url !== undefined) {
    const url = normalizeVaultUrl(body.url, false);
    if (!url.ok) {
      return url;
    }
    patch.url = url.value;
  }

  if (body.content !== undefined) {
    const content = normalizeVaultContent(body.content, false);
    if (!content.ok) {
      return content;
    }
    patch.content = content.value;
  }

  if (body.tags !== undefined) {
    const tags = normalizeVaultTags(body.tags);
    if (!tags.ok) {
      return tags;
    }
    patch.tags = tags.value;
  }

  if (!Object.keys(patch).length) {
    return { ok: false, error: "Provide at least one vault field to update." };
  }

  const nextType = patch.asset_type || current.asset_type;
  const nextUrl = patch.url !== undefined ? patch.url : current.url;
  const nextContent = patch.content !== undefined ? patch.content : current.content;
  const needs = vaultPayloadNeeds(nextType);

  if (needs.url && !String(nextUrl || "").trim()) {
    return { ok: false, error: "url is required for image, video, and link assets." };
  }
  if (needs.content && !String(nextContent || "").trim()) {
    return { ok: false, error: "content is required for script and note assets." };
  }

  return { ok: true, value: patch };
}

export function validateVaultFilters(searchParams) {
  const filters = {
    brand: clipText(searchParams.get("brand"), MAX_VAULT_BRAND_LENGTH),
    asset_type: ""
  };

  const assetType = searchParams.get("asset_type");
  if (assetType) {
    const normalized = String(assetType).trim().toLowerCase();
    if (!VAULT_ASSET_TYPES.includes(normalized)) {
      return { ok: false, error: "asset_type filter must be image, video, script, link, or note." };
    }
    filters.asset_type = normalized;
  }

  return { ok: true, value: filters };
}

export async function logDefenseEvent(env, event) {
  if (!env?.DB) {
    return null;
  }

  const ipHash = event.ip_hash_or_redacted || await hashIp(event.ip || "unknown", env.OWNER_ACCESS_KEY);

  await env.DB.prepare(
    `INSERT INTO defense_events (event_type, route, ip_hash_or_redacted, reason, created_at)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(
      event.event_type,
      event.route || "",
      ipHash,
      event.reason || "",
      new Date().toISOString()
    )
    .run();

  return ipHash;
}
