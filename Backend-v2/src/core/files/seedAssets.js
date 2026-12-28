import fs from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Default pictures and sounds that travel with the code (`seed-assets/public`, in git): the ones no admin and no app user uploaded.
 *
 * When the API starts, every file of `seed-assets/public` that is not yet in the upload folder is copied into it. Nothing is overwritten.
 * File names are random hashes, so the same name always means the same picture. fileCleanup.js never deletes one of these.
 *
 * Whatever is UPLOADED (by an admin, a partner, a rider or a customer) lives on the server only and is never added here.
 */
export const SEED_ROOT = fileURLToPath(new URL('../../../seed-assets', import.meta.url));

// the names storage.put() writes (random hash + extension); anything else in these folders is not copied
const STORED_NAME = /^[a-f0-9]{32}\.(webp|jpg|png|gif|mp3|wav|ogg)$/;

/** Copies every file of `from` that is not in `to` yet, folder by folder. Never overwrites. Returns how many files it copied. */
export const copyMissing = async (from, to) => {
    let entries;
    try {
        entries = await fs.readdir(from, { withFileTypes: true });
    } catch (err) {
        if (err.code === 'ENOENT') return 0; // no such folder: nothing to copy
        throw err;
    }
    let copied = 0;
    for (const entry of entries) {
        const src = path.join(from, entry.name);
        const dst = path.join(to, entry.name);
        if (entry.isDirectory()) {
            copied += await copyMissing(src, dst);
        } else if (entry.isFile() && STORED_NAME.test(entry.name)) {
            await fs.mkdir(to, { recursive: true });
            try {
                await fs.copyFile(src, dst, fsConstants.COPYFILE_EXCL);
                copied += 1;
            } catch (err) {
                if (err.code !== 'EEXIST') throw err;
            }
        }
    }
    return copied;
};

/** At API start: put the pictures that came with the code into the upload folder, where they are missing. */
export const syncSeedAssets = ({ uploadsRoot, seedRoot = SEED_ROOT } = {}) =>
    copyMissing(path.join(seedRoot, 'public'), path.join(path.resolve(uploadsRoot), 'public'));

/** Is this stored file one of the defaults that come with the code? */
export const isSeedAsset = (key, seedRoot = SEED_ROOT) => fs.access(path.join(seedRoot, key)).then(() => true, () => false);
