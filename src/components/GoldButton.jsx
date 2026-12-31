export const MailIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 7 h18 v12 H3 Z" />
    <path d="M3 7 l9 7 l9 -7" />
  </svg>
)

export default function GoldButton({ children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className="group inline-block rounded-full bg-gradient-to-br from-gold-light via-gold to-gold-dark p-[1.5px] shadow-[0_12px_24px_-12px_rgba(110,80,30,.7)] transition-transform duration-300 hover:-translate-y-0.5 active:scale-[.98] disabled:opacity-60 disabled:hover:translate-y-0"
    >
      <span className="flex items-center gap-3 rounded-full bg-gradient-to-br from-[#d9b55c] to-[#a87d2b] px-6 py-3.5 text-ivory">
        <MailIcon />
        <span className="whitespace-nowrap font-display text-[0.72rem] tracking-[0.14em] uppercase">{children}</span>
      </span>
    </button>
  )
}
