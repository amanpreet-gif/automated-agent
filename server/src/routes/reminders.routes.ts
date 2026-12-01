import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { createReminder, deleteReminder, listCalls, listNotifications, listReminders, readNotification, reminderSchema, updateReminder } from "../services/reminders.service";
import { asyncHandler, idParamSchema, ok } from "../utils/http";

export const operationalRouter = Router();
operationalRouter.use(requireAuth);

operationalRouter.get("/reminders", asyncHandler(async (req,res) => ok(res, await listReminders(req.db!))));
operationalRouter.post("/reminders", asyncHandler(async (req,res) => ok(res, await createReminder(req.db!, req.user!.id, reminderSchema.parse(req.body)), 201)));
operationalRouter.patch("/reminders/:id", asyncHandler(async (req,res) => ok(res, await updateReminder(req.db!, idParamSchema.parse(req.params.id), reminderSchema.partial().parse(req.body)))));
operationalRouter.delete("/reminders/:id", asyncHandler(async (req,res) => { await deleteReminder(req.db!, idParamSchema.parse(req.params.id)); ok(res, { deleted: true }); }));

operationalRouter.get("/notifications", asyncHandler(async (req,res) => ok(res, await listNotifications(req.db!))));
operationalRouter.post("/notifications/:id/read", asyncHandler(async (req,res) => ok(res, await readNotification(req.db!, idParamSchema.parse(req.params.id)))));
operationalRouter.get("/calls", asyncHandler(async (req,res) => ok(res, await listCalls(req.db!))));
