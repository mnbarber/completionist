// Global Express 5 error handler so uncaught async route errors return clean JSON
// instead of Express's default HTML error page.
export function errorHandler(err, _req, res, next) {
  if (res.headersSent) return next(err);

  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ error: 'Invalid JSON in request body.' });
  }

  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) {
    console.error('Unhandled server error:', err?.stack ?? err);
  }
  const message = status >= 500 ? 'Something went wrong on the server. Please try again.' : err.message;
  res.status(status).json({ error: message });
}
