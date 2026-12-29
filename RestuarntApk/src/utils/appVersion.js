/** The version this app was built with (versionName in android/app/build.gradle), so the screen never shows an old number. */
export function appVersion() {
  try {
    return require('react-native-device-info').getVersion();
  } catch (_) {
    return ''; // no native module (tests)
  }
}
