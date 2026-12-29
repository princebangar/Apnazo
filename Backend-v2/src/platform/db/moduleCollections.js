import mongoose from 'mongoose';
import { logger } from '../logger/logger.js';

/**
 * A module that is switched off (developer panel > Feature flags) leaves no empty collections in the database.
 *
 * Mongoose creates the collection and the indexes of every model as soon as it connects, used or not. The models of the modules below
 * are held back when the process connects (`holdModuleCollections`, called before it does) and made, indexes included, once the module
 * is on: at boot, or at the moment it is switched on (`ensureModuleCollections`). Food, Quick Commerce and the shared core are never held
 * back, because their unique indexes must exist before the first order. Nothing here deletes anything.
 */
const OWNED = {
    taxi: /^(taxi|payment_taxi_)/,
    services: /^sv_/,
};

const modelsOf = (key) => mongoose.modelNames().map((n) => mongoose.model(n)).filter((m) => OWNED[key].test(m.collection.name));

export const holdModuleCollections = () => {
    for (const key of Object.keys(OWNED)) {
        for (const m of modelsOf(key)) {
            m.schema.options.autoCreate = false;
            m.schema.options.autoIndex = false;
        }
    }
};

const ready = new Set(); // modules whose collections this process has already made

/** Makes the collections and indexes of each module that is on. Never throws: a failure is logged and tried again on the next call. */
export const ensureModuleCollections = async (flags) => {
    for (const key of Object.keys(OWNED)) {
        if (flags?.[key] === false || ready.has(key) || mongoose.connection.readyState !== 1) continue;
        ready.add(key);
        try {
            for (const m of modelsOf(key)) {
                await m.createCollection();
                await m.createIndexes();
            }
        } catch (err) {
            ready.delete(key);
            logger.error(`collections of the ${key} module could not be prepared: ${err.message}`);
        }
    }
};
