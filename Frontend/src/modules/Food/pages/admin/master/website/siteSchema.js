/**
 * What the Website editor can change on each public page (WebsiteEditor.jsx draws the form from this).
 * The pages themselves and their built-in text: modules/landing (content.js, services.js).
 *
 * A group is one block of the page. `id` is the section's id in the page's `sections` (it gets the show / hide switch and the
 * order arrows), or a block of its own when `fixed`. `keys` are the content keys that "Reset this section" puts back.
 *
 * A field has `at` (path in the page's content; inside a list, path in the entry), `type`, `label`, and maybe `hint`.
 *   text, area, link, icon (line icon), art (3D icon or upload), image, select (options), strings (list of short texts)
 *   toggle   `invert` flips the stored value ("Open now" is stored as soon: false); a missing value reads as `missing`
 *   list     `fields` of one entry, `name(entry)` for its row, `blank()` for a new one, `min`, `max`, `fixed` (no add or remove)
 *   when(entry, content): the field only shows when true.   need: may not be empty.
 *   seen: the section of the page that shows it, when that is not the group's own ("tab" = the browser tab).
 */
const f = (type) => (label, at, more) => ({ type, label, at: [].concat(at), ...more })
const text = f("text")
const area = f("area")
const link = f("link")
const icon = f("icon")
const art = f("art")
const image = f("image")
const toggle = f("toggle")
const select = f("select")
const strings = f("strings")
const list = f("list")

/** The same fields, one level down: under("hero", [...]) */
const under = (key, fields) => fields.map((x) => ({ ...x, at: [key, ...x.at] }))
const button = (label, key) => [text(`${label}: words`, [key, 0], { hint: "Empty = no button." }), link(`${label}: opens`, [key, 1])]
const card = [icon("Icon", "icon"), text("Title", "title", { need: true }), area("Text", "body")]
const newCard = () => ({ icon: "Star", title: "New card", body: "" })
const byTitle = (x) => x.title
const pairs = (label, at, a, b, more) => list(label, at, { fields: [text(a, 0, { need: true }), area(b, 1)], name: (x) => x[0], blank: () => ["New entry", ""], min: 1, max: 20, ...more })
const iconTexts = (label, at, more) => list(label, at, { fields: [icon("Icon", 0), text("Words", 1, { need: true })], name: (x) => x[1], blank: () => ["Check", "New point"], max: 10, ...more })
const stepList = (at) => list("Steps", at, { fields: card, name: byTitle, blank: () => ({ icon: "Check", title: "New step", body: "" }), min: 3, max: 4 })

export const SIZES = {
  icon: "Best size 256 x 256 px, square, transparent background.",
  photo: "Best size 1000 x 750 px (4 : 3).",
  small: "Best size 500 x 660 px (upright, 3 : 4).",
  hero: "Best size 1060 x 930 px, cut out, transparent background.",
}

const TINTS = [["orange", "Orange"], ["green", "Green"]]
const newService = () => ({
  key: `service-${Date.now().toString(36)}`, on: true, soon: true, tile: "orange", tone: "orange", band: "plain", art: "label", nav: "", name: "New service", line: "Short description",
  title: "New service", body: "", img: "", img2: "", covers: [["Check", "What it covers"]], roles: [], widget: { icon: "Sparkles", title: "", sub: "", chips: [], on: 0 }, cta: ["", ""],
})
const serviceName = (s) => s.name
const serviceTag = (s) => (s.on === false ? "Hidden" : s.soon ? "Coming soon" : "Live")

