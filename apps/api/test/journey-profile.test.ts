import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { JourneyStep } from "../src/data/journey.js";

const MB5 = 5 * 1024 * 1024;
const PDF = "application/pdf";
const DOC = "application/msword";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const cv = { fileName: "jane-cv.pdf", contentType: PDF, sizeBytes: 120_000 };

const postProfile = (app: ReturnType<typeof createApp>, body: unknown) =>
  request(app).post("/api/journey/profile").send(body as object);
const statuses = (steps: JourneyStep[]) => steps.map((s) => s.status);
const profileStep = (steps: JourneyStep[]) => steps.find((s) => s.id === "profile-submitted") as JourneyStep & {
  profile?: Record<string, unknown>;
};

describe("POST /api/journey/profile", () => {
  it("AC-13 saves the profile, completes the Profile step, makes Screening current and returns the journey", async () => {
    const app = createApp();
    const res = await postProfile(app, { ...cv, rolesOfInterest: "Backend engineer", preferredLocation: "Chennai" });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.map((s: JourneyStep) => s.id)).toEqual([
      "profile-submitted",
      "screening",
      "interviews",
      "documents",
      "offer-rolled-out"
    ]);
    expect(statuses(res.body)).toEqual(["completed", "current", "upcoming", "upcoming", "upcoming"]);
    const profile = profileStep(res.body).profile;
    expect(profile).toMatchObject({
      fileName: "jane-cv.pdf",
      contentType: PDF,
      sizeBytes: 120_000,
      rolesOfInterest: "Backend engineer",
      preferredLocation: "Chennai"
    });
    expect(new Date(String(profile?.submittedAt)).toISOString()).toBe(profile?.submittedAt);
  });

  it("AC-13 keeps the Documents step's required documents untouched", async () => {
    const res = await postProfile(createApp(), cv);
    const docs = res.body.find((s: JourneyStep) => s.id === "documents").documents;
    expect(docs.map((d: { status: string }) => d.status)).toEqual(["required", "required", "required"]);
  });

  it("AC-13 accepts Word .doc and .docx content types", async () => {
    expect((await postProfile(createApp(), { ...cv, fileName: "cv.doc", contentType: DOC })).status).toBe(200);
    expect((await postProfile(createApp(), { ...cv, fileName: "cv.docx", contentType: DOCX })).status).toBe(200);
  });

  it("AC-13 accepts only the file details, with the optional text fields left out", async () => {
    const res = await postProfile(createApp(), cv);
    expect(res.status).toBe(200);
    expect(statuses(res.body)).toEqual(["completed", "current", "upcoming", "upcoming", "upcoming"]);
  });

  it("AC-14 returns 400 when the file details are missing", async () => {
    const app = createApp();
    for (const body of [
      {},
      { contentType: PDF, sizeBytes: 10 },
      { ...cv, fileName: "" },
      { fileName: "cv.pdf", sizeBytes: 10 },
      { fileName: "cv.pdf", contentType: PDF }
    ]) {
      const res = await postProfile(app, body);
      expect(res.status).toBe(400);
      expect(res.body.error).toEqual(expect.any(String));
    }
  });

  it("AC-14 returns 400 for an ill-typed size or text field", async () => {
    const app = createApp();
    expect((await postProfile(app, { ...cv, sizeBytes: "10" })).status).toBe(400);
    expect((await postProfile(app, { ...cv, sizeBytes: -1 })).status).toBe(400);
    expect((await postProfile(app, { ...cv, contentType: 5 })).status).toBe(400);
    expect((await postProfile(app, { ...cv, rolesOfInterest: 42 })).status).toBe(400);
    expect((await postProfile(app, { ...cv, preferredLocation: ["Chennai"] })).status).toBe(400);
  });

  it("AC-14 returns 400 for a type that isn't PDF or Word", async () => {
    const app = createApp();
    for (const contentType of ["image/png", "image/jpeg", "text/plain", ""]) {
      const res = await postProfile(app, { ...cv, contentType });
      expect(res.status).toBe(400);
      expect(res.body.error).toEqual(expect.any(String));
    }
  });

  it("AC-14 accepts exactly 5 MB and rejects one byte more", async () => {
    const over = await postProfile(createApp(), { ...cv, sizeBytes: MB5 + 1 });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    expect((await postProfile(createApp(), { ...cv, sizeBytes: MB5 })).status).toBe(200);
  });

  it("AC-14 rejects roles over 500 characters and accepts exactly 500", async () => {
    const over = await postProfile(createApp(), { ...cv, rolesOfInterest: "r".repeat(501) });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    expect((await postProfile(createApp(), { ...cv, rolesOfInterest: "r".repeat(500) })).status).toBe(200);
  });

  it("AC-14 rejects a location over 100 characters and accepts exactly 100", async () => {
    const over = await postProfile(createApp(), { ...cv, preferredLocation: "l".repeat(101) });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    expect((await postProfile(createApp(), { ...cv, preferredLocation: "l".repeat(100) })).status).toBe(200);
  });

  it("AC-14 leaves the journey unchanged after a 400, so a later valid submit still succeeds", async () => {
    const app = createApp();
    expect((await postProfile(app, { ...cv, contentType: "image/png" })).status).toBe(400);
    const list = await request(app).get("/api/journey");
    expect(statuses(list.body)).toEqual(["current", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(profileStep(list.body).profile).toBeUndefined();
    expect((await postProfile(app, cv)).status).toBe(200);
  });

  it("AC-15 returns 409 when the profile has already been submitted", async () => {
    const app = createApp();
    expect((await postProfile(app, cv)).status).toBe(200);
    const again = await postProfile(app, { ...cv, fileName: "other.pdf" });
    expect(again.status).toBe(409);
    expect(again.body.error).toEqual(expect.any(String));
    const list = await request(app).get("/api/journey");
    expect(profileStep(list.body).profile?.fileName).toBe("jane-cv.pdf");
    expect(statuses(list.body)).toEqual(["completed", "current", "upcoming", "upcoming", "upcoming"]);
  });

  it("does not share a submitted profile between app instances", async () => {
    expect((await postProfile(createApp(), cv)).status).toBe(200);
    const res = await request(createApp()).get("/api/journey");
    expect(statuses(res.body)).toEqual(["current", "upcoming", "upcoming", "upcoming", "upcoming"]);
  });
});

describe("GET /api/journey profile details", () => {
  it("AC-16 has no profile details on the Profile step before submitting", async () => {
    const res = await request(createApp()).get("/api/journey");
    expect(profileStep(res.body).status).toBe("current");
    expect(profileStep(res.body).profile).toBeUndefined();
  });

  it("AC-16 includes the submitted profile details on the Profile step", async () => {
    const app = createApp();
    const post = await postProfile(app, { ...cv, rolesOfInterest: "Data analyst", preferredLocation: "Remote" });
    const res = await request(app).get("/api/journey");
    expect(res.status).toBe(200);
    const profile = profileStep(res.body).profile;
    expect(profile).toEqual({
      fileName: "jane-cv.pdf",
      contentType: PDF,
      sizeBytes: 120_000,
      submittedAt: profileStep(post.body).profile?.submittedAt,
      rolesOfInterest: "Data analyst",
      preferredLocation: "Remote"
    });
  });

  it("AC-16 stores only file details, never file contents", async () => {
    const app = createApp();
    await postProfile(app, { ...cv, contents: "JVBERi0xLjQK" });
    const res = await request(app).get("/api/journey");
    const profile = profileStep(res.body).profile ?? {};
    expect(Object.keys(profile).sort()).toEqual(
      ["contentType", "fileName", "preferredLocation", "rolesOfInterest", "sizeBytes", "submittedAt"]
    );
    expect(JSON.stringify(res.body)).not.toContain("JVBERi0xLjQK");
  });

  it("AC-16 reports optional text left empty as null", async () => {
    const app = createApp();
    await postProfile(app, { ...cv, rolesOfInterest: "", preferredLocation: "   " });
    const res = await request(app).get("/api/journey");
    expect(profileStep(res.body).profile).toMatchObject({ rolesOfInterest: null, preferredLocation: null });
  });
});
