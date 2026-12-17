import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { journeyRouter } from "../src/routes/journey.js";
import type { JourneyStep } from "../src/data/journey.js";

const MB5 = 5 * 1024 * 1024;
const pdf = { fileName: "passport.pdf", contentType: "application/pdf", sizeBytes: 1000 };

// The journey as it was before story #12, with the candidate on the Documents step.
// The default seed now starts on "Profile submitted", so the Documents tests below mount this seed.
const documentsStageSeed: JourneyStep[] = [
  { id: "profile-submitted", name: "Profile submitted", status: "completed", documents: [] },
  { id: "screening", name: "Screening", status: "completed", documents: [] },
  { id: "interviews", name: "Interviews", status: "completed", documents: [] },
  {
    id: "documents",
    name: "Documents",
    status: "current",
    documents: [
      { id: "id-proof", name: "ID proof", status: "required" },
      { id: "education-certificates", name: "Education certificates", status: "required" },
      { id: "previous-employment-letter", name: "Previous employment letter", status: "required" }
    ]
  },
  { id: "offer-rolled-out", name: "Offer rolled out", status: "upcoming", documents: [] }
];

function docsApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/journey", journeyRouter(documentsStageSeed));
  return app;
}

describe("GET /api/journey", () => {
  it("returns the five steps in order with ids, names, statuses and documents", async () => {
    const res = await request(docsApp()).get("/api/journey");
    expect(res.status).toBe(200);
    expect(res.body.map((s: JourneyStep) => s.name)).toEqual([
      "Profile submitted",
      "Screening",
      "Interviews",
      "Documents",
      "Offer rolled out"
    ]);
    expect(res.body.map((s: JourneyStep) => s.id)).toEqual([
      "profile-submitted",
      "screening",
      "interviews",
      "documents",
      "offer-rolled-out"
    ]);
    expect(res.body.map((s: JourneyStep) => s.status)).toEqual([
      "completed",
      "completed",
      "completed",
      "current",
      "upcoming"
    ]);
  });

  it("seeds the Documents step with three required documents and no file details", async () => {
    const res = await request(docsApp()).get("/api/journey");
    const step = res.body.find((s: JourneyStep) => s.id === "documents");
    expect(step.documents).toEqual([
      { id: "id-proof", name: "ID proof", status: "required" },
      { id: "education-certificates", name: "Education certificates", status: "required" },
      { id: "previous-employment-letter", name: "Previous employment letter", status: "required" }
    ]);
    for (const s of res.body.filter((s: JourneyStep) => s.id !== "documents")) {
      expect(s.documents).toEqual([]);
    }
  });

  it("does not share state between app instances", async () => {
    const first = docsApp();
    await request(first).post("/api/journey/documents/id-proof").send(pdf);
    const res = await request(docsApp()).get("/api/journey");
    const doc = res.body.find((s: JourneyStep) => s.id === "documents").documents[0];
    expect(doc.status).toBe("required");
  });
});

