// The admin site as its own Worker ("pluto-admin"), for running without a domain:
// it serves admin/ as static files and passes /api/* to the counting server (pluto-api)
// over a service binding, so the page and its numbers share one address. Cloudflare Access
// is switched on for this Worker's workers.dev address; the counting server still checks the
// Access token itself (accessAllowed in api.ts), so the binding adds no way around the login.
export interface AdminEnv {
  ASSETS: { fetch(req: Request): Promise<Response> };
  /** Missing on branch previews (admin/wrangler.toml), which must never read the real numbers. */
  API?: { fetch(req: Request): Promise<Response> };
  /** Secret, the same on pluto-api: the admin password when Cloudflare Access isn't used. */
  ADMIN_KEY?: string;
}

/** The browser's sign-in box (any name, the password is ADMIN_KEY). */
export function passwordOk(req: Request, key: string): boolean {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Basic ")) return false;
  let pair = "";
  try { pair = atob(auth.slice(6)); } catch { return false; }
  const given = pair.slice(pair.indexOf(":") + 1);
  if (given.length !== key.length) return false;
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= given.charCodeAt(i) ^ key.charCodeAt(i);
  return diff === 0;
}

export default {
  async fetch(req: Request, env: AdminEnv): Promise<Response> {
    const url = new URL(req.url);
    // Password mode (owner 2026-12-03: Cloudflare Access wants a card): every page asks first.
    const key = env.ADMIN_KEY && env.ADMIN_KEY.length >= 32 ? env.ADMIN_KEY : null;
    if (key && !passwordOk(req, key)) {
      return new Response("Sign in to see Pluto's numbers.", { status: 401, headers: { "www-authenticate": 'Basic realm="Pluto admin", charset="UTF-8"', "cache-control": "no-store" } });
    }
    if (url.pathname.startsWith("/api/")) {
      if (req.method !== "GET") return new Response("Not allowed.", { status: 405 });
      // Only the admin route goes through; hello, ping and downloads have their own address.
      const path = url.pathname.slice(4);
      if (!path.startsWith("/v1/admin/")) return new Response("Not found.", { status: 404 });
      if (!env.API) return new Response("Previews have no numbers.", { status: 503 });
      const forward = new Request(new URL(path + url.search, "https://pluto-api"), req);
      forward.headers.delete("x-pluto-admin-key");
      forward.headers.delete("authorization");
      if (key) forward.headers.set("x-pluto-admin-key", key);
      return env.API.fetch(forward);
    }
    return env.ASSETS.fetch(req);
  },
};
