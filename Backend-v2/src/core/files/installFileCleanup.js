// The FIRST import of apps/api/server.js: a mongoose plugin only reaches models made after it is added.
import { installFileCleanup } from './fileCleanup.js';

installFileCleanup();
