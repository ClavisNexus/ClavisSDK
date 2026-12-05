import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveSession } from "./session-store.js";
import { createSetupClient } from "./setup-client.js";
import type { SetupOrigins } from "./types.js";

/** The origins the session was saved with at login */
const saved: SetupOrigins = {
  apiOrigin: "https://api.test",
  idOrigin: "https://id.test",
  developersOrigin: "https://developers.test",
};

const ORG = "550e8400-e29b-41d4-a716-446655440000";

type Call = { url: URL; authorization: string | null };

let calls: Call[] = [];
let dir = "";
let sessionPath = "";

beforeEach(async () => {
  calls = [];
  dir = await mkdtemp(join(tmpdir(), "clavis-status-"));
  sessionPath = join(dir, "session.json");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const call: Call = { url: new URL(url), authorization: new Headers(init?.headers).get("authorization") };
      calls.push(call);
      switch (call.url.pathname) {
        case "/orgs":
          return Response.json({ orgs: [{ org_id: ORG, name: "North", primary_domain: "north.example", org_status: "active" }] });
        case `/orgs/${ORG}`:
          return Response.json({ setup_complete: true });
        case `/orgs/${ORG}/card`:
          return Response.json({ capabilities: { signature: { open: true } }, incorporation: null });
        case `/orgs/${ORG}/apps`:
          return Response.json({ apps: [] });
        default:
          return Response.json({ error: "NOT_FOUND" }, { status: 404 });
      }
    }),
  );
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe("status", () => {
  it("sends the token only to the origins the session was saved with, not to other origins the env names now", async () => {
    await saveSession({ accessToken: "tok", sub: "sub-1" }, saved, sessionPath);
    vi.stubEnv("CLAVIS_API_ORIGIN", "https://api.elsewhere.test");
    vi.stubEnv("CLAVIS_ID_ORIGIN", "https://id.elsewhere.test");
    vi.stubEnv("CLAVIS_DEVELOPERS_ORIGIN", "https://developers.elsewhere.test");
    const setup = createSetupClient({ sessionPath, openBrowser: false });
    expect(setup.origins.apiOrigin).toBe("https://api.elsewhere.test");

    const out = await setup.status();

    expect(out).toMatchObject({
      ok: true,
      data: { logged_in: true, sub: "sub-1", orgs: [{ org_id: ORG, setup_complete: true, signature_card: "active", apps: [] }] },
    });
    expect(calls.filter((c) => c.url.hostname.endsWith("elsewhere.test"))).toEqual([]);
    expect(calls.map((c) => `${c.url.origin} ${c.authorization}`)).toEqual([
      "https://api.test Bearer tok",
      "https://api.test Bearer tok",
      "https://api.test Bearer tok",
      "https://api.test Bearer tok",
    ]);
  });

  it("asks nothing when no one is logged in", async () => {
    vi.stubEnv("CLAVIS_API_ORIGIN", "https://api.elsewhere.test");
    const out = await createSetupClient({ sessionPath, openBrowser: false }).status();
    expect(out).toEqual({ ok: true, data: { logged_in: false, orgs: [] } });
    expect(calls).toEqual([]);
  });
});
