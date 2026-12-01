import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { getDashboard } from "../services/dashboard.service";
import { getProfile, updateProfile, updateProfileSchema } from "../services/settings.service";
import { getReminders } from "../services/tasks.service";
import { asyncHandler, ok, unwrap } from "../utils/http";

export const miscRouter = Router();
miscRouter.use(requireAuth);

miscRouter.get("/dashboard", asyncHandler(async (req, res) => ok(res, await getDashboard(req.db!))));

// Notifications module: upcoming and overdue reminders derived from the user's real tasks.
miscRouter.get("/notifications", asyncHandler(async (req, res) => ok(res, await getReminders(req.db!, 7, 20))));

miscRouter.get("/users/me", asyncHandler(async (req, res) => ok(res, await getProfile(req.db!, req.user!.id))));
miscRouter.patch("/users/me", asyncHandler(async (req, res) => {
  ok(res, await updateProfile(req.db!, req.user!.id, updateProfileSchema.parse(req.body)));
}));

const activityQuery = z.object({
  status: z.enum(["success", "error", "pending"]).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
miscRouter.get("/activity", asyncHandler(async (req, res) => {
  const q = activityQuery.parse(req.query);
  let query = req.db!.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(q.limit);
  if (q.status) query = query.eq("status", q.status);
  ok(res, unwrap(await query));
}));
