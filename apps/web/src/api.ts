export type TaskStatus = "todo" | "done";

export interface OnboardingTask {
  id: string;
  title: string;
  description: string;
  owner: "new-hire" | "manager" | "it" | "hr";
  status: TaskStatus;
}

export async function fetchTasks(): Promise<OnboardingTask[]> {
  const res = await fetch("/api/onboarding/tasks");
  if (!res.ok) throw new Error(`Failed to load tasks (${res.status})`);
  return res.json();
}

export async function setTaskStatus(id: string, status: TaskStatus): Promise<OnboardingTask> {
  const res = await fetch(`/api/onboarding/tasks/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status })
  });
  if (!res.ok) throw new Error(`Failed to update task (${res.status})`);
  return res.json();
}

export type StepStatus = "completed" | "current" | "upcoming";
export type DocumentStatus = "required" | "submitted";

export interface JourneyDocument {
  id: string;
  name: string;
  status: DocumentStatus;
  fileName?: string;
  submittedAt?: string;
}

export interface ProfileDetails {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  submittedAt: string;
  rolesOfInterest: string | null;
  preferredLocation: string | null;
}

export interface JourneyStep {
  id: string;
  name: string;
  status: StepStatus;
  documents: JourneyDocument[];
  profile?: ProfileDetails;
}

export interface ProfileSubmission {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  rolesOfInterest?: string;
  preferredLocation?: string;
}

export interface DocumentSubmission {
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export async function fetchJourney(): Promise<JourneyStep[]> {
  const res = await fetch("/api/journey");
  if (!res.ok) throw new Error(`Failed to load journey (${res.status})`);
  return res.json();
}

export async function submitDocument(id: string, body: DocumentSubmission): Promise<JourneyDocument> {
  const res = await fetch(`/api/journey/documents/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: unknown } | null;
    throw new Error(typeof data?.error === "string" ? data.error : `Failed to submit document (${res.status})`);
  }
  return res.json();
}

export async function submitProfile(body: ProfileSubmission): Promise<JourneyStep[]> {
  const res = await fetch("/api/journey/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: unknown } | null;
    throw new Error(typeof data?.error === "string" ? data.error : `Failed to submit profile (${res.status})`);
  }
  return res.json();
}
