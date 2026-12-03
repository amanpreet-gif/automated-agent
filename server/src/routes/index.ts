import { Router } from "express";
import rateLimit from "express-rate-limit";
import { aiRouter } from "./ai.routes";
import { automationsRouter } from "./automations.routes";
import { healthRouter } from "./health.routes";
import { integrationsRouter } from "./integrations.routes";
import { inboxRouter } from "./inbox.routes";
import { miscRouter } from "./misc.routes";
import { tasksRouter } from "./tasks.routes";
import { voiceRouter } from "./voice.routes";
import { operationalRouter } from "./reminders.routes";

export const apiRouter = Router();

apiRouter.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));

apiRouter.use("/health", healthRouter);
apiRouter.use("/ai", aiRouter);
apiRouter.use("/tasks", tasksRouter);
apiRouter.use("/automations", automationsRouter);
apiRouter.use("/integrations", integrationsRouter);
apiRouter.use("/inbox", inboxRouter);
apiRouter.use("/voice", voiceRouter);
apiRouter.use("/", operationalRouter);
apiRouter.use("/", miscRouter); // /dashboard, /notifications, /users/me, /activity