const landing = [
  {
    id: "general", fixed: true, label: "General and app links", keys: ["title", "app"],
    fields: [
      text("Browser tab title", "title", { need: true, seen: "tab" }),
      toggle("Apps are live on Google Play", ["app", "live"], { seen: "hero", hint: "On: the \"Launching Soon\" note goes and every store button opens the store. Turn on only on launch day." }),
      link("Customer app link", ["app", "user"]), link("Rider app link", ["app", "rider"]), link("Partner app link", ["app", "partner"]),
    ],
  },
  {
    id: "nav", fixed: true, label: "Top menu", keys: ["nav"],
    fields: under("nav", [
      text("Services menu", "services"), text("How it works", "how"), text("Why Apnazo", "why"), text("Partner menu", "partner"), text("Partner login button", "login"), text("Orange button", "join"), text("Sign-in line in the partner menu", "signin"),
      list("Partner menu entries", "links", { fields: [icon("Icon", "icon"), text("Title", "title", { need: true }), text("Text", "body"), link("Opens", "to", { need: true })], name: byTitle, blank: () => ({ icon: "Store", title: "New entry", body: "", to: "/partner" }), max: 5 }),
    ]),
  },
  {
    id: "newyear", label: "New Year greeting", keys: ["newyear"],
    fields: under("newyear", [text("Line above", "from"), text("Heading", "title"), text("Heading, second line", "accent"), area("Text", "body")]),
  },
  {
    id: "hero", label: "Top section (hero)", keys: ["hero"],
    fields: under("hero", [
      text("Heading", "title"), text("Heading, orange part", "accent"), text("Bold line", "sub"), area("Text", "lead"),
      image("Main picture", "image", { size: SIZES.hero }), toggle("Service icons turning around the picture", "ring"),
      toggle("Launch note", ["launch", "on"], { hint: "Shows only until the apps are live." }), icon("Launch note icon", ["launch", "icon"]), text("Launch note", ["launch", "title"]), text("Launch note, orange part", ["launch", "accent"]), text("Launch note, small line", ["launch", "note"]),
      ...button("Orange button", "button"), ...button("White button", "button2"),
    ]),
  },
  {
    id: "index", label: "Services (tiles)", keys: ["index", "services"],
    fields: [
      ...under("index", [text("Heading", "title"), area("Text", "lead")]),
      list("Services", "services", {
        name: serviceName, tag: serviceTag, blank: newService, max: 24,
        hint: "Also shown in the top menu, the footer and around the hero picture.",
        fields: [
          toggle("Show on the website", "on", { missing: true }),
          toggle("Live now", "soon", { invert: true, hint: "Off = \"Coming soon\". A live service gets a large tile with its photo." }),
          text("Name", "name", { need: true }), text("Short description", "line"), text("Short name (footer and phone menu)", "nav", { seen: "footer", hint: "Empty = the full name." }),
          art("Icon", "art"), select("Tile colour", "tile", { options: TINTS }), image("Photo", "img", { size: SIZES.photo }),
        ],
      }),
    ],
  },
  {
    id: "services", label: "Services (full sections)", keys: ["services"],
    fields: [
      list("One section per service", "services", {
        name: serviceName, tag: (s) => (s.detail === false ? "No section" : serviceTag(s)), fixed: true,
        hint: "Add, remove or reorder services in \"Services (tiles)\".",
        fields: [
          toggle("Show its full section", "detail", { missing: true }),
          text("Heading", "title"), area("Text", "body"),
          image("Large photo", "img", { size: SIZES.photo }), image("Small photo", "img2", { size: SIZES.small }),
          select("Background", "band", { options: [["plain", "White"], ["mint", "Light green"], ["peach", "Light orange"], ["deep", "Dark green"]] }), select("Accent colour", "tone", { options: TINTS }),
          iconTexts("What it covers", "covers", { max: 12 }),
          icon("Small card: icon", ["widget", "icon"]), text("Small card: title", ["widget", "title"], { hint: "The app card over the photo. Empty = no card." }), text("Small card: line", ["widget", "sub"]),
          strings("Small card: choices", ["widget", "chips"], { max: 5, when: (s) => !s.widget?.steps && !s.widget?.items && !s.widget?.vehicles }),
          strings("Small card: steps", ["widget", "steps"], { max: 4, when: (s) => Boolean(s.widget?.steps) }),
          list("Small card: pictures", ["widget", "items"], { fields: [text("Name", 0), image("Picture", 1)], name: (x) => x[0], blank: () => ["New", ""], max: 4, when: (s) => Boolean(s.widget?.items) }),
          list("Small card: vehicles", ["widget", "vehicles"], { fields: [text("Name", 0), art("Icon", 1)], name: (x) => x[0], blank: () => ["New", "taxi"], max: 3, when: (s) => Boolean(s.widget?.vehicles) }),
          list("Who makes it work", "roles", { fields: [icon("Icon", 0), text("Who", 1, { need: true }), area("What they do", 2)], name: (x) => x[1], blank: () => ["Users", "New", ""], max: 3 }),
          ...button("Link", "cta"),
        ],
      }),
    ],
  },
  { id: "track", label: "Live tracking map", keys: ["track"], fields: under("track", [text("Heading", "title"), area("Text", "lead"), pairs("Steps on the way", "steps", "Step", "Text", { fixed: true })]) },
  { id: "how", label: "How it works", keys: ["how"], fields: under("how", [text("Heading", "title"), stepList("steps")]) },
  {
    id: "partners", label: "Be a part of Apnazo", keys: ["partners"],
    fields: under("partners", [
      text("Heading", "title"), area("Text", "lead"), text("Link words on live cards", "go"),
      list("Partner cards", "items", {
        name: serviceName, tag: serviceTag, max: 24, blank: () => ({ on: true, soon: true, art: "label", name: "New partner", body: "", to: "" }),
        fields: [
          toggle("Show on the website", "on", { missing: true }), toggle("Live now", "soon", { invert: true, hint: "Off = \"Coming soon\", no link." }),
          text("Name", "name", { need: true }), area("Description", "body"), art("Icon", "art"),
          link("Opens", "to", { need: true, when: (p) => !p.soon }),
        ],
      }),
    ]),
  },
  { id: "things", label: "The same comforts", keys: ["things"], fields: under("things", [text("Heading", "title"), list("Cards", "items", { fields: card, name: byTitle, blank: newCard, min: 1, max: 12 })]) },
  {
    id: "why", label: "Why Apnazo and vision", keys: ["why"],
    fields: under("why", [
      text("Heading", "title"), text("Bold line", "sub"), strings("Points", "points", { max: 8 }), text("Vision heading", "visionTitle"), area("Vision text", "vision"), text("Handwritten line", "script"),
      iconTexts("Green strip", "values", { min: 2, max: 5 }), text("Orange corner", "tagline"),
    ]),
  },
  { id: "faq", label: "Questions", keys: ["faq"], fields: under("faq", [text("Heading", "title"), area("Text", "lead"), ...button("Button", "button"), pairs("Questions", "items", "Question", "Answer")]) },
  { id: "closing", label: "Closing banner", keys: ["closing"], fields: under("closing", [text("Heading", "title"), area("Text", "body"), image("Photo", "image", { size: SIZES.photo })]) },
  {
    id: "footer", fixed: true, last: true, label: "Footer", keys: ["footer"],
    fields: under("footer", [
      area("Text under the logo", "lead"), toggle("Google Play badge", "badge"), toggle("Services list", "showServices", { hint: "Follows the services you show above." }), text("Services heading", "servicesTitle"),
      list("Link columns", "columns", {
        name: byTitle, blank: () => ({ title: "New column", links: [] }), max: 3,
        fields: [text("Heading", "title", { need: true }), list("Links", "links", { fields: [text("Words", 0, { need: true }), link("Opens", 1, { need: true })], name: (x) => x[0], blank: () => ["New link", "/support"], max: 12 })],
      }),
      text("Copyright name", "copyright"), text("Handwritten line", "tagline"),
    ]),
  },
]

