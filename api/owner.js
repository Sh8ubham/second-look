import { owner } from '../server/owner.js';
import { blobStore } from '../server/store.js';

export default { fetch: (request) => owner(request, blobStore, process.env.OWNER_KEY) };
