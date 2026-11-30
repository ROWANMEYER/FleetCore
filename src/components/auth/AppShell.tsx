"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { signInDestination, signInPageFor } from "@/src/lib/signInDestination";
import Navigation from "@/src/components/Navigation";
import { AmbientBackground } from "@/src/components/AmbientBackground";
import { useAuth } from "./AuthProvider";
import { MobileChromeProvider, useMobileChrome } from "@/src/components/MobileChromeContext";
import { isMobileAppEnvironment } from "@/src/lib/appMode";
import CaptureAssistant from "@/src/components/operations/daily-planner/CaptureAssistant";

/* Phones keep the existing operational screens, Fuel Composition and Birthdays.
   Desktop keeps the full sidebar and all screens. */
const MOBILE_ALLOWED_PATHS = [
  "/",
  "/start",
  "/dashboard",
  "/operations/daily-planner/input",
  "/operations/daily-planner/edit",
  "/operations/swaps/history",
  "/operations/swaps/trailers",
  "/operations/daily-planner/sheets",
  "/admin",
  "/calendar",
  "/operations/fuel",
  "/operations/quick-message",
  "/operations/ceramic-tiles",
  "/operations/phonebook",
];

// These exact mobile routes are intentionally public. Operations and desktop
// importing remain authenticated; Ceramic Tiles has its own public dispatch API.
const MOBILE_PUBLIC_PATHS = [
  "/",
  "/start",
  "/operations/quick-message",
  "/operations/fuel",
  "/calendar",
  "/operations/phonebook",
  "/operations/ceramic-tiles",
];

function isMobileAllowed(path: string) {
  return MOBILE_ALLOWED_PATHS.some((allowed) => path === allowed || path.startsWith(`${allowed}/`));
}

function isMobilePublic(path: string) {
  // Keep nested management routes (for example /operations/fuel/manage)
  // protected even though the public comparison screen lives under /fuel.
  return MOBILE_PUBLIC_PATHS.some((allowed) => path === allowed);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [isMobile, setIsMobile] = useState<boolean | null>(null);

  const isLogin = pathname === "/login";
  const isMobileStart = isMobile === true && pathname === "/start";

  // Track mobile viewport (matches the md: breakpoint used across the app)
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(isMobileAppEnvironment());
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (loading || isMobile === null) return;
    const guestMobilePublic = isMobile && !isLogin && isMobilePublic(pathname);
    if (!user && !isLogin && !guestMobilePublic) router.replace(signInPageFor(pathname));
    if (user && isLogin) router.replace(signInDestination(window.location.search));
  }, [loading, user, isMobile, isLogin, pathname, router]);

  // Mobile guard: only the supported phone sections are reachable. Desktop
  // routing is intentionally left to the normal Next.js pages and auth gate.
  useEffect(() => {
    if (loading || isMobile !== true || isLogin) return;
    if (!isMobileAllowed(pathname)) router.replace("/dashboard");
    if (!user && !isMobilePublic(pathname)) router.replace(signInPageFor(pathname));
  }, [loading, user, isMobile, isLogin, pathname, router]);

  // Kill the browser's pull-to-refresh gesture. Dragging down when the app is
  // already scrolled to the top would reload the page and wipe every
  // drill-down/filter/panel the user had open, dumping them back at the
  // default screen. `overscroll-behavior` CSS handles Chrome; this touch guard
  // covers the remaining browsers. When an inner scroller still has room to
  // scroll up, the gesture is left alone so normal scrolling is unaffected.
  useEffect(() => {
    let touchStartY = 0;
    // Scrollable ancestors of the touch target, collected once per gesture.
    // Checking scrollTop per move is cheap; running getComputedStyle per move
    // is not (it can cause jank on low-end phones during the drag itself).
    let scrollAnchors: Element[] = [];

    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? 0;
      scrollAnchors = [];
      const target = e.target instanceof Element ? e.target : null;
      let node: Element | null = target;
      while (node && node !== document.documentElement) {
        const overflowY = window.getComputedStyle(node).overflowY;
        if (overflowY === "auto" || overflowY === "scroll") {
          scrollAnchors.push(node);
        }
        node = node.parentElement;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? 0;
      if (y <= touchStartY) return; // only downward drags trigger pull-to-refresh
      // Allow the gesture while any scrollable ancestor still has room to
      // scroll up; block only the overscroll that would reload the page.
      if (scrollAnchors.some((el) => el.scrollTop > 0)) return;
      e.preventDefault();
    };

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
    };
  }, []);

  if (loading) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[var(--background)]">
        <div className="skeleton-shimmer h-10 w-10 rounded-full" />
      </div>
    );
  }

  const showApp = !isMobileStart && ((!isLogin && !!user) || (!isLogin && isMobile === true && isMobilePublic(pathname)));
  const showLogin = !user && isLogin;
  const showStandalone = isMobileStart;

  return (
    <MobileChromeProvider>
      <div className="flex h-dvh overflow-hidden bg-[var(--background)]">
        <AmbientBackground />

        {showApp && <Navigation />}

        <AppMain showApp={showApp}>{showApp || showLogin || showStandalone ? children : null}</AppMain>
        {showApp && user && <CaptureAssistant key={user._id} />}
      </div>
    </MobileChromeProvider>
  );
}

/**
 * The <main> element. Reserves space for the mobile top bar — except when
 * the sheets screen minimizes the app
 * chrome, in which case the content takes the full viewport.
 */
function AppMain({ showApp, children }: { showApp: boolean; children: React.ReactNode }) {
  const { minimized } = useMobileChrome();

  return (
    // overflow-x-hidden: the app must only ever scroll vertically — cards,
    // text and native selects must stay within the viewport width (native iOS
    // selects can render wider than Chrome headless emulation). Inner
    // scrollable tables keep their own overflow-auto wrappers.
    <main
      className={`flex-1 min-w-0 relative flex flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain scrollbar-fleet ${
        showApp && !minimized ? "pt-14 md:pt-0 pb-[env(safe-area-inset-bottom)] md:pb-0" : ""
      }`}
    >
      {children}
    </main>
  );
}