const partner = [
  { id: "general", fixed: true, label: "General", keys: ["title"], fields: [text("Browser tab title", "title", { need: true, seen: "tab" })] },
  {
    id: "hero", label: "Top section (hero)", keys: ["hero"],
    fields: under("hero", [
      text("Handwritten line", "tag"), text("Heading", "title"), text("Heading, orange part", "accent"), area("Text", "lead"), text("Button words", "button", { hint: "Goes to the cards below." }), text("Words before the login links", "already"),
      image("Large photo", "image", { size: SIZES.photo }), image("Small photo", "image2", { size: SIZES.small }),
      toggle("Small \"New order\" card", ["card", "on"]), icon("Card icon", ["card", "icon"]), text("Card title", ["card", "title"]), text("Card line", ["card", "note"]),
    ]),
  },
  {
    id: "choose", label: "Partner services (cards)", keys: ["choose"],
    fields: under("choose", [
      text("Heading", "title"), area("Text", "lead"),
      list("Partner services", "cards", {
        name: serviceName, max: 24, blank: () => ({ on: true, soon: true, module: "", art: "label", name: "New partner service", body: "", image: "", note: "Free to register", button: "Get started", login: "", to: "" }),
        tag: serviceTag,
        fields: [
          toggle("Show on the page", "on", { missing: true }), toggle("Live now", "soon", { invert: true, hint: "On = a large card with a photo that opens its sign-in. Off = a small \"Coming soon\" card." }),
          text("Name", "name", { need: true }), area("Description", "body"), art("Icon", "art"),
          link("Opens (sign-in page)", "to", { need: true, when: (c) => !c.soon }), image("Photo", "image", { size: "Best size 1000 x 500 px (2 : 1).", when: (c) => !c.soon }),
          text("Green tick line", "note", { when: (c) => !c.soon }), text("Button words", "button", { when: (c) => !c.soon }), text("Login link at the top", "login", { seen: "hero", when: (c) => !c.soon, hint: "Empty = no link at the top." }),
          select("Goes off with", "module", { options: [["", "Nothing"], ["food", "Food"], ["qc", "Quick Commerce"], ["taxi", "Taxi"], ["services", "Services"]], when: (c) => !c.soon, hint: "When this module is switched off in the feature flags, the card hides by itself." }),
        ],
      }),
    ]),
  },
  { id: "steps", label: "Steps", keys: ["steps"], fields: under("steps", [text("Heading", "title"), stepList("steps")]) },
  { id: "perks", label: "What you get", keys: ["perks"], fields: under("perks", [text("Heading", "title"), list("Points", "items", { fields: card, name: byTitle, blank: newCard, min: 1, max: 8 })]) },
  { id: "outlets", label: "More than one outlet", keys: ["outlets"], fields: under("outlets", [text("Heading", "title"), area("Text", "body"), ...button("Button", "button")]) },
]

