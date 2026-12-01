import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import {
  connectBodySchema, connectIntegration, disconnectIntegration, listIntegrations, providerSchema,
} from "../services/integrations/integrations.service";
import { asyncHandler, ok } from "../utils/http";

export const integrationsRouter = Router();
integrationsRouter.use(requireAuth);

integrationsRouter.get("/", asyncHandler(async (req, res) => ok(res, await listIntegrations(req.db!))));

integrationsRouter.post("/:provider/connect", asyncHandler(async (req, res) => {
  const provider = providerSchema.parse(req.params.provider);
  ok(res, await connectIntegration(req.db!, req.user!.id, provider, connectBodySchema.parse(req.body ?? {})));
}));

integrationsRouter.post("/:provider/disconnect", asyncHandler(async (req, res) => {
  ok(res, await disconnectIntegration(req.db!, req.user!.id, providerSchema.parse(req.params.provider)));
}));
