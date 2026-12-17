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

// File details only, never file contents.
export interface JourneyProfile {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  submittedAt: string;
  rolesOfInterest?: string;
  preferredLocation?: string;
}

export interface JourneyStep {
  id: string;
  name: string;
  status: StepStatus;
  documents: JourneyDocument[];
}

// A step as the router stores it: the Profile step also holds the submitted profile.
export interface StoredJourneyStep extends JourneyStep {
  profile?: JourneyProfile;
}

export const ALLOWED_CONTENT_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const PROFILE_CONTENT_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
];
export const MAX_ROLES_LENGTH = 500;
export const MAX_LOCATION_LENGTH = 100;
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

// In-memory seed data: a single applicant, starting on the Profile step.
export const seedJourney: JourneyStep[] = [
  { id: "profile-submitted", name: "Profile submitted", status: "current", documents: [] },
  { id: "screening", name: "Screening", status: "upcoming", documents: [] },
  { id: "interviews", name: "Interviews", status: "upcoming", documents: [] },
  {
    id: "documents",
    name: "Documents",
    status: "upcoming",
    documents: [
      { id: "id-proof", name: "ID proof", status: "required" },
      { id: "education-certificates", name: "Education certificates", status: "required" },
      { id: "previous-employment-letter", name: "Previous employment letter", status: "required" }
    ]
  },
  { id: "offer-rolled-out", name: "Offer rolled out", status: "upcoming", documents: [] }
];
