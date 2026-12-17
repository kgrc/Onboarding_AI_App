import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { journeyRouter } from "../src/routes/journey.js";
import { seedJourney, type JourneyStep } from "../src/data/journey.js";

const MB5 = 5 * 1024 * 1024;
const pdf = { fileName: "passport.pdf", contentType: "application/pdf", sizeBytes: 1000 };

/** The pre-#12 seed: Documents is the current step. Document tests run against it so each keeps testing its own rule. */
const documentsCurrentSeed: JourneyStep[] = seedJourney.map((s, i) => ({
  ...s,
  status: (i < 3 ? "completed" : i === 3 ? "current" : "upcoming") as JourneyStep["status"],
  documents: s.documents.map((d) => ({ ...d }))
}));

function appWith(seed: JourneyStep[] = documentsCurrentSeed) {
  const app = express();
  app.use(express.json());
  app.use("/api/journey", journeyRouter(seed));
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
    const first = appWith();
    await request(first).post("/api/journey/documents/id-proof").send(pdf);
    const res = await request(appWith()).get("/api/journey");
    const doc = res.body.find((s: JourneyStep) => s.id === "documents").documents[0];
    expect(doc.status).toBe("required");
  });
});

describe("POST /api/journey/documents/:id", () => {
  it("marks the document as submitted and returns it", async () => {
    const app = appWith();
    const res = await request(app).post("/api/journey/documents/id-proof").send(pdf);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: "id-proof", name: "ID proof", status: "submitted", fileName: "passport.pdf" });
    expect(new Date(res.body.submittedAt).toISOString()).toBe(res.body.submittedAt);

    const list = await request(app).get("/api/journey");
    const doc = list.body.find((s: JourneyStep) => s.id === "documents").documents[0];
    expect(doc).toMatchObject({ status: "submitted", fileName: "passport.pdf", submittedAt: res.body.submittedAt });
  });

  it("accepts JPG and PNG files", async () => {
    const app = appWith();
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
    const res = await request(appWith()).post("/api/journey/documents/nope").send(pdf);
    expect(res.status).toBe(404);
    expect(res.body.error).toEqual(expect.any(String));
  });

  it("returns 400 for a type that isn't PDF, JPG or PNG", async () => {
    const res = await request(appWith())
      .post("/api/journey/documents/id-proof")
      .send({ fileName: "notes.txt", contentType: "text/plain", sizeBytes: 10 });
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
  });

  it("accepts exactly 5 MB and rejects one byte more", async () => {
    const app = appWith();
    const over = await request(app).post("/api/journey/documents/id-proof").send({ ...pdf, sizeBytes: MB5 + 1 });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual(expect.any(String));
    const exact = await request(app).post("/api/journey/documents/id-proof").send({ ...pdf, sizeBytes: MB5 });
    expect(exact.status).toBe(200);
  });

  it("returns 400 for a missing or ill-typed field", async () => {
    const app = appWith();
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
    const app = appWith();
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
