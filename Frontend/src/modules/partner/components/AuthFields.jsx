import { useEffect, useRef } from "react"
import { Loader2 } from "lucide-react"

/** The parts every partner sign-in and sign-up form is built from: the mobile field, the code boxes and the button. */

const FIELD = "flex h-[52px] items-center overflow-hidden rounded-xl border bg-surface transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10"

export function PhoneField({ id = "partner-phone", label = "Mobile number", value, onChange, error, inputRef, autoFocus = false }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-ink">{label}</label>
      <div className={`${FIELD} ${error ? "border-danger" : "border-line-strong"}`}>
        <span className="flex h-full items-center border-r border-line bg-surface-2 px-4 text-[15px] font-medium text-ink-2">+91</span>
        <input
          id={id}
          ref={inputRef}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={10}
          placeholder="Enter 10-digit number"
          value={value}
          onChange={onChange}
          autoFocus={autoFocus}
          aria-invalid={Boolean(error)}
          className="h-full min-w-0 flex-1 bg-transparent px-4 text-base font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-3/80"
        />
      </div>
      {error && <p role="alert" className="mt-2 text-[13px] text-danger">{error}</p>}
    </div>
  )
}

/** The main action. While it cannot be used it keeps the brand colour, only lighter. */
export function AuthButton({ busy = false, busyText, disabled = false, type = "submit", className = "", children, ...rest }) {
  return (
    <button
      type={type}
      disabled={busy || disabled}
      className={`flex h-[52px] w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/25 ${
        disabled && !busy
          ? "cursor-not-allowed bg-brand/20 text-brand-text/70"
          : "bg-brand text-white shadow-[0_8px_20px_-8px_rgba(14,124,102,0.6)] hover:bg-brand-hover disabled:cursor-wait"
      } ${className}`}
      {...rest}
    >
      {busy && <Loader2 className="size-[18px] animate-spin" />}
      {busy && busyText ? busyText : children}
    </button>
  )
}

export const CODE_LENGTH = 6
export const emptyCode = () => Array(CODE_LENGTH).fill("")

/**
 * One box per digit. The first empty box takes the focus when the boxes appear and every time they are usable again, so
 * after a wrong code (the caller empties `digits`) typing starts from the first box. `onComplete` gets the full code.
 */
export function OtpBoxes({ digits, onChange, onComplete, disabled = false, invalid = false }) {
  const refs = useRef([])
  const isEmpty = digits.every((d) => !d)

  useEffect(() => {
    if (disabled) return undefined
    const focusFirstEmpty = () => refs.current[digits.findIndex((d) => !d)]?.focus()
    focusFirstEmpty()
    // Some mobile browsers drop a focus made while the page is still changing.
    const t = setTimeout(() => { if (!refs.current.includes(document.activeElement)) focusFirstEmpty() }, 120)
    return () => clearTimeout(t)
    // Only when the boxes become usable or were emptied, not on every digit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, isEmpty && invalid])

  const put = (from, text) => {
    const typed = text.replace(/\D/g, "").slice(0, CODE_LENGTH - from).split("")
    if (!typed.length) return
    const next = [...digits]
    typed.forEach((d, i) => { next[from + i] = d })
    onChange(next)
    refs.current[Math.min(from + typed.length, CODE_LENGTH - 1)]?.focus()
    if (next.every(Boolean)) onComplete?.(next.join(""))
  }

  const handleChange = (index, value) => {
    if (!value) {
      const next = [...digits]
      next[index] = ""
      onChange(next)
      return
    }
    // A code filled in by the phone or typed over a digit arrives as more than one character.
    const clean = value.replace(/\D/g, "")
    put(clean.length >= CODE_LENGTH ? 0 : index, digits[index] && clean.length === 2 ? clean.replace(digits[index], "") : clean)
  }

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault()
      const next = [...digits]
      next[index - 1] = ""
      onChange(next)
      refs.current[index - 1]?.focus()
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault()
      refs.current[index - 1]?.focus()
    } else if (e.key === "ArrowRight" && index < CODE_LENGTH - 1) {
      e.preventDefault()
      refs.current[index + 1]?.focus()
    }
  }

  return (
    <div role="group" aria-label={`${CODE_LENGTH}-digit code`} className="flex gap-2 sm:gap-3">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => { refs.current[index] = el }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${index + 1}`}
          value={digit}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={(e) => { e.preventDefault(); put(0, e.clipboardData.getData("text")) }}
          onFocus={(e) => e.target.select()}
          disabled={disabled}
          className={`h-14 w-full min-w-0 flex-1 rounded-xl border bg-surface text-center text-xl font-semibold tabular-nums text-ink outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:opacity-60 ${
            invalid ? "border-danger" : digit ? "border-brand/50" : "border-line-strong"
          }`}
        />
      ))}
    </div>
  )
}

/** What to tell someone whose code was refused. The server says "Invalid or expired code." for both. */
export const codeErrorText = (message) =>
  /invalid|expired|wrong/i.test(message || "") && !/too many/i.test(message) ? "Wrong or expired code. Enter it again." : message || "That code did not work. Enter it again."
