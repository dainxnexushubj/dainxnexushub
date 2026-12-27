// D.A.I.N.X NEXUS
// SOCIAL DISPATCH SEAM
// Version 3.0 — webhook when configured, otherwise promote to ready

import ContentMemory from "./content-memory.js";

const UNCONFIGURED_NOTE =
  "Social webhook/platform tokens are not connected yet. Item marked ready for manual posting.";

export function isSocialDispatchConfigured(env) {
  return Boolean(env?.SOCIAL_POST_WEBHOOK_URL);
}

export function isAutoQueueEnabled(env) {
  const value = String(env?.SOCIAL_AUTO_QUEUE || "").trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

function dispatchPayload(post) {
  return {
    id: post.id,
    brand: post.brand,
    post_number: post.post_number,
    day_number: post.day_number,
    slot: post.slot,
    theme_style: post.theme_style,
    expression_tag: post.expression_tag,
    pillar: post.pillar,
    quote_text: post.quote_text,
    caption: post.caption,
    hashtags: post.hashtags,
    platforms: post.platforms,
    media_url: post.media_url,
    media_kind: post.media_kind,
    scheduled_for: post.scheduled_for,
    source_type: post.source_type
  };
}

async function postWebhook(env, post) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json"
  };

  if (env.SOCIAL_POST_WEBHOOK_TOKEN) {
    headers.Authorization = `Bearer ${env.SOCIAL_POST_WEBHOOK_TOKEN}`;
  }

  const response = await fetch(env.SOCIAL_POST_WEBHOOK_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(dispatchPayload(post))
  });

  return response;
}

export async function dispatchContentItem(env, post) {
  if (!post) {
    return { ok: false, error: "Content item not found." };
  }

  if (!isSocialDispatchConfigured(env)) {
    const updated = await ContentMemory.updatePost(env.DB, post.id, {
      status: "ready",
      dispatch_note: UNCONFIGURED_NOTE
    });

    return {
      ok: true,
      configured: false,
      posted: false,
      message: UNCONFIGURED_NOTE,
      post: updated
    };
  }

  try {
    const response = await postWebhook(env, post);
    if (response.status >= 200 && response.status < 300) {
      const updated = await ContentMemory.updatePost(env.DB, post.id, {
        status: "posted",
        dispatch_note: "Dispatched to the configured social webhook."
      });

      return {
        ok: true,
        configured: true,
        posted: true,
        message: "Dispatched to the configured social webhook.",
        post: updated
      };
    }

    const note = `Social webhook returned HTTP ${response.status}. Item was not marked posted.`;
    const updated = await ContentMemory.updatePost(env.DB, post.id, {
      dispatch_note: note
    });

    return {
      ok: false,
      configured: true,
      posted: false,
      error: note,
      post: updated
    };
  } catch (error) {
    const note = `Social webhook request failed: ${error.message}`;
    const updated = await ContentMemory.updatePost(env.DB, post.id, {
      dispatch_note: note
    });

    return {
      ok: false,
      configured: true,
      posted: false,
      error: note,
      post: updated
    };
  }
}

function slotForCron(cron) {
  if (cron === "11 12 * * *") {
    return "morning";
  }
  if (cron === "11 0 * * *") {
    return "evening";
  }
  return "";
}

export async function runScheduledDispatch(env, cron = "") {
  if (!env?.DB) {
    return { ok: true, skipped: true, reason: "Content storage is not configured." };
  }

  try {
    const nowIso = new Date().toISOString();
    const due = await ContentMemory.listDueScheduled(env.DB, nowIso);
    const results = [];

    for (const item of due) {
      results.push(await dispatchContentItem(env, item));
    }

    if (isAutoQueueEnabled(env)) {
      const slot = slotForCron(cron);
      if (slot) {
        const next = await ContentMemory.nextQueuedSlotPost(env.DB, slot);
        if (next) {
          results.push(await dispatchContentItem(env, next));
        }
      }
    }

    return {
      ok: true,
      processed: results.length,
      results: results.map((result) => ({
        id: result.post?.id,
        status: result.post?.status,
        posted: result.posted === true
      }))
    };
  } catch (error) {
    console.error(JSON.stringify({ message: "scheduled content dispatch skipped", error: error.message }));
    return {
      ok: true,
      skipped: true,
      reason: "Content queue is unavailable or not migrated yet."
    };
  }
}

export async function maybeStoreMedia(env, id, mediaUrl) {
  if (!env?.MEDIA_BUCKET || !mediaUrl || !mediaUrl.startsWith("data:")) {
    return mediaUrl || "";
  }

  const match = mediaUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return mediaUrl;
  }

  try {
    const contentType = match[1];
    const binary = Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0));
    const extension = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
    await env.MEDIA_BUCKET.put(`content/${id}.${extension}`, binary, {
      httpMetadata: { contentType }
    });
  } catch (error) {
    console.error(JSON.stringify({ message: "optional media bucket write skipped", error: error.message }));
  }

  return mediaUrl;
}
