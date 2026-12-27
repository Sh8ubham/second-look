import { workspace } from '../server/workspace.js';
import { blobStore } from '../server/store.js';

export default { fetch: (request) => workspace(request, blobStore) };
