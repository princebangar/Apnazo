/**
 * True inside the seller (restaurant / store) app, which is this same site in a
 * Flutter WebView. The app signs sellers in with phone + OTP; a normal browser
 * uses owner email + password, then an OTP to the phone on file.
 *
 * The bridge can also appear just after first paint, so screens that branch on
 * this should listen for "flutterInAppWebViewPlatformReady" too.
 */
export const isSellerApp = () =>
  typeof window !== "undefined" &&
  Boolean(window.flutter_inappwebview) &&
  typeof window.flutter_inappwebview.callHandler === "function"

export const SELLER_APP_READY_EVENT = "flutterInAppWebViewPlatformReady"

