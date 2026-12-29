import crypto from 'node:crypto';
import mongoose from 'mongoose';

/** Every referral code (customer, restaurant, store, rider) is at most this long: the apps' code boxes and the install link expect it. */
export const REFERRAL_CODE_LENGTH = 8;
const LETTERS = 4;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0 / O / 1 / I: a code is read out loud and typed
/** A random code behind a fixed prefix (Rides: passengers and drivers). */
export const makeReferralCode = (prefix = '') =>
    prefix + Array.from({ length: REFERRAL_CODE_LENGTH - prefix.length }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');

/** The first four letters of a name ("Prince Bangar" -> "PRIN", "Ram" -> "RAM"); a name without Latin letters gives "APNA". */
export const codeLetters = (name) => {
    const s = String(name || '').normalize('NFKD').toUpperCase().replace(/[^A-Z]/g, '').slice(0, LETTERS);
    return s.length >= 2 ? s : 'APNA';
};

// Everyone who holds a code. Models are found by name in mongoose's registry, so core imports no vertical's code.
const HOLDERS = ['Customer', 'FoodRestaurant', 'QCSeller', 'FoodDeliveryPartner', 'QCDeliveryPartner'];
const held = async (code) => (await Promise.all(HOLDERS.map((n) => mongoose.models[n]?.exists({ referralCode: code })))).some(Boolean);

/** Reserve a code for good; false when someone has it. The insert decides, so two sign-ups at the same moment cannot both get it. */
const reserve = async (code) => {
    if (await held(code)) return false;
    try {
        await mongoose.connection.collection('referral_codes').insertOne({ _id: code, at: new Date() });
        return true;
    } catch (err) {
        if (err?.code === 11000) return false;
        throw err;
    }
};

/**
 * A new referral code: four letters of the name and four digits ("PRIN4827"). It is unique over customers, restaurants, stores and
 * riders together: one code belongs to one person, so a reward can never reach somebody else.
 */
export const newReferralCode = async (name) => {
    const letters = codeLetters(name);
    for (let i = 0; i < 10; i += 1) {
        const code = letters + crypto.randomInt(1000, 10000);
        if (await reserve(code)) return code;
    }
    for (;;) { const code = makeReferralCode(); if (await reserve(code)) return code; } // a very common name: its numbers are nearly used up
};
