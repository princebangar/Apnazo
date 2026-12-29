import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The referral code a new partner arrived with. An invite link (apnazo.com/referral/CODE) sends the phone to Google Play with
 * `referrer=ref=CODE`; Play hands that string to the app once installed (the install referrer). It is read on the first
 * registration, kept on the phone, and fills the "Referral code" field. The server checks the code.
 */
const KEY = 'invite.install';
const CODE = /^[A-Z0-9]{4,8}$/;

/**
 * "ref=RSPICE12&utm_source=x" -> "RSPICE12". Only a named code counts: a phone without a Play install gives the plain word
 * "unknown", which would otherwise pass for a code.
 */
export function parseInstallReferrer(raw) {
  let text = String(raw || '').trim();
  try { text = decodeURIComponent(text); } catch (_) { /* not encoded */ }
  const m = /(?:^|&)(?:ref|invite)=([^&]*)/.exec(text);
  const code = (m ? m[1] : '').trim().toUpperCase();
  return CODE.test(code) ? code : '';
}

/** Reads the install referrer once per install (later calls answer from the phone). Never throws; '' when there is none. */
export async function installInviteCode({ read } = {}) {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) || 'null');
    if (saved && typeof saved.code === 'string') return saved.used || saved.code === 'UNKNOWN' ? '' : saved.code;
  } catch { /* read it again */ }
  let code = '';
  try {
    const getter = read || require('react-native-device-info').getInstallReferrer;
    code = parseInstallReferrer(await getter());
  } catch { /* no Play Store on this phone */ }
  AsyncStorage.setItem(KEY, JSON.stringify({ code, used: false })).catch(() => {});
  return code;
}

/** After the registration is sent the code has done its work: a later registration on this phone starts clean. */
export function markInviteUsed() {
  AsyncStorage.setItem(KEY, JSON.stringify({ code: '', used: true })).catch(() => {});
}
