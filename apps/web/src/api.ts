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
