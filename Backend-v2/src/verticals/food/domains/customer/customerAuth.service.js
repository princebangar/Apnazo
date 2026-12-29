import { ApiError } from '../../../../platform/errors/ApiError.js';
import { otp as defaultOtp, normalizePhone } from '../../../../core/otp/otp.js';
import { sessions as defaultSessions } from '../../../../core/auth/sessions.js';
import { verifyRefreshToken } from '../../../../core/auth/token.js';
import { Customer } from '../../../../core/customers/customer.model.js';
import { toCustomerProfile } from './customer.serializers.js';
import { noteCustomerSignIn, recordSignupReferral } from '../../../../core/referrals/program.js';
import { newReferralCode } from '../../../../core/referrals/referralCode.js';

/**
 * Customer sign-in: a code to the phone, then tokens. There is no separate sign-up: the first correct code for a number
 * creates the account (the apps show a "what should we call you" step when the answer says `needsNamePrompt`).
 *
 *   request-otp   answers the same whether or not the number has an account
 *   verify-otp    -> { accessToken, refreshToken, user, isNewUser, needsNamePrompt }
 *
 * A blocked (deactivated) or deleted account gets no tokens. Refresh re-checks the account, and an admin blocking someone
 * also revokes their sessions, so a block takes effect at the next request.
 */
export const CUSTOMER_PURPOSE = 'customer-login';
const MAX_TOKENS = 10;

/** A display name from user input: plain text, 2 to 80 characters, no markup or control characters. */
export const cleanName = (v) => {
    if (typeof v !== 'string') return null;
    const s = v.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
    return s.length >= 2 && s.length <= 80 ? s : null;
};

export const createCustomerAuth = ({ otp = defaultOtp, sessions = defaultSessions, Model = Customer, rewardReferral = recordSignupReferral } = {}) => {
    const saveToken = async (id, field, token) => {
        if (typeof token !== 'string' || !token.trim() || token.length > 4096) return;
        await Model.updateOne({ _id: id }, { $pull: { [field]: token } });
        await Model.updateOne({ _id: id }, { $push: { [field]: { $each: [token], $slice: -MAX_TOKENS } } });
    };

    const requestOtp = (phone) => otp.request(CUSTOMER_PURPOSE, phone);

    const findByPhone = (phone) => Model.findOne({ phone, deletedAt: null });

    const create = async (phone, name, ref, deviceId) => {
        try {
            const created = await Model.create({ phone, countryCode: '+91', isVerified: true, ...(name ? { name, referralCode: await newReferralCode(name) } : {}) }); // no name yet: the code is made with the name
            // The app-wide referral program (core/referrals/program.js): a friend's, a restaurant's / store's or a rider's code is recorded
            // and paid when the admin's rules allow (on sign-up or on the first delivered order). Never fails the sign-in.
            const code = typeof ref === 'string' ? ref.trim() : '';
            if (/^[A-Za-z0-9-]{4,20}$/.test(code)) {
                const r = await rewardReferral({ customerId: created._id, phone, code, deviceId });
                if (r?.status && r.status !== 'skipped' && r.status !== 'error') {
                    const fresh = await Model.findById(created._id);
                    if (fresh) return fresh;
                }
            }
            return created;
        } catch (err) {
            if (err?.code !== 11000) throw err;
            return findByPhone(phone); // two first logins for one number at once: both end up on the same account
        }
    };

    const verifyOtp = async (rawPhone, code, { name, ref, fcmToken, platform, deviceId = '' } = {}) => {
        const { phone } = await otp.verify(CUSTOMER_PURPOSE, rawPhone, code);
        let customer = await findByPhone(phone);
        let isNewUser = false;
        if (customer && customer.isActive === false) throw ApiError.unauthorized('Your account is deactivated. Please contact support.');
        if (!customer) {
            customer = await create(phone, cleanName(name), ref, deviceId);
            isNewUser = true;
            if (!customer || customer.isActive === false) throw ApiError.unauthorized('Your account is deactivated. Please contact support.');
        } else {
            const patch = {};
            if (!customer.isVerified) patch.isVerified = true;
            const given = cleanName(name);
            if (given && !String(customer.name || '').trim()) patch.name = given;
            const called = patch.name || customer.name;
            if (!customer.referralCode && called) patch.referralCode = await newReferralCode(called);
            if (Object.keys(patch).length) {
                await Model.updateOne({ _id: customer._id }, { $set: patch });
                Object.assign(customer, patch);
            }
        }
        await noteCustomerSignIn({ customerId: customer._id, phone, deviceId }); // a referral pays for a phone's first account only
        if (fcmToken) await saveToken(customer._id, platform === 'mobile' ? 'fcmTokenMobile' : 'fcmTokens', fcmToken);
        const tokens = await sessions.issue({ userId: customer._id, role: 'USER' });
        const user = toCustomerProfile(customer.toObject ? customer.toObject() : customer);
        const hasName = Boolean(String(user.name || '').trim());
        return { ...tokens, user, isNewUser, needsNamePrompt: !hasName };
    };

    const accountCheck = async ({ userId, role }) => {
        if (role !== 'USER') throw ApiError.unauthorized('Invalid or expired refresh token');
        const c = await Model.findById(userId).select('isActive deletedAt').lean();
        if (!c || c.deletedAt || c.isActive === false) throw ApiError.unauthorized('This account is no longer active');
    };

    const refresh = (refreshToken) => sessions.refresh(refreshToken, { check: accountCheck }).then(({ accessToken, refreshToken: rt }) => ({ accessToken, refreshToken: rt }));

    const logout = async (refreshToken, { fcmToken } = {}) => {
        const revoked = await sessions.revoke(refreshToken);
        let who = null;
        try { who = verifyRefreshToken(refreshToken); } catch { /* an expired token still logs out; it just cannot name a device */ }
        if (revoked && fcmToken && typeof fcmToken === 'string' && who?.userId && String(who.role).toUpperCase() === 'USER') {
            await Model.updateOne({ _id: who.userId }, { $pull: { fcmTokens: fcmToken, fcmTokenMobile: fcmToken } });
        }
    };

    const me = async (userId) => {
        const c = await Model.findOne({ _id: userId, deletedAt: null }).lean();
        if (!c) throw ApiError.unauthorized('Account not found');
        return { user: toCustomerProfile(c) };
    };

    const pushToken = async (userId, token, platform, remove = false) => {
        if (typeof token !== 'string' || !token.trim() || token.length > 4096) throw ApiError.badRequest('A valid token is required');
        const field = platform === 'mobile' ? 'fcmTokenMobile' : 'fcmTokens';
        if (remove) await Model.updateOne({ _id: userId }, { $pull: { [field]: token } });
        else await saveToken(userId, field, token);
    };

    return { requestOtp, verifyOtp, refresh, logout, me, pushToken, normalizePhone };
};