describe("POST /api/journey/documents/:id", () => {
  it("marks the document as submitted and returns it", async () => {
    const app = docsApp();
    const res = await request(app).post("/api/journey/documents/id-proof").send(pdf);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: "id-proof", name: "ID proof", status: "submitted", fileName: "passport.pdf" });
    expect(new Date(res.body.submittedAt).toISOString()).toBe(res.body.submittedAt);

    const list = await request(app).get("/api/journey");
    const doc = list.body.find((s: JourneyStep) => s.id === "documents").documents[0];
    expect(doc).toMatchObject({ status: "submitted", fileName: "passport.pdf", submittedAt: res.body.submittedAt });
  });

  it("accepts JPG and PNG files", async () => {
    const app = docsApp();
    const jpg = await request(app)
      .post("/api/journey/documents/education-certificates")
      .send({ fileName: "degree.jpg", contentType: "image/jpeg", sizeBytes: 10 });
    expect(jpg.status).toBe(200);
    const png = await request(app)
      .post("/api/journey/documents/previous-employment-letter")
      .send({ fileName: "letter.png", contentType: "image/png", sizeBytes: 10 });
    expect(png.status).toBe(200);
  });

  it("returns 404 for an unknown document", async () => {
    const res = await request(docsApp()).post("/api/journey/documents/nope").send(pdf);
    expect(res.status).toBe(404);
    expect(res.body.error).toEqual(expect.any(String));
  });

  it("returns 400 for a type that isn't PDF, JPG or PNG", async () => {
    const res = await request(docsApp())
      .post("/api/journey/documents/id-proof")
      .send({ fileName: "notes.txt", contentType: "text/plain", sizeBytes: 10 });
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
  });

  it("accepts exactly 5 MB and rejects one byte more", async () => {
    const app = docsApp();
    const over = await request(app).post("/api/journey/documents/id-proof").send({ ...pdf, sizeBytes: MB5 + 1 });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    const exact = await request(app).post("/api/journey/documents/id-proof").send({ ...pdf, sizeBytes: MB5 });
    expect(exact.status).toBe(200);
  });

  it("returns 400 for a missing or ill-typed field", async () => {
    const app = docsApp();
    const post = (body: unknown) => request(app).post("/api/journey/documents/id-proof").send(body as object);
    expect((await post({})).status).toBe(400);
    expect((await post({ ...pdf, fileName: "" })).status).toBe(400);
    expect((await post({ ...pdf, contentType: 5 })).status).toBe(400);
    expect((await post({ ...pdf, sizeBytes: "10" })).status).toBe(400);
    expect((await post({ ...pdf, sizeBytes: -1 })).status).toBe(400);
  });

  it("returns 400 when the document isn't in the current step", async () => {
    const seed: JourneyStep[] = [
      { id: "documents", name: "Documents", status: "current", documents: [] },
      {
        id: "offer-rolled-out",
        name: "Offer rolled out",
        status: "upcoming",
        documents: [{ id: "offer-letter-ack", name: "Offer letter acknowledgement", status: "required" }]
      }
    ];
    const app = express();
    app.use(express.json());
    app.use("/api/journey", journeyRouter(seed));
    const res = await request(app).post("/api/journey/documents/offer-letter-ack").send(pdf);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Document is not in the current step");
  });

  it("does not move the step forward when every document is submitted", async () => {
    const app = docsApp();
    for (const id of ["id-proof", "education-certificates", "previous-employment-letter"]) {
      expect((await request(app).post(`/api/journey/documents/${id}`).send(pdf)).status).toBe(200);
    }
    const res = await request(app).get("/api/journey");
    expect(res.body.map((s: JourneyStep) => s.status)).toEqual([
      "completed",
      "completed",
      "completed",
      "current",
      "upcoming"
    ]);
  });
});

const cv = { fileName: "jane-cv.pdf", contentType: "application/pdf", sizeBytes: 2000 };
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const statuses = (body: JourneyStep[]) => body.map((s) => s.status);
const profileStep = (body: Array<JourneyStep & { profile?: Record<string, unknown> }>) =>
  body.find((s) => s.id === "profile-submitted") as JourneyStep & { profile?: Record<string, unknown> };

