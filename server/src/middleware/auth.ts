import { createUserClient } from "../lib/supabase";
import { HttpError, asyncHandler } from "../utils/http";

/**
 * Verifies the Supabase JWT sent by the client and attaches:
 *  - req.user: the authenticated user
 *  - req.db:   a Supabase client that acts as that user (RLS enforced)
 */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw new HttpError(401, "Missing bearer token", "UNAUTHENTICATED");
  const token = header.slice(7);

  const db = createUserClient(token);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Invalid or expired session", "UNAUTHENTICATED");

  req.user = data.user;
  req.db = db;
  next();
});
