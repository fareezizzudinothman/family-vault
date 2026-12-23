/** The only place that calls the backend. Resolves for any HTTP status with a JSON body. */
export async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    signal: AbortSignal.timeout(15_000),
    ...options,
  });
  return { status: response.status, body: await response.json() };
}