describe("default seed for a new candidate (story #12)", () => {
  it("AC-13/AC-16 starts a new candidate on 'Profile submitted' with the other four steps upcoming and no profile", async () => {
    const res = await request(createApp()).get("/api/journey");
    expect(res.status).toBe(200);
    expect(res.body.map((s: JourneyStep) => s.id)).toEqual([
      "profile-submitted",
      "screening",
      "interviews",
      "documents",
      "offer-rolled-out"
    ]);
    expect(statuses(res.body)).toEqual(["current", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(profileStep(res.body).profile).toBeUndefined();
  });

  it("keeps the three required documents on the Documents step", async () => {
    const res = await request(createApp()).get("/api/journey");
    const step = res.body.find((s: JourneyStep) => s.id === "documents");
    expect(step.documents.map((d: { id: string }) => d.id)).toEqual([
      "id-proof",
      "education-certificates",
      "previous-employment-letter"
    ]);
  });
});

describe("POST /api/journey/profile", () => {
  it("AC-13 saves the profile, completes the Profile step, makes Screening current and returns the updated journey", async () => {
    const app = createApp();
    const res = await request(app)
      .post("/api/journey/profile")
      .send({ ...cv, rolesOfInterest: "Frontend engineer", preferredLocation: "Leeds" });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(5);
    expect(statuses(res.body)).toEqual(["completed", "current", "upcoming", "upcoming", "upcoming"]);
    const profile = profileStep(res.body).profile;
    expect(profile).toMatchObject({
      fileName: "jane-cv.pdf",
      contentType: "application/pdf",
      sizeBytes: 2000,
      rolesOfInterest: "Frontend engineer",
      preferredLocation: "Leeds"
    });
    expect(new Date(String(profile?.submittedAt)).toISOString()).toBe(profile?.submittedAt);
  });

  it("AC-13 returns the journey in the same shape as GET /api/journey", async () => {
    const app = createApp();
    const res = await request(app).post("/api/journey/profile").send(cv);
    const list = await request(app).get("/api/journey");
    expect(res.body).toEqual(list.body);
  });

  it("AC-13 accepts Word files (.doc and .docx)", async () => {
    const doc = await request(createApp())
      .post("/api/journey/profile")
      .send({ fileName: "cv.doc", contentType: "application/msword", sizeBytes: 10 });
    expect(doc.status).toBe(200);
    const docx = await request(createApp())
      .post("/api/journey/profile")
      .send({ fileName: "cv.docx", contentType: DOCX, sizeBytes: 10 });
    expect(docx.status).toBe(200);
  });

  it("AC-9/AC-13 accepts the profile file alone, leaving roles and location absent", async () => {
    const app = createApp();
    const res = await request(app).post("/api/journey/profile").send(cv);
    expect(res.status).toBe(200);
    const profile = profileStep(res.body).profile ?? {};
    expect(profile.fileName).toBe("jane-cv.pdf");
    expect(profile.rolesOfInterest ?? "").toBe("");
    expect(profile.preferredLocation ?? "").toBe("");
  });

  it("AC-13 stores file details only, never file contents", async () => {
    const app = createApp();
    await request(app).post("/api/journey/profile").send({ ...cv, contents: "JVBERi0xLjQK" });
    const list = await request(app).get("/api/journey");
    expect(JSON.stringify(list.body)).not.toContain("JVBERi0xLjQK");
    expect(Object.keys(profileStep(list.body).profile ?? {})).not.toContain("contents");
  });

  it("AC-14 returns 400 when the file details are missing or ill-typed", async () => {
    const app = createApp();
    const post = (body: unknown) => request(app).post("/api/journey/profile").send(body as object);
    for (const body of [
      {},
      { ...cv, fileName: undefined },
      { ...cv, fileName: "" },
      { ...cv, fileName: 5 },
      { ...cv, contentType: undefined },
      { ...cv, sizeBytes: undefined },
      { ...cv, sizeBytes: "10" },
      { ...cv, sizeBytes: -1 }
    ]) {
      const res = await post(body);
      expect(res.status).toBe(400);
      expect(res.body.error).toEqual(expect.any(String));
    }
  });

  it("AC-14 returns 400 when the type isn't PDF or Word", async () => {
    const app = createApp();
    for (const contentType of ["image/png", "image/jpeg", "text/plain"]) {
      const res = await request(app).post("/api/journey/profile").send({ ...cv, contentType });
      expect(res.status).toBe(400);
      expect(res.body.error).toEqual(expect.any(String));
    }
  });

  it("AC-14 rejects a file one byte over 5 MB and accepts exactly 5 MB", async () => {
    const app = createApp();
    const over = await request(app).post("/api/journey/profile").send({ ...cv, sizeBytes: MB5 + 1 });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    const exact = await request(app).post("/api/journey/profile").send({ ...cv, sizeBytes: MB5 });
    expect(exact.status).toBe(200);
  });

  it("AC-14 rejects roles over 500 characters and accepts exactly 500", async () => {
    const app = createApp();
    const over = await request(app).post("/api/journey/profile").send({ ...cv, rolesOfInterest: "r".repeat(501) });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    const exact = await request(app).post("/api/journey/profile").send({ ...cv, rolesOfInterest: "r".repeat(500) });
    expect(exact.status).toBe(200);
  });

  it("AC-14 rejects a location over 100 characters and accepts exactly 100", async () => {
    const app = createApp();
    const over = await request(app).post("/api/journey/profile").send({ ...cv, preferredLocation: "l".repeat(101) });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    const exact = await request(app).post("/api/journey/profile").send({ ...cv, preferredLocation: "l".repeat(100) });
    expect(exact.status).toBe(200);
  });

  it("AC-14 returns 400 for text fields that aren't strings", async () => {
    const app = createApp();
    expect((await request(app).post("/api/journey/profile").send({ ...cv, rolesOfInterest: 5 })).status).toBe(400);
    expect((await request(app).post("/api/journey/profile").send({ ...cv, preferredLocation: ["x"] })).status).toBe(400);
  });

  it("AC-14 leaves the journey unchanged after a 400", async () => {
    const app = createApp();
    await request(app).post("/api/journey/profile").send({ ...cv, contentType: "image/png" });
    const list = await request(app).get("/api/journey");
    expect(statuses(list.body)).toEqual(["current", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(profileStep(list.body).profile).toBeUndefined();
  });

  it("AC-15 returns 409 when the profile has already been submitted, and keeps the first profile", async () => {
    const app = createApp();
    expect((await request(app).post("/api/journey/profile").send({ ...cv, preferredLocation: "Leeds" })).status).toBe(200);
    const again = await request(app)
      .post("/api/journey/profile")
      .send({ fileName: "other.pdf", contentType: "application/pdf", sizeBytes: 5, preferredLocation: "York" });
    expect(again.status).toBe(409);
    expect(again.body.error).toEqual(expect.any(String));
    const list = await request(app).get("/api/journey");
    expect(profileStep(list.body).profile).toMatchObject({ fileName: "jane-cv.pdf", preferredLocation: "Leeds" });
    expect(statuses(list.body)).toEqual(["completed", "current", "upcoming", "upcoming", "upcoming"]);
  });

  it("AC-15 returns 409 for an already submitted profile even when the new body is invalid", async () => {
    const app = createApp();
    await request(app).post("/api/journey/profile").send(cv);
    const again = await request(app).post("/api/journey/profile").send({});
    expect(again.status).toBe(409);
  });

  it("AC-16 GET /api/journey includes the submitted profile details on the Profile step", async () => {
    const app = createApp();
    const posted = await request(app)
      .post("/api/journey/profile")
      .send({ ...cv, rolesOfInterest: "Data analyst", preferredLocation: "Remote" });
    const list = await request(app).get("/api/journey");
    expect(profileStep(list.body).profile).toEqual({
      fileName: "jane-cv.pdf",
      contentType: "application/pdf",
      sizeBytes: 2000,
      rolesOfInterest: "Data analyst",
      preferredLocation: "Remote",
      submittedAt: profileStep(posted.body).profile?.submittedAt
    });
    expect(statuses(list.body)).toEqual(["completed", "current", "upcoming", "upcoming", "upcoming"]);
  });

  it("does not share a submitted profile between app instances", async () => {
    await request(createApp()).post("/api/journey/profile").send(cv);
    const res = await request(createApp()).get("/api/journey");
    expect(profileStep(res.body).profile).toBeUndefined();
    expect(res.body[0].status).toBe("current");
  });
});
