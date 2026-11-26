// Shared HTTP helpers for the Party Up Lambda: JSON responses and body parsing.
export const respond = (statusCode, body) => ({
  statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body),
});
export const fail = (statusCode, error) => respond(statusCode, { error });

/** The parsed JSON object body, {} when empty, or null when it isn't a JSON object. */
export function parseBody(event) {
  if (!event.body) return {};
  const text = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch { return null; }
}
