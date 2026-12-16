export type StepStatus = "completed" | "current" | "upcoming";
export type DocumentStatus = "required" | "submitted";

export interface JourneyDocument {
  id: string;
  name: string;
  status: DocumentStatus;
  // File details only, never file contents. Set once the document is submitted.
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
  submittedAt?: string;
}

export interface JourneyStep {
  id: string;
  name: string;
  status: StepStatus;
  documents: JourneyDocument[];
}

export const ALLOWED_CONTENT_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

// In-memory seed data: a single applicant, currently on the Documents step.
export const seedJourney: JourneyStep[] = [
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
