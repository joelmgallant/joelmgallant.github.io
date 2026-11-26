// Fetch wrapper for the Party Up API. Every call returns the fresh board (or upload form) or throws with the server's message.
export const API_URL = 'https://iawbbvxnaizjumsnn5m6srnj2e0lklca.lambda-url.ca-central-1.on.aws';

export function createApi(key, base = API_URL) {
  async function call(method, path, body) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${key}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error ?? `request failed (${response.status})`), { status: response.status });
    return data;
  }

  return {
    board: () => call('GET', '/board'),
    vote: (kind, id, value) => call('PUT', '/vote', { kind, id, value }),
    propose: (body) => call('POST', '/propose', body),
    hero: (body) => call('PUT', '/hero', body),
    config: (body) => call('PUT', '/config', body),
    lock: (kind, id) => call('POST', '/lock', { kind, id }),
    confirm: (person, confirmed) => call('PUT', '/confirm', { person, confirmed }),
    /** Uploads one file through a presigned POST and returns its storage key. */
    async upload(file) {
      const form = await call('POST', '/upload', { contentType: file.type });
      const data = new FormData();
      for (const [name, value] of Object.entries(form.fields)) data.append(name, value);
      data.append('file', file);
      const response = await fetch(form.url, { method: 'POST', body: data });
      if (!response.ok) throw new Error(`${file.name} didn't upload (too big? 10 MB max)`);
      return form.key;
    },
  };
}
