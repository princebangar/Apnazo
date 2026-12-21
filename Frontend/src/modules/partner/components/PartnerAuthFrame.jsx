import { Link } from "react-router-dom"
import { ShieldCheck } from "lucide-react"

/** The box around a sign-in form: a card on a computer; on a phone the form sits straight on the white sheet. */
export const AUTH_CARD = "lg:rounded-2xl lg:border lg:border-line lg:bg-surface lg:p-6 lg:shadow-panel"

/**
 * The frame of every partner sign-in and sign-up screen. Computer: the photo with the promise on the left, the form on a
 * light grid on the right. Phone and web view: the photo on top, the form on a white sheet that overlaps it.
 */
export default function PartnerAuthFrame({ image, title, subtitle, points = [], wide = false, bottomInset = 0, children }) {
  return (
    <div className="pd-font flex min-h-[100dvh] flex-col bg-surface text-ink lg:flex-row lg:bg-canvas">
      {/* phone */}
      <div className="relative h-[36dvh] max-h-[340px] min-h-[230px] shrink-0 overflow-hidden bg-[#1c1f1e] text-white lg:hidden">
        <img src={image} alt="" className="absolute inset-0 size-full max-w-none object-cover object-[50%_22%]" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/35" />
        <div className="relative flex h-full flex-col justify-between px-5 pb-12 pt-4">
          <div className="flex items-center justify-between">
            <Link to="/partner"><img src="/apnazo-partner-logo.png" alt="Apnazo Partner" className="size-12 rounded-xl object-contain" /></Link>
            <Link to="/support" className="rounded-full bg-black/35 px-3.5 py-2 text-[13px] font-medium text-white backdrop-blur-sm">Need help?</Link>
          </div>
          <p className="pd-display max-w-[300px] text-2xl font-bold leading-[1.2]">{title}</p>
        </div>
      </div>

      {/* computer */}
      <aside className="relative hidden w-[42%] max-w-[620px] shrink-0 overflow-hidden lg:block">
        <div className="sticky top-0 h-screen">
          <img src={image} alt="" className="absolute inset-0 h-[108%] w-full max-w-none object-cover object-top" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10" />
          <div className="relative flex h-full flex-col justify-between p-10 text-white">
            <Link to="/partner" className="flex w-fit items-center gap-3">
              <img src="/apnazo-partner-logo.png" alt="Apnazo Partner" className="size-14 rounded-2xl object-contain" />
            </Link>
            <div>
              <h2 className="max-w-md text-[34px] font-bold leading-[1.15]">{title}</h2>
              {subtitle && <p className="mt-3 max-w-md text-[15px] leading-relaxed text-white/80">{subtitle}</p>}
              {points.length > 0 && (
                <ul className="mt-7 grid max-w-md grid-cols-2 gap-3">
                  {points.map((p) => (
                    <li key={p} className="flex items-start gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-[13px] backdrop-blur">
                      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" />{p}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </aside>

      <main className="relative z-10 -mt-7 flex min-w-0 flex-1 flex-col rounded-t-[28px] bg-surface lg:mt-0 lg:rounded-none lg:bg-transparent" style={{ paddingBottom: bottomInset || undefined }}>
        <div aria-hidden className="pd-grid pointer-events-none absolute inset-0 hidden [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)] lg:block" />
        <header className="relative hidden justify-end px-10 py-5 lg:flex">
          <Link to="/support" className="text-[13px] font-medium text-ink-3 hover:text-ink">Need help?</Link>
        </header>
        <div className={`relative mx-auto flex w-full flex-1 flex-col px-5 pb-8 pt-7 sm:px-6 lg:justify-center lg:px-10 lg:pb-12 lg:pt-0 ${wide ? "max-w-[620px]" : "max-w-[460px]"}`}>{children}</div>
        <footer className="relative flex justify-center gap-5 pb-6 text-xs font-medium text-ink-3">
          <Link to="/terms?role=restaurant" className="hover:text-ink">Partner terms</Link>
          <Link to="/privacy?role=restaurant" className="hover:text-ink">Privacy policy</Link>
        </footer>
      </main>
    </div>
  )
}
