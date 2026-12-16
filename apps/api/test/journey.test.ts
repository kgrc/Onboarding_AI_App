import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { journeyRouter } from "../src/routes/journey.js";
import { seedJourney, type JourneyStep } from "../src/data/journey.js";

const MB5 = 5 * 1024 * 1024;
const pdf = { fileName: "passport.pdf", contentType: "application/pdf", sizeBytes: 1000 };

// The seed now starts on "Profile submitted". The document-upload tests run against the
// same steps with Documents current, the journey state they were written for.
const documentsCurrentSeed: JourneyStep[] = seedJourney.map((s, i) => ({
  ...s,
  status: i < 3 ? "completed" : i === 3 ? "current" : "upcoming"
}));

function documentsApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/journey", journeyRouter(documentsCurrentSeed));
  return app;
}

describe("GET /api/journey", () => {
  it("returns the five steps in order with ids, names, statuses and documents", async () => {
    const res = await request(createApp()).get("/api/journey");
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
      "current",
      "upcoming",
      "upcoming",
      "upcoming",
      "upcoming"
    ]);
  });

  it("T-1 starts a new candidate on 'Profile submitted' with no profile yet", async () => {
    const res = await request(createApp()).get("/api/journey");
    const step = res.body.find((s: JourneyStep) => s.id === "profile-submitted");
    expect(step.status).toBe("current");
    expect(step.profile).toBeUndefined();
  });

  it("seeds the Documents step with three required documents and no file details", async () => {
    const res = await request(createApp()).get("/api/journey");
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
    const first = documentsApp();
    await request(first).post("/api/journey/documents/id-proof").send(pdf);
    const res = await request(documentsApp()).get("/api/journey");
    const doc = res.body.find((s: JourneyStep) => s.id === "documents").documents[0];
    expect(doc.status).toBe("required");
  });
});

