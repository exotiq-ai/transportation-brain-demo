import { useMemo, useSyncExternalStore, type ComponentProps } from "react";

// File URLs cannot use server paths. Keep routes and their optional anchor in
// the fragment so browser history, pasted links and new tabs work offline.
function subscribe(fn: () => void) {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
}
export function useAddress() {
  const route = useSyncExternalStore(subscribe, () => location.hash.slice(1));
  return useMemo(() => new URL(route.startsWith("/") ? route : "/", "https://truckingos.invalid"), [route]);
}
export const usePathname = () => useAddress().pathname;
export const useSearchParams = () => useAddress().searchParams;

function go(href: string, replace = false) {
  const hash = "#" + href;
  if (hash === location.hash) {
    const anchor = href.split("#")[1];
    if (anchor) document.getElementById(anchor)?.scrollIntoView();
    return;
  }
  if (replace) location.replace(hash);
  else location.hash = hash;
}

const router = {
  push: (href: string) => go(href),
  replace: (href: string) => go(href, true),
};
export const useRouter = () => router;

export default function Link({
  href,
  replace,
  onClick,
  scroll,
  ...props
}: ComponentProps<"a"> & { href: string; replace?: boolean; scroll?: boolean }) {
  return (
    <a
      {...props}
      href={"#" + href}
      onClick={(e) => {
        onClick?.(e);
        if (
          e.defaultPrevented ||
          e.button ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey ||
          props.target === "_blank"
        )
          return;
        e.preventDefault();
        if (scroll !== false && location.hash === "#" + href && !href.includes("#"))
          document.querySelector("#main")?.scrollTo(0, 0);
        go(href, replace);
      }}
    />
  );
}
