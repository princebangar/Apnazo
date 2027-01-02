/*
 * The numbers beside the admin sidebar entries: what is waiting on the screen each entry opens.
 *
 * `badges` is { food, qc }: each panel's own counts (server: core/approvals/sidebarCounts.js). An entry takes the count of the panel its
 * path belongs to, so Global shows Food's requests on Food's links and Quick Commerce's on Quick Commerce's.
 */
const sum = (c, ...keys) => keys.reduce((n, k) => n + (Number(c?.[k]) || 0), 0)

// The path after the panel base, and the counts it shows. The first match wins.
const RULES = [
  [/^\/(restaurants|stores)\/joining-request$/, ["restaurants"]],
  [/^\/(restaurants|stores)\/outlet-reviews$/, ["storeChanges"]],
  [/^\/(restaurants|stores)\/document-reviews$/, ["documentReviews"]],
  [/^\/(restaurants|stores)\/complaints$/, ["restaurantComplaints"]],
  [/^\/food-approval$/, ["foodApprovals"]],
  [/^\/categories$/, ["categoryApprovals"]],
  [/^\/zone-setup$/, ["zoneApprovals"]],
  [/^\/orders\/pending$/, ["orders"]],
  [/^\/delivery-partners\/join-request$/, ["deliveryPartners"]],
  [/^\/delivery-partners\/order-help$/, ["emergencyHelp"]],
  [/^\/delivery-withdrawal$/, ["deliveryWithdrawals"]],
  [/^\/restaurant-withdraws$/, ["restaurantWithdrawals"]],
  [/^\/support\/tickets$/, ["userSupportTickets", "deliverySupportTickets"]],
  [/^\/support-tickets$/, ["userSupportTickets"]],
  [/^\/(support\/enquiries|contact-messages)$/, ["enquiries"]],
  [/^\/safety-emergency-reports$/, ["safetyReports"]],
]
// Global's own screens: each lists Food's records (or the company's), except Zones, which opens both.
const MASTER = {
  "/support/tickets": ({ food }) => sum(food, "userSupportTickets", "deliverySupportTickets"),
  "/support/safety": ({ food }) => sum(food, "safetyReports"),
  "/support/enquiries": ({ food }) => sum(food, "enquiries"),
  "/delivery-partners/join-requests": ({ food }) => sum(food, "deliveryPartners"),
  "/finance/tds": ({ food, qc }) => sum(food, "tdsDeclarations") || sum(qc, "tdsDeclarations"),
}

export function badgeForPath(path, badges = {}) {
  if (typeof path !== "string") return 0
  const p = path.split("?")[0].replace(/\/+$/, "")
  if (p.startsWith("/admin/master/")) return MASTER[p.slice("/admin/master".length)]?.(badges) || 0
  const qc = p.startsWith("/admin/quick-commerce/")
  if (!qc && !p.startsWith("/admin/food/")) return 0
  const rest = p.slice((qc ? "/admin/quick-commerce" : "/admin/food").length)
  const rule = RULES.find(([re]) => re.test(rest))
  return rule ? sum(qc ? badges.qc : badges.food, ...rule[1]) : 0
}

/** Everything waiting inside a menu, a group or a list of entries. A screen listed twice counts once. */
export function badgeTotal(nodes, badges) {
  const paths = new Set()
  const collect = (list) => (list || []).forEach((n) => { if (n.path) paths.add(n.path); collect(n.items); collect(n.subItems) })
  collect(nodes)
  let total = 0
  paths.forEach((p) => { total += badgeForPath(p, badges) })
  return total
}
