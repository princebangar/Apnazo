/**
 * This phone's own id (Android's: the same after an uninstall). The server uses it for one thing: a referral pays for the first account on
 * a phone, not for every account made on it. '' when it cannot be read; the request is sent all the same.
 */
let pending = null;
export const deviceId = () => {
  pending ??= Promise.resolve()
    .then(() => require('react-native-device-info').getUniqueId())
    .then(id => (/^[A-Za-z0-9-]{12,64}$/.test(String(id || '')) ? String(id) : ''))
    .catch(() => '');
  return pending;
};
