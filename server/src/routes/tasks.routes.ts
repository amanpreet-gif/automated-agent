import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { logActivity } from "../services/activity.service";
import {
  createTask, createTaskSchema, deleteTask, listTasks, listTasksQuerySchema, updateTask, updateTaskSchema,
} from "../services/tasks.service";
import { asyncHandler, idParamSchema, ok } from "../utils/http";

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

tasksRouter.get("/", asyncHandler(async (req, res) => {
  ok(res, await listTasks(req.db!, listTasksQuerySchema.parse(req.query)));
}));

tasksRouter.post("/", asyncHandler(async (req, res) => {
  const task = await createTask(req.db!, req.user!.id, createTaskSchema.parse(req.body));
  await logActivity(req.db!, req.user!.id, "task_created", `Created task: ${task.title}`);
  ok(res, task, 201);
}));

tasksRouter.patch("/:id", asyncHandler(async (req, res) => {
  const task = await updateTask(req.db!, idParamSchema.parse(req.params.id), updateTaskSchema.parse(req.body));
  await logActivity(req.db!, req.user!.id, "task_updated", `Updated task: ${task.title} (${task.status})`);
  ok(res, task);
}));

tasksRouter.delete("/:id", asyncHandler(async (req, res) => {
  await deleteTask(req.db!, idParamSchema.parse(req.params.id));
  await logActivity(req.db!, req.user!.id, "task_deleted", "Deleted a task");
  ok(res, { deleted: true });
}));
