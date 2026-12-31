// The New Year greeting at the top of the home page. Words and the show / hide switch: Master > Website.
// The picture carries no words: the greeting is real text over its open sky (left on a computer, above on a phone).
import { motion } from 'framer-motion'

const EASE = [0.22, 1, 0.36, 1]

export default function NewYear({ c, revealed, delay }) {
  const rise = (i) => ({
    initial: { opacity: 0, y: 18 },
    animate: revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 },
    transition: { duration: 0.7, ease: EASE, delay: delay + i * 0.08 },
  })
  return (
    <section id="new-year" data-sec="newyear" className="az-ny" aria-labelledby="az-ny-h">
      <picture>
        <source media="(max-width: 960px)" srcSet="/landing/photos/newyear-phone.webp" width="1024" height="1024" />
        <img className="az-ny__scene" src="/landing/photos/newyear-wide.webp" width="1824" height="1024" alt="" fetchPriority="high" />
      </picture>
      {/* the customer app's Food and Grocery home (pictures of AppScreen.jsx) */}
      <div className="az-ny__apps">
        <img src="/landing/photos/newyear-app-food.webp" width="600" height="1236" alt="Apnazo app: food delivery" />
        <img src="/landing/photos/newyear-app-quick.webp" width="600" height="1236" alt="Apnazo app: groceries" />
      </div>
      <div className="az-ny__copy">
        <motion.p className="az-ny__from az-script" {...rise(0)}>{c.from}</motion.p>
        <motion.h2 id="az-ny-h" className="az-script" {...rise(1)}>
          <span>{c.title}</span> <span className="az-ny__year">{c.accent}</span>
        </motion.h2>
        <motion.p className="az-ny__wish" {...rise(2)}>{c.body}</motion.p>
      </div>
    </section>
  )
}
