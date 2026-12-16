import express, { type Express } from "express";
import { journeyRouter } from "./routes/journey.js";
import { onboardingRouter } from "./routes/onboarding.js";

export function createApp(): Express {
  const app = express();
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });
  app.use("/api/onboarding", onboardingRouter());
  app.use("/api/journey", journeyRouter());

  return app;
}
