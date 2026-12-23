/**
 * The intro, once per browser session: the logo pops in on cream, an orange ring draws round it,
 * then the cream closes into a circle on the logo and the page shows through. About 1.3 s, transform,
 * opacity and one clip-path only, so it stays smooth on slow phones.
 */
import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { INTRO_KEY } from '../content'

const HOLD = 950 // ms the logo is shown before the page opens
export const OPEN_AT = 0.35 // seconds into the exit when the hero starts to come in
const ease = [0.65, 0, 0.35, 1]

export default function Preloader({ onComplete }) {
  const done = useRef(onComplete)
  done.current = onComplete

  useEffect(() => {
    const root = document.documentElement
    const prev = root.style.overflow
    root.style.overflow = 'hidden'
    const t = window.setTimeout(() => {
      try { sessionStorage.setItem(INTRO_KEY, '1') } catch { /* private mode */ }
      done.current()
    }, HOLD)
    return () => { clearTimeout(t); root.style.overflow = prev }
  }, [])

  return (
    <motion.div
      className="ao-pre"
      role="status"
      aria-label="Loading Apnazo"
      initial={{ clipPath: 'circle(150% at 50% 50%)' }}
      exit={{ clipPath: 'circle(0% at 50% 50%)', transition: { duration: 0.75, ease } }}
    >
      <div className="ao-pre__mark">
        <svg className="ao-pre__ring" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="56" pathLength="1" />
        </svg>
        <motion.img
          src="/landing/apnazo-logo.webp"
          width="96"
          height="96"
          alt=""
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        />
      </div>
      <motion.p
        className="ao-pre__tag"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, duration: 0.4 }}
      >
        Food <span>·</span> Quick
      </motion.p>
    </motion.div>
  )
}
