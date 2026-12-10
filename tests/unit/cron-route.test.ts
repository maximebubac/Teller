import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/feed/daily", () => ({ runDailyJobs: vi.fn(async () => ({ offers: {}, viral: { ok: true, skipped: true, count: 0, message: null } })) }));
vi.mock("@/lib/db/client", () => ({ getDb: vi.fn(async () => ({})) }));

const { GET } = await import("@/app/api/cron/route");
const { runDailyJobs } = await import("@/lib/feed/daily");

const req = (auth?: string, query = "") =>
  new NextRequest(`http://localhost/api/cron${query}`, { headers: auth ? { authorization: auth } : {} });

afterEach(() => {
  delete process.env.CRON_SECRET;
  vi.mocked(runDailyJobs).mockClear();
});

describe("Cron-Route", () => {
  it("ist ohne CRON_SECRET aus", async () => {
    expect((await GET(req("Bearer x"))).status).toBe(503);
  });

  it("verlangt das Geheimnis", async () => {
    process.env.CRON_SECRET = "s3cret-lang-genug";
    expect((await GET(req())).status).toBe(401);
    expect((await GET(req("Bearer falsch"))).status).toBe(401);
    expect(runDailyJobs).not.toHaveBeenCalled();
  });

  it("startet die täglichen Aufgaben, mit ?force=1 ohne Cache", async () => {
    process.env.CRON_SECRET = "s3cret-lang-genug";
    const res = await GET(req("Bearer s3cret-lang-genug", "?force=1"));
    expect(res.status).toBe(200);
    expect(vi.mocked(runDailyJobs).mock.calls[0][1]).toEqual({ force: true });
  });
});
