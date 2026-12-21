/** The top of every admin sidebar: the logo, the app name and the signed-in admin's kind. */
export default function AdminSidebarBrand({ logo, name, role, onError }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <img src={logo} alt="" className="h-14 w-14 shrink-0 rounded-xl object-contain" onError={onError} />
      <span className="min-w-0">
        <span className="block truncate text-[17px] font-bold leading-tight text-white">{name}</span>
        <span className="mt-1 flex items-center gap-1.5 text-xs text-neutral-400">
          <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
          <span className="truncate">{role}</span>
        </span>
      </span>
    </div>
  )
}
