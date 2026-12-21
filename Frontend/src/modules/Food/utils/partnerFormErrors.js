/** Names of the partner form fields, for messages. */
const LABELS = {
  restaurantName: "Restaurant name", ownerName: "Owner name", ownerEmail: "Email address", ownerPhone: "Owner's phone number",
  primaryContactNumber: "Primary contact number", zoneId: "Service zone", addressLine1: "Shop or building number", addressLine2: "Floor or tower",
  area: "Area", city: "City", state: "State", pincode: "Pincode", landmark: "Landmark", latitude: "Map location", longitude: "Map location",
  cuisines: "Cuisines", estimatedDeliveryTime: "Estimated delivery time", openingTime: "Opening time", closingTime: "Closing time", openDays: "Open days",
  menuImages: "Menu images", profileImage: "Profile image", panNumber: "PAN number", nameOnPan: "Name on PAN", panImage: "PAN image",
  gstNumber: "GST number", gstLegalName: "GST legal name", gstAddress: "GST registered address", gstImage: "GST certificate", fssaiNumber: "FSSAI number",
  fssaiExpiry: "FSSAI expiry date", fssaiImage: "FSSAI license", accountNumber: "Account number", ifscCode: "IFSC code",
  accountHolderName: "Account holder name", accountType: "Account type", upiId: "UPI ID", bankName: "Bank name", description: "Description",
}

// Wording that comes from the validator itself, not from a person.
const RAW = /invalid enum|expected|received|invalid[_ ]type|must contain (at least|at most)|must be (greater|less)|^(required|invalid|invalid input|invalid email|invalid date)\.?$/i

/**
 * The server names a refused field as "openDays.0: Invalid enum value. Expected ...". A partner should read
 * "Open days: please check this and try again." instead. A message written for people is kept, without the field's code name.
 */
export const readableError = (message, fallback = "Something went wrong. Try again.") => {
  const text = typeof message === "string" ? message.trim() : ""
  if (!text) return fallback
  const m = text.match(/^([a-z][A-Za-z0-9]*)(?:\.[\w.]+)?:\s+(.+)$/s)
  if (!m) return RAW.test(text) ? fallback : text
  const label = LABELS[m[1]]
  if (RAW.test(m[2])) return label ? `${label}: please check this and try again.` : fallback
  // "PAN looks wrong ..." already names the field.
  return label && !m[2].toLowerCase().startsWith(label.split(" ")[0].toLowerCase()) ? `${label}: ${m[2]}` : m[2]
}
