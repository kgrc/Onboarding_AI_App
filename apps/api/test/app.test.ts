import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("API", () => {
  it("reports health", async () => {
    const res = await request(createApp()).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it("lists onboarding tasks", async () => {
    const res = await request(createApp()).get("/api/onboarding/tasks");
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0]).toMatchObject({ id: "t1", status: "todo" });
  });

  it("marks a task done", async () => {
    const app = createApp();
    const res = await request(app).patch("/api/onboarding/tasks/t2").send({ status: "done" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("done");
    const list = await request(app).get("/api/onboarding/tasks");
    expect(list.body.find((t: { id: string }) => t.id === "t2").status).toBe("done");
  });

  it("rejects an unknown task and a bad status", async () => {
    const app = createApp();
    expect((await request(app).patch("/api/onboarding/tasks/nope").send({ status: "done" })).status).toBe(404);
    expect((await request(app).patch("/api/onboarding/tasks/t1").send({ status: "maybe" })).status).toBe(400);
  });
});
