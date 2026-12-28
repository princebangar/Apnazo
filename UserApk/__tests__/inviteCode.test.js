import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseInstallReferrer, installInviteCode, markInviteUsed } from '../src/utils/inviteCode';

describe('the invite code from the install link', () => {
  test('parsed from the Play referrer string', () => {
    expect(parseInstallReferrer('ref=RSPICE12')).toBe('RSPICE12');
    expect(parseInstallReferrer('ref%3Drspice12%26utm_source%3Dshare')).toBe('RSPICE12');
    expect(parseInstallReferrer('ASHA1234')).toBe('ASHA1234');
    expect(parseInstallReferrer('utm_source=google-play&utm_medium=organic')).toBe('');
    expect(parseInstallReferrer('ref=<script>')).toBe('');
    expect(parseInstallReferrer('')).toBe('');
  });

  test('read once, kept on the phone, dropped after use', async () => {
    await AsyncStorage.removeItem('invite.install');
    let calls = 0;
    const read = async () => { calls += 1; return 'ref=DPIMRAN1'; };
    expect(await installInviteCode({ read })).toBe('DPIMRAN1');
    await new Promise(r => setTimeout(r, 0));
    expect(await installInviteCode({ read })).toBe('DPIMRAN1');
    expect(calls).toBe(1);
    markInviteUsed();
    await new Promise(r => setTimeout(r, 0));
    expect(await installInviteCode({ read })).toBe('');
  });
});
