/**
 * The orange brand screen with the Apnazo mark, shown while a public or partner page loads: a turning ring around
 * the logo, a soft glow, the name and a loading bar. The same markup as the boot splash in index.html (whose
 * <style id="apz-splash-css"> styles both), so a first load, a new tab and a page switch all look the same.
 */
export default function BrandSplash({ partner = false }) {
  return (
    <div className="apz-splash" role="status" aria-label="Loading">
      <div className="apz-splash__box">
        <span className="apz-splash__mark">
          <img src={partner ? "/apnazo-partner-logo.png" : "/landing/apnazo-logo.webp"} width="66" height="66" alt="" />
        </span>
        <span className="apz-splash__name">Apnazo{partner && <em>Partner</em>}</span>
        <span className="apz-splash__bar" />
      </div>
    </div>
  )
}
