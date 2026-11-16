import { Response } from "express";

/**
 * Standard Application Error with HTTP status code and optional payload metadata
 */
export class HttpError extends Error {
  statusCode: number;
  extra?: Record<string, any>;
  details?: any;

  constructor(statusCode: number, message: string, extra?: Record<string, any>, details?: any) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
    this.extra = extra;
    this.details = details;
  }
}

/**
 * Standard HTTP Error Responder for Controllers
 */
export function handleError(
  res: Response,
  err: any,
  fallbackMessage: string,
  fallbackStatus = 500
) {
  if (err instanceof HttpError) {
    return res.status(err.statusCode).json({
      error: err.message,
      ...(err.extra || {}),
      ...(err.details ? { details: err.details } : {}),
    });
  }
  console.error(`[MeetingsController] Unhandled error:`, err);
  return res.status(fallbackStatus).json({
    error: err?.message || fallbackMessage,
  });
}

/**
 * Helper to parse HH:mm or HH:mm:ss string into components
 */
export function parseTimeString(timeStr: string): { hours: number; minutes: number; totalMinutes: number } | null {
  if (!timeStr) return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/.exec(timeStr.trim());
  if (!match) return null;
  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  return { hours, minutes, totalMinutes: hours * 60 + minutes };
}

