import { Router } from "express";
import {
  ALLOWED_CONTENT_TYPES,
  MAX_DOCUMENT_BYTES,
  MAX_LOCATION_LENGTH,
  MAX_PROFILE_BYTES,
  MAX_ROLES_LENGTH,
  PROFILE_CONTENT_TYPES,
  seedJourney,
  type JourneyDocument,
  type JourneyStep
} from "../data/journey.js";

// Only the fields the API exposes; contentType and sizeBytes stay in the store.
function toResponse({ id, name, status, fileName, submittedAt }: JourneyDocument) {
  return { id, name, status, ...(fileName !== undefined && { fileName }), ...(submittedAt !== undefined && { submittedAt }) };
}

function present(s: JourneyStep) {
  const { profile, ...rest } = s;
  return {
    ...rest,
    documents: s.documents.map(toResponse),
    ...(profile && {
      profile: {
        fileName: profile.fileName,
        submittedAt: profile.submittedAt,
        rolesOfInterest: profile.rolesOfInterest,
        preferredLocation: profile.preferredLocation
      }
    })
  };
}

const MAX_FILE_NAME_LENGTH = 255;

export function journeyRouter(seed: JourneyStep[] = seedJourney): Router {
  // Each app instance gets its own deep copy, so tests don't leak state into each other.
  const steps: JourneyStep[] = seed.map((s) => ({
    ...s,
    documents: s.documents.map((d) => ({ ...d })),
    ...(s.profile && { profile: { ...s.profile } })
  }));
  const router = Router();

  router.get("/", (_req, res) => {
    res.json(steps.map(present));
  });

  router.post("/profile", (req, res) => {
    const index = steps.findIndex((s) => s.id === "profile-submitted");
    const step = steps[index];
    if (!step) {
      res.status(404).json({ error: "Profile step not found" });
      return;
    }
    if (step.profile || step.status !== "current") {
      res.status(409).json({ error: "Profile has already been submitted" });
      return;
    }
    const { fileName, contentType, sizeBytes, rolesOfInterest, preferredLocation } = (req.body ?? {}) as Record<
      string,
      unknown
    >;
    if (typeof fileName !== "string" || fileName.trim() === "") {
      res.status(400).json({ error: "fileName must be a non-empty string" });
      return;
    }
    if (fileName.trim().length > MAX_FILE_NAME_LENGTH) {
      res.status(400).json({ error: `fileName must be at most ${MAX_FILE_NAME_LENGTH} characters` });
      return;
    }
    if (typeof contentType !== "string" || !PROFILE_CONTENT_TYPES.includes(contentType)) {
      res.status(400).json({ error: "File must be a PDF or Word document" });
      return;
    }
    if (typeof sizeBytes !== "number" || !Number.isFinite(sizeBytes) || sizeBytes < 0) {
      res.status(400).json({ error: "sizeBytes must be a number of 0 or more" });
      return;
    }
    if (sizeBytes > MAX_PROFILE_BYTES) {
      res.status(400).json({ error: "File is larger than 5 MB" });
      return;
    }
    if (
      (rolesOfInterest !== undefined && typeof rolesOfInterest !== "string") ||
      (preferredLocation !== undefined && typeof preferredLocation !== "string")
    ) {
      res.status(400).json({ error: "rolesOfInterest and preferredLocation must be strings" });
      return;
    }
    if (typeof rolesOfInterest === "string" && rolesOfInterest.length > MAX_ROLES_LENGTH) {
      res.status(400).json({ error: `rolesOfInterest must be at most ${MAX_ROLES_LENGTH} characters` });
      return;
    }
    if (typeof preferredLocation === "string" && preferredLocation.length > MAX_LOCATION_LENGTH) {
      res.status(400).json({ error: `preferredLocation must be at most ${MAX_LOCATION_LENGTH} characters` });
      return;
    }
    step.profile = {
      fileName: fileName.trim(),
      contentType,
      sizeBytes,
      submittedAt: new Date().toISOString(),
      rolesOfInterest: (rolesOfInterest ?? "").trim(),
      preferredLocation: (preferredLocation ?? "").trim()
    };
    step.status = "completed";
    const next = steps[index + 1];
    if (next) next.status = "current";
    res.json(steps.map(present));
  });

  router.post("/documents/:id", (req, res) => {
    const step = steps.find((s) => s.documents.some((d) => d.id === req.params.id));
    const doc = step?.documents.find((d) => d.id === req.params.id);
    if (!step || !doc) {
      res.status(404).json({ error: "Document not found" });
      return;
    }
    const { fileName, contentType, sizeBytes } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof fileName !== "string" || fileName.trim() === "") {
      res.status(400).json({ error: "fileName must be a non-empty string" });
      return;
    }
    if (typeof contentType !== "string") {
      res.status(400).json({ error: "contentType must be a string" });
      return;
    }
    if (typeof sizeBytes !== "number" || !Number.isFinite(sizeBytes) || sizeBytes < 0) {
      res.status(400).json({ error: "sizeBytes must be a number of 0 or more" });
      return;
    }
    if (step.status !== "current") {
      res.status(400).json({ error: "Document is not in the current step" });
      return;
    }
    if (!ALLOWED_CONTENT_TYPES.includes(contentType)) {
      res.status(400).json({ error: "File must be a PDF, JPG or PNG" });
      return;
    }
    if (sizeBytes > MAX_DOCUMENT_BYTES) {
      res.status(400).json({ error: "File is larger than 5 MB" });
      return;
    }
    Object.assign(doc, { status: "submitted", fileName, contentType, sizeBytes, submittedAt: new Date().toISOString() });
    res.json(toResponse(doc));
  });

  return router;
}
