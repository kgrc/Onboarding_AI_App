export type TaskStatus = "todo" | "done";

export interface OnboardingTask {
  id: string;
  title: string;
  description: string;
  owner: "new-hire" | "manager" | "it" | "hr";
  status: TaskStatus;
}

// In-memory seed data. Replace with a real store when the app needs persistence.
export const seedTasks: OnboardingTask[] = [
  { id: "t1", title: "Sign offer and policies", description: "Review and e-sign the offer letter and company policies.", owner: "new-hire", status: "todo" },
  { id: "t2", title: "Laptop and accounts", description: "Issue a laptop and create email, chat and code accounts.", owner: "it", status: "todo" },
  { id: "t3", title: "Meet your buddy", description: "Book a 30-minute intro with your onboarding buddy.", owner: "manager", status: "todo" },
  { id: "t4", title: "Complete payroll details", description: "Submit bank and tax details for payroll.", owner: "hr", status: "todo" }
];
