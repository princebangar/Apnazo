import { config } from '../src/platform/config/env.js';
import { connectMongo, disconnectMongo } from '../src/platform/db/mongo.js';
import { AdminAccount } from '../src/core/identity/admin.model.js';
import { hashPassword } from '../src/core/identity/password.js';

/**
 * Dev-only: creates (or resets) one platform super admin so the panel can be signed into.
 *   npm run seed:admin                                      the dummy admin below
 *   npm run seed:admin -- <email> <password> [name]         your own (never write a real password in this file)
 * Safe to run again: it updates the same account by email and resets its password and lock.
 */
export const DUMMY_ADMIN = {
    name: 'Dummy Admin',
    email: 'admin@superapp.dev',
    password: 'Admin@12345',
};

const run = async () => {
    if (config.nodeEnv === 'production') {
        throw new Error('seed:admin is for development only and refuses to run in production');
    }
    const [email, password, name] = process.argv.slice(2);
    if (email && !password) throw new Error('Usage: npm run seed:admin -- <email> <password> [name]');
    const admin = email ? { email: email.trim().toLowerCase(), password, name: name || 'Admin' } : DUMMY_ADMIN;
    await connectMongo();
    await AdminAccount.init();
    const passwordHash = await hashPassword(admin.password);
    await AdminAccount.updateOne(
        { email: admin.email },
        {
            $set: {
                name: admin.name,
                role: 'Superadmin',
                adminLevel: 'platform_superadmin',
                isActive: true,
                passwordHash,
                failedLogins: 0,
                lockedUntil: null,
                passwordChangedAt: new Date(),
            },
            $setOnInsert: { email: admin.email },
        },
        { upsert: true },
    );
    console.log(`Admin ready: ${admin.email}${email ? '' : ` / ${admin.password}`}`);
};

run()
    .catch((err) => { console.error(err.message); process.exitCode = 1; })
    .finally(() => disconnectMongo());
