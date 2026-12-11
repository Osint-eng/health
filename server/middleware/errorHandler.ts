import type { NextFunction, Request, Response } from 'express';

// Return JSON 404 for any unmatched /api or /api/* route instead of falling through to SPA HTML
export function apiNotFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: 'API endpoint not found' });
}

// Express JSON error handler (handles malformed JSON, oversized payloads, and API errors as JSON)
export function jsonErrorHandler(err: any, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    return next(err);
  }
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in err)) {
    res.status(400).json({ error: 'Malformed JSON request body' });
    return;
  }
  if (err?.type === 'entity.too.large' || err?.status === 413 || err?.statusCode === 413) {
    res.status(413).json({ error: 'Request payload too large' });
    return;
  }
  if (req.originalUrl.startsWith('/api') || req.path.startsWith('/api')) {
    const status = Number(err?.status || err?.statusCode) || 500;
    res.status(status).json({
      error: status < 500 ? String(err?.message || 'Bad request') : 'Internal server error',
    });
    return;
  }
  next(err);
}
