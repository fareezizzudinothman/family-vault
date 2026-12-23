/** A failed request with a message that can be shown to the user. */
export class ApiError extends Error {
  constructor(code, message, fields = {}) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

/** The only place that calls the backend. Resolves for any HTTP status. */
export async function request(path, { method = 'GET', body, file } = {}) {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    signal: AbortSignal.timeout(file ? 120_000 : 20_000),
    ...(body && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    // A file is sent as it is, with its own type.
    ...(file && { headers: { 'Content-Type': file.type }, body: file }),
  });
  return { status: response.status, body: response.status === 204 ? null : await response.json() };
}

/** Returns the response data, or throws an ApiError. */
export async function call(path, options) {
  let result;
  try {
    result = await request(path, options);
  } catch {
    throw new ApiError('OFFLINE', 'The server cannot be reached. Please try again.');
  }
  if (result.status < 400) return result.body?.data;
  const { code, message, fields } = result.body.error;
  if (code === 'NOT_LOGGED_IN') window.dispatchEvent(new Event('session-ended'));
  throw new ApiError(code, message, fields);
}

export const post = (path, body = {}) => call(path, { method: 'POST', body });
