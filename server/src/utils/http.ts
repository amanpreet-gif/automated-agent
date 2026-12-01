import type { NextFunction, Request, RequestHandler, Response } from "express";
import { z } from "zod";

/** An error with an HTTP status that is safe to show the client. */
export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

/** Lets async route handlers throw; Express 4 does not catch rejected promises by itself. */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

/** Every successful response has the same shape: { success: true, data }. */
export function ok<T>(res: Response, data: T, status = 200) {
  res.status(status).json({ success: true, data });
}

/** Unwrap a Supabase response, turning database errors into HttpErrors. */
export function unwrap<T>(r: { data: unknown; error: { message: string } | null }): T {
  if (r.error) {
    console.error("[db]", r.error.message);
    throw new HttpError(500, "Database error", "DB_ERROR");
  }
  return r.data as T;
}

export const idParamSchema = z.string().uuid("Invalid id");