const infoPage = (kind) => [
  { id: "general", fixed: true, label: "General", keys: ["title"], fields: [text("Browser tab title", "title", { need: true, seen: "tab" })] },
  {
    id: "hero", label: "Top section (hero)", keys: ["hero"],
    fields: under("hero", [
      text("Small line", "kicker"), text("Heading", "title"), area("Text", "lead"), ...button("Orange button", "button"), toggle("App store button", "appButton"),
      ...(kind === "restaurant" ? [
        text("Picture card: title", "panelTitle"), text("Picture card: line", "panelNote"),
        list("Picture card: services", "tiles", { fixed: true, name: serviceName, fields: [text("Name", "name"), text("Line", "note"), icon("Icon", "icon"), image("Photo", "img", { size: "Best size 600 x 500 px." })] }),
        text("Floating note", ["chip", 0], { hint: "Empty = no note." }), text("Floating note, small line", ["chip", 1]),
      ] : []),
    ]),
  },
  {
    id: "audience", label: "Who it is for", keys: ["audience"],
    fields: under("audience", [text("Small line", "kicker"), text("Heading", "title"), list("Cards", "items", { fields: [...card, image("Photo", "image", { size: SIZES.photo })], name: byTitle, blank: () => ({ ...newCard(), image: "" }), min: 1, max: 6 })]),
  },
  { id: "steps", label: "Steps", keys: ["steps"], fields: under("steps", [text("Small line", "kicker"), text("Heading", "title"), stepList("steps")]) },
  { id: "features", label: "Features", keys: ["features"], fields: under("features", [text("Small line", "kicker"), text("Heading", "title"), list("Cards", "items", { fields: card, name: byTitle, blank: newCard, min: 1, max: 12 })]) },
  { id: "faq", label: "Questions", keys: ["faq"], fields: under("faq", [text("Small line", "kicker"), text("Heading", "title"), area("Text", "lead"), ...button("Button", "button"), pairs("Questions", "items", "Question", "Answer")]) },
  {
    id: "closing", label: "Closing banner", keys: ["closing"],
    fields: under("closing", [text("Small line", "kicker"), text("Heading", "title"), text("Heading, second part", "accent"), area("Text", "body"), strings("Points", "chips", { max: 5 }), image("Photo 1", "image", { size: SIZES.photo }), image("Photo 2", "image2", { size: SIZES.photo })]),
  },
]

export const SCHEMA = { landing, partner, restaurant: infoPage("restaurant"), delivery: infoPage("delivery") }

/* ---------- reading and changing content by path ---------- */

export const getAt = (obj, path) => path.reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), obj)

export function setAt(obj, [k, ...rest], value) {
  const copy = Array.isArray(obj) ? [...obj] : { ...(obj || {}) }
  copy[k] = rest.length ? setAt(copy[k], rest, value) : value
  return copy
}

const LINK = /^(https?:\/\/\S+|\/(?!\/)\S*|#[\w-]+|mailto:\S+|tel:\S+)$/i

/** What must be fixed before a save: [{ group, text }] */
export function problems(page, content) {
  const found = []
  const check = (group, fields, obj, where) => {
    for (const x of fields) {
      if (x.when && !x.when(obj)) continue
      const v = getAt(obj, x.at)
      if (x.type === "list") {
        for (const entry of v || []) check(group, x.fields, entry, `${where} › ${x.name(entry) || x.label}`)
        continue
      }
      if (x.need && !String(v ?? "").trim()) found.push({ group: group.id, text: `${where}: "${x.label}" is empty` })
      else if (x.type === "link" && String(v || "").trim() && !LINK.test(String(v).trim())) found.push({ group: group.id, text: `${where}: "${x.label}" must start with https:// or /` })
    }
  }
  for (const g of SCHEMA[page]) check(g, g.fields, content, g.label)
  return found
}
