import Link from "next/link";

export function HemoflowLogo({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 group focus:outline-none"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-700 text-white shadow-sm transition-transform duration-150 group-hover:scale-105">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path
            d="M12 2.75C12 2.75 5.5 9.65 5.5 14.5C5.5 18.09 8.41 21 12 21C15.59 21 18.5 18.09 18.5 14.5C18.5 9.65 12 2.75 12 2.75Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 14.75H10.5L11.5 12.75L12.75 16.5L13.75 14.75H15.5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-lg font-semibold tracking-tight text-slate-900">
          Hemoflow
        </span>
        <span className="text-[11px] font-medium tracking-wide text-slate-500">
          Blood Supply Network
        </span>
      </span>
    </Link>
  );
}
