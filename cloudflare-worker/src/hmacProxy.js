async function signWorkerRequestHex(secret, canonical) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const FORWARDED_PATHS = [
  "/sync/beacon",
  "/ai/quota-status",
  "/ai/proxy",
  "/ai/fast-refine",
  "/api/ai/stt",
  "/youtube/subtitles"
];

/**
 * Transition proxy helper: completely inactive unless BOTH env.BACKEND_ORIGIN
 * and env.WORKER_HMAC_SECRET are explicitly configured in Cloudflare Worker secrets.
 */
export async function maybeForwardToSelfHosted(request, env, pathname, corsHeaders) {
  const backendOrigin = String(env?.BACKEND_ORIGIN || "").trim().replace(/\/+$/, "");
  const hmacSecret = String(env?.WORKER_HMAC_SECRET || "").trim();
  if (!backendOrigin || !hmacSecret) {
    return null;
  }

  const shouldForward =
    pathname === "/" || FORWARDED_PATHS.some((p) => pathname.endsWith(p));
  if (!shouldForward) {
    return null;
  }

  const incomingUrl = new URL(request.url);
  const targetPath = pathname === "/" ? "/ai/proxy" : pathname;
  const targetUrl = `${backendOrigin}${targetPath}${incomingUrl.search}`;

  const timestamp = String(Date.now());
  const canonical = `${timestamp}.${request.method.toUpperCase()}.${targetPath}`;
  const signature = await signWorkerRequestHex(hmacSecret, canonical);

  const forwardHeaders = new Headers();
  const passthroughHeaders = [
    "content-type",
    "authorization",
    "x-ai-feature",
    "x-client-platform",
    "x-class-group-id"
  ];
  for (const h of passthroughHeaders) {
    const val = request.headers.get(h);
    if (val) forwardHeaders.set(h, val);
  }
  forwardHeaders.set("X-Lzh-Worker-Timestamp", timestamp);
  forwardHeaders.set("X-Lzh-Worker-Signature", signature);

  const init = {
    method: request.method,
    headers: forwardHeaders
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  const upstreamRes = await fetch(targetUrl, init);
  const respHeaders = new Headers(upstreamRes.headers);
  for (const [k, v] of Object.entries(corsHeaders || {})) {
    if (!respHeaders.has(k)) respHeaders.set(k, v);
  }
  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    headers: respHeaders
  });
}
