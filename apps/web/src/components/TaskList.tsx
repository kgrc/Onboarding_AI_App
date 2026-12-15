import type { OnboardingTask } from "../api";
import { OwnerBadge } from "./OwnerBadge";

interface Props {
  tasks: OnboardingTask[];
  onToggle: (task: OnboardingTask) => void;
}

export function TaskList({ tasks, onToggle }: Props) {
  if (tasks.length === 0) return <p>No onboarding tasks yet.</p>;
  return (
    <ul className="task-list">
      {tasks.map((task) => (
        <li key={task.id} className={task.status === "done" ? "done" : undefined}>
          <label>
            <input type="checkbox" checked={task.status === "done"} onChange={() => onToggle(task)} />
            <span className="title">{task.title}</span>
          </label>
          <p className="description">{task.description}</p>
          <OwnerBadge owner={task.owner} />
        </li>
      ))}
    </ul>
  );
}
