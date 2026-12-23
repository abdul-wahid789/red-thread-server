import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/AppError.ts";

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: "Route not found.",
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
    return;
  }

  console.error("Unhandled server error:", err);
  res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
}
