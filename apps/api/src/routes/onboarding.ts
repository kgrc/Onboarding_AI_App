import { Router } from "express";
import { seedTasks, type OnboardingTask, type TaskStatus } from "../data/tasks.js";

export function onboardingRouter(): Router {
  // Each app instance gets its own copy, so tests don't leak state into each other.
  const tasks: OnboardingTask[] = seedTasks.map((t) => ({ ...t }));
  const router = Router();

  router.get("/tasks", (_req, res) => {
    res.json(tasks);
  });

  router.patch("/tasks/:id", (req, res) => {
    const task = tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: "Task not found" });
      return;
    }
    const status = req.body?.status as TaskStatus | undefined;
    if (status !== "todo" && status !== "done") {
      res.status(400).json({ error: "status must be 'todo' or 'done'" });
      return;
    }
    task.status = status;
    res.json(task);
  });

  return router;
}
