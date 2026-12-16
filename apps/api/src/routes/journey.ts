import { Router } from "express";
import {
  ALLOWED_CONTENT_TYPES,
  MAX_DOCUMENT_BYTES,
  seedJourney,
  type JourneyDocument,
  type JourneyStep
} from "../data/journey.js";

// Only the fields the API exposes; contentType and sizeBytes stay in the store.
function toResponse({ id, name, status, fileName, submittedAt }: JourneyDocument) {
  return { id, name, status, ...(fileName !== undefined && { fileName }), ...(submittedAt !== undefined && { submittedAt }) };
}

export function journeyRouter(seed: JourneyStep[] = seedJourney): Router {
  // Each app instance gets its own deep copy, so tests don't leak state into each other.
  const steps: JourneyStep[] = seed.map((s) => ({ ...s, documents: s.documents.map((d) => ({ ...d })) }));
  const router = Router();

  router.get("/", (_req, res) => {
    res.json(steps.map((s) => ({ ...s, documents: s.documents.map(toResponse) })));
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