describe("POST /api/journey/documents/:id", () => {
  it("marks the document as submitted and returns it", async () => {
    const app = documentsApp();
    const res = await request(app).post("/api/journey/documents/id-proof").send(pdf);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: "id-proof", name: "ID proof", status: "submitted", fileName: "passport.pdf" });
    expect(new Date(res.body.submittedAt).toISOString()).toBe(res.body.submittedAt);

    const list = await request(app).get("/api/journey");
    const doc = list.body.find((s: JourneyStep) => s.id === "documents").documents[0];
    expect(doc).toMatchObject({ status: "submitted", fileName: "passport.pdf", submittedAt: res.body.submittedAt });
  });

  it("accepts JPG and PNG files", async () => {
    const app = documentsApp();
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
    const res = await request(documentsApp()).post("/api/journey/documents/nope").send(pdf);
    expect(res.status).toBe(404);
    expect(res.body.error).toEqual(expect.any(String));
  });

  it("returns 400 for a type that isn't PDF, JPG or PNG", async () => {
    const res = await request(documentsApp())
      .post("/api/journey/documents/id-proof")
      .send({ fileName: "notes.txt", contentType: "text/plain", sizeBytes: 10 });
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
  });

  it("accepts exactly 5 MB and rejects one byte more", async () => {
    const app = documentsApp();
    const over = await request(app).post("/api/journey/documents/id-proof").send({ ...pdf, sizeBytes: MB5 + 1 });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    const exact = await request(app).post("/api/journey/documents/id-proof").send({ ...pdf, sizeBytes: MB5 });
    expect(exact.status).toBe(200);
  });

  it("returns 400 for a missing or ill-typed field", async () => {
    const app = documentsApp();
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
    const app = documentsApp();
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

describe("POST /api/journey/profile", () => {
  const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const profile = {
    fileName: "applicant-cv.pdf",
    contentType: "application/pdf",
    sizeBytes: 2048,
    rolesOfInterest: "Frontend engineer, QA analyst",
    preferredLocation: "Chennai"
  };
  const post = (app: ReturnType<typeof createApp>, body: unknown) =>
    request(app).post("/api/journey/profile").send(body as object);
  const statuses = (body: JourneyStep[]) => body.map((s) => s.status);
  const profileStep = (body: JourneyStep[]) => body.find((s) => s.id === "profile-submitted") as JourneyStep & {
    profile?: Record<string, unknown>;
  };

  it("AC-13 saves the profile, completes the Profile step, makes Screening current and returns the journey", async () => {
    const res = await post(createApp(), profile);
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
    const saved = profileStep(res.body).profile;
    expect(saved).toMatchObject({
      fileName: "applicant-cv.pdf",
      rolesOfInterest: "Frontend engineer, QA analyst",
      preferredLocation: "Chennai"
    });
    expect(new Date(String(saved?.submittedAt)).toISOString()).toBe(saved?.submittedAt);
  });

  it("AC-13 accepts PDF, Word .doc and Word .docx content types", async () => {
    for (const contentType of ["application/pdf", "application/msword", DOCX]) {
      const res = await post(createApp(), { fileName: "cv", contentType, sizeBytes: 10 });
      expect(res.status, contentType).toBe(200);
    }
  });

  it("AC-9 / AC-13 accepts only the file details, storing empty optional fields", async () => {
    const res = await post(createApp(), { fileName: "cv.docx", contentType: DOCX, sizeBytes: 10 });
    expect(res.status).toBe(200);
    expect(profileStep(res.body).profile).toMatchObject({ rolesOfInterest: "", preferredLocation: "" });
  });

  it("T-3 stores whitespace-only optional text as empty", async () => {
    const res = await post(createApp(), { ...profile, rolesOfInterest: "   ", preferredLocation: "\n\t " });
    expect(res.status).toBe(200);
    expect(profileStep(res.body).profile).toMatchObject({ rolesOfInterest: "", preferredLocation: "" });
  });

  it("T-4 stores file details only, never file contents or unknown fields", async () => {
    const app = createApp();
    const res = await post(app, { ...profile, content: "JVBERi0xLjQKJ...", fileData: "binary" });
    expect(res.status).toBe(200);
    const list = await request(app).get("/api/journey");
    expect(Object.keys(profileStep(list.body).profile ?? {}).sort()).toEqual(
      ["fileName", "preferredLocation", "rolesOfInterest", "submittedAt"]
    );
  });

  it("AC-16 GET /api/journey includes the submitted profile details on the Profile step", async () => {
    const app = createApp();
    const posted = await post(app, profile);
    const res = await request(app).get("/api/journey");
    expect(res.status).toBe(200);
    expect(statuses(res.body)).toEqual(["completed", "current", "upcoming", "upcoming", "upcoming"]);
    expect(profileStep(res.body).profile).toEqual(profileStep(posted.body).profile);
    for (const s of res.body.filter((s: JourneyStep) => s.id !== "profile-submitted")) {
      expect(s.profile).toBeUndefined();
    }
  });

  it("AC-14 returns 400 when the file details are missing", async () => {
    const app = createApp();
    for (const body of [
      {},
      { contentType: "application/pdf", sizeBytes: 10 },
      { ...profile, fileName: "" },
      { ...profile, fileName: "   " },
      { fileName: "cv.pdf", sizeBytes: 10 },
      { ...profile, contentType: 5 },
      { fileName: "cv.pdf", contentType: "application/pdf" },
      { ...profile, sizeBytes: "10" },
      { ...profile, sizeBytes: -1 }
    ]) {
      const res = await post(app, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error).toEqual(expect.any(String));
    }
  });

  it("AC-14 returns 400 when the type isn't PDF or Word", async () => {
    const app = createApp();
    for (const contentType of ["image/png", "image/jpeg", "text/plain", "application/zip"]) {
      const res = await post(app, { ...profile, contentType });
      expect(res.status, contentType).toBe(400);
      expect(res.body.error).toEqual(expect.any(String));
    }
  });

  it("AC-14 / T-2 accepts exactly 5 MB and rejects one byte more", async () => {
    const over = await post(createApp(), { ...profile, sizeBytes: MB5 + 1 });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    const exact = await post(createApp(), { ...profile, sizeBytes: MB5 });
    expect(exact.status).toBe(200);
  });

  it("AC-14 / T-2 accepts roles up to 500 characters and rejects 501", async () => {
    const over = await post(createApp(), { ...profile, rolesOfInterest: "r".repeat(501) });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    const exact = await post(createApp(), { ...profile, rolesOfInterest: "r".repeat(500) });
    expect(exact.status).toBe(200);
    expect(profileStep(exact.body).profile?.rolesOfInterest).toBe("r".repeat(500));
  });

  it("AC-14 / T-2 accepts a location up to 100 characters and rejects 101", async () => {
    const over = await post(createApp(), { ...profile, preferredLocation: "l".repeat(101) });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    const exact = await post(createApp(), { ...profile, preferredLocation: "l".repeat(100) });
    expect(exact.status).toBe(200);
    expect(profileStep(exact.body).profile?.preferredLocation).toBe("l".repeat(100));
  });

  it("AC-14 returns 400 when a text field isn't a string", async () => {
    const app = createApp();
    expect((await post(app, { ...profile, rolesOfInterest: 42 })).status).toBe(400);
    expect((await post(app, { ...profile, preferredLocation: ["Chennai"] })).status).toBe(400);
  });

  it("T-4 a rejected submission leaves the journey unchanged", async () => {
    const app = createApp();
    expect((await post(app, { ...profile, contentType: "image/png" })).status).toBe(400);
    expect((await post(app, { ...profile, sizeBytes: MB5 + 1 })).status).toBe(400);
    const res = await request(app).get("/api/journey");
    expect(statuses(res.body)).toEqual(["current", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(profileStep(res.body).profile).toBeUndefined();
  });

  it("AC-15 returns 409 when the profile has already been submitted, keeping the first profile", async () => {
    const app = createApp();
    const first = await post(app, profile);
    expect(first.status).toBe(200);
    const second = await post(app, { ...profile, fileName: "other.pdf" });
    expect(second.status).toBe(409);
    expect(second.body.error).toEqual(expect.any(String));
    const res = await request(app).get("/api/journey");
    expect(statuses(res.body)).toEqual(["completed", "current", "upcoming", "upcoming", "upcoming"]);
    expect(profileStep(res.body).profile?.fileName).toBe("applicant-cv.pdf");
  });

  it("does not share a submitted profile between app instances", async () => {
    expect((await post(createApp(), profile)).status).toBe(200);
    const res = await request(createApp()).get("/api/journey");
    expect(statuses(res.body)).toEqual(["current", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(profileStep(res.body).profile).toBeUndefined();
  });
});
