import { useEffect, useState } from "react";
import { fetchTasks, setTaskStatus, type OnboardingTask } from "./api";
import { OwnerFilter, ownerLabels, type OwnerFilterValue } from "./components/OwnerFilter";
import { ProgressBar } from "./components/ProgressBar";
import { TaskList } from "./components/TaskList";

export default function App() {
  const [tasks, setTasks] = useState<OnboardingTask[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilterValue>("all");

  useEffect(() => {
    fetchTasks()
      .then(setTasks)
      .catch((e: Error) => setError(e.message));
  }, []);

  async function toggle(task: OnboardingTask) {
    try {
      const updated = await setTaskStatus(task.id, task.status === "done" ? "todo" : "done");
      setTasks((current) => current?.map((t) => (t.id === updated.id ? updated : t)) ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const done = tasks?.filter((t) => t.status === "done").length ?? 0;
  const visibleTasks =
    ownerFilter === "all" ? tasks ?? [] : (tasks ?? []).filter((t) => t.owner === ownerFilter);

  return (
    <main>
      <h1>Welcome aboard</h1>
      {error && <p role="alert">{error}</p>}
      {!tasks && !error && <p>Loading your onboarding plan…</p>}
      {tasks && (
        <>
          <p className="progress">
            {done} of {tasks.length} tasks complete
          </p>
          <ProgressBar done={done} total={tasks.length} />
          <OwnerFilter value={ownerFilter} onChange={setOwnerFilter} />
          {ownerFilter !== "all" && visibleTasks.length === 0 ? (
            <p>No tasks for {ownerLabels[ownerFilter]}.</p>
          ) : (
            <TaskList tasks={visibleTasks} onToggle={toggle} />
          )}
        </>
      )}
    </main>
  );
}
