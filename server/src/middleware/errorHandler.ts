import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "../utils/http";

export function notFound(req: Request, res: Response) {
  res.status(404).json({ success: false, error: { message: `Route not found: ${req.method} ${req.originalUrl}` } });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: { message: "Validation failed", code: "VALIDATION_ERROR", details: err.flatten() },
    });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ success: false, error: { message: err.message, code: err.code } });
    return;
  }
  console.error("[unhandled]", err);
  res.status(500).json({ success: false, error: { message: "Internal server error" } });
}
