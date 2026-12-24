// Runs only for paths that match no built file. Same rules as deploy/Caddyfile.
const headers = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy":
    "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    // Same address for pages and API, so the browser needs no CORS.
    if (pathname.startsWith("/api/")) return env.API.fetch(request);
    // A missing build file is a 404, never the HTML page, so a stale tab
    // fails loudly instead of loading HTML as a script.
    if (pathname.startsWith("/_app/")) {
      return new Response("Not found", {
        status: 404,
        headers: { ...headers, "Cache-Control": "no-store" },
      });
    }
    const page = await env.ASSETS.fetch(
      new Request(new URL("/200.html", request.url), {
        method: request.method,
        headers: request.headers,
      }),
    );
    const response = new Response(page.body, page);
    for (const [name, value] of Object.entries(headers)) {
      response.headers.set(name, value);
    }
    response.headers.set("Cache-Control", "no-cache");
    return response;
  },
};
