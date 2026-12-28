import { useId } from "react"

/*
 * The Apnazo brand: a green A with the orange swoosh through it, the name, and the tagline in script.
 * One drawing for the public site and the partner pages. The app icons are rendered from the same two paths.
 * `light` is for dark backgrounds. A clear gap is cut around the swoosh, so it stays crisp on any colour.
 */
export const A_PATH = "M47.5 5H71c3.6 0 6 1.7 7.4 5L108 79.5c1.7 4-.7 7.5-5 7.5H87.5c-3.6 0-6-1.7-7.4-5L59 31.5 38 82c-1.4 3.3-3.8 5-7.4 5H15.5c-4.3 0-6.7-3.5-5-7.5L40.1 10c1.4-3.3 3.8-5 7.4-5z"
export const SWOOSH_PATH = "M1 64C38 69 84 56 119 25 101 59 49 84 1 64z"
const SCRIPT = "'Kaushan Script', 'Segoe Script', cursive"

export function BrandMark({ size = 48, light = false }) {
  const id = useId()
  return (
    <svg width={size} height={size * 0.77} viewBox="0 0 120 92" aria-hidden="true" style={{ display: "block", flex: "none" }}>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="92">
        <rect width="120" height="92" fill="#fff" />
        <path d={SWOOSH_PATH} fill="#000" stroke="#000" strokeWidth="6" strokeLinejoin="round" />
      </mask>
      <path d={A_PATH} fill={light ? "#fff" : "#053b22"} mask={`url(#${id})`} />
      <path d={SWOOSH_PATH} fill={light ? "#ff9124" : "#f57c0b"} />
    </svg>
  )
}

/** The mark with the name. `tag` is the script line under it: the tagline, or "Partner" on the partner side. */
export function Logo({ size = 48, light = false, tag = "Life. Simplified." }) {
  return (
    <span className="ao-logo" style={{ display: "inline-flex", alignItems: "center", gap: size * 0.17, color: light ? "#fff" : "#053b22" }}>
      <BrandMark size={size} light={light} />
      <span style={{ display: "grid", justifyItems: "end", lineHeight: 1 }}>
        <strong style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", fontSize: size * 0.52, fontWeight: 800, letterSpacing: "-0.035em" }}>Apnazo</strong>
        <span style={{ marginTop: size * 0.06, fontFamily: SCRIPT, fontSize: size * 0.27, fontWeight: 400, letterSpacing: 0, color: light ? "#ffa443" : "#e56a00" }}>{tag}</span>
      </span>
    </span>
  )
}
