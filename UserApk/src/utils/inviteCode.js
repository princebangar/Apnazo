import { loadPref, savePref } from './storage';

/**
 * The invite code a new customer arrived with. An invite link (apnazo.com/r/CODE) sends the phone to Google Play with
 * `referrer=ref=CODE`; Play hands that string to the app once installed (the install referrer). It is read on the first
 * launch, kept on the phone, and sent with the first sign-in so the inviter (a friend, a restaurant / store or a rider) is
 * credited. The server checks the code; a code it does not know just signs in.
 */
const KEY = 'invite.install';
const CODE = /^[A-Z0-9]{4,8}$/;

/** "ref=RSPICE12&utm_source=x" -> "RSPICE12"; a bare code is taken as is; Play's own "utm_source=google-play..." gives ''. */
export function parseInstallReferrer(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  let value = '';
  try {
    const params = new URLSearchParams(decodeURIComponent(text));
    value = params.get('ref') || params.get('invite') || '';
  } catch (_) {
    value = '';
  }
  if (!value && !text.includes('=')) value = text;
  const code = String(value).trim().toUpperCase();
  return CODE.test(code) ? code : '';
}

/** Reads the install referrer once per install (later launches answer from the phone). Never throws; '' when there is none. */
export async function installInviteCode({ read } = {}) {
  const saved = await loadPref(KEY, null);
  if (saved && typeof saved.code === 'string') return saved.used ? '' : saved.code;
  let code = '';
  try {
    const getter = read || require('react-native-device-info').getInstallReferrer;
    code = parseInstallReferrer(await getter());
  } catch (_) {
    code = '';
  }
  savePref(KEY, { code, used: false });
  return code;
}

/** After the first successful sign-in the code has done its work: it is not sent again (a later new account starts clean). */
export function markInviteUsed() {
  savePref(KEY, { code: '', used: true });
}
