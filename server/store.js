// Storage used by the API. The real one is a private Vercel Blob store.
// The memory one is for tests and local development.
import { del, get, list, put } from '@vercel/blob';

export const KEEP_DAYS = 90; // counted from the last change; storage then deletes the file

export const blobStore = {
  async read(path) {
    // Files over about 1 KB come back compressed with a different etag, which makes every later
    // update look like a clash. Ask for the plain file so the etag matches the stored one.
    const r = await get(path, { access: 'private', useCache: false, headers: { 'Accept-Encoding': 'identity' } });
    if (!r || r.statusCode !== 200) return null;
    return { data: JSON.parse(await new Response(r.stream).text()), etag: r.blob.etag.replace(/^W\//, '') };
  },
  // Pass the etag from read() to update. Without it, the file must not exist yet.
  async write(path, data, etag) {
    await put(path, JSON.stringify(data), {
      access: 'private', contentType: 'application/json', ttlDays: KEEP_DAYS, cacheControlMaxAge: 60,
      ...(etag ? { allowOverwrite: true, ifMatch: etag } : {}),
    });
  },
  remove: (path) => del(path),
  async paths(prefix) {
    const r = await list({ prefix, limit: 1000 });
    return r.blobs.map((b) => b.pathname);
  },
};

export function memoryStore() {
  const files = new Map(); let version = 0;
  return {
    async read(p) { const f = files.get(p); return f ? { data: JSON.parse(f.text), etag: f.etag } : null; },
    async write(p, data, etag) {
      const f = files.get(p);
      if (etag ? f?.etag !== etag : f) throw Object.assign(new Error('changed'), { name: 'BlobPreconditionFailedError' });
      files.set(p, { text: JSON.stringify(data), etag: String(++version) });
    },
    async remove(p) { files.delete(p); },
    async paths(prefix) { return [...files.keys()].filter((k) => k.startsWith(prefix)); },
  };
}
