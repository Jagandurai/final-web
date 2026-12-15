"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useBookingContext } from "@/src/components/Booking/BookingContext";
import { useAuth } from "@/src/context/AuthContext";
import { useSettings } from "@/src/context/SettingsContext";
import { RiLogoutCircleLine } from "react-icons/ri";

const links = [
  { href: "/", label: "Home" },
  { href: "/service", label: "Service" },
  { href: "/gallery", label: "Gallery" },
  { href: "/contact", label: "Contact" },
];

// Small human icon for logged-out users
const UserIcon = ({ size = 16 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
  </svg>
);

// Heart icon
const HeartIcon = ({ size = 16 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
  </svg>
);

const mobileLinks = [
  { href: "/", label: "Home" },
  { href: "/service", label: "Service" },
  { href: "/gallery", label: "Gallery", resetFilter: true },
  { href: "/contact", label: "Contact" },
  { href: "/gallery", label: "Gallery", filter: "liked", icon: <HeartIcon size={15} />, iconLabel: "Liked", requiresAuth: true },
];

// Get avatar letter from email.
// jagan@gmail.com -> J
// admin@lovelylooks.in -> A
const getAvatarLetter = (email) => {
  if (!email) return "";

  const value = String(email).trim();

  if (!value) return "";

  return value.charAt(0).toUpperCase();
};

/**
 * Navbar now uses global auth context instead of props.
 * The Navbar component itself consumes auth state from AuthProvider.
 */
export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [currentFilter, setCurrentFilter] = useState("all");
  const previousPathnameRef = useRef(null);

  const pathname = usePathname();
  const router = useRouter();
  const { openForm } = useBookingContext();
  const { isLoggedIn, userEmail, googleLogin, logout } = useAuth();
  const { blogNav } = useSettings();
  // The Blog link appears only when the owner has enabled the blog and chosen to show it in the menu.
  const blogLink = { href: "/blog", label: "Blog" };
  const navLinks = blogNav ? [...links.slice(0, 3), blogLink, ...links.slice(3)] : links;
  const navMobileLinks = blogNav ? [...mobileLinks.slice(0, 3), blogLink, ...mobileLinks.slice(3)] : mobileLinks;

  const avatarLetter = getAvatarLetter(userEmail);

  const handleBookNowClick = () => {
    setOpen(false);
    openForm();
  };

  // Close account menu when clicking outside.
  useEffect(() => {
    if (!userMenuOpen) return;

    const handler = (e) => {
      if (!e.target.closest("[data-user-menu]")) {
        setUserMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handler);

    return () => {
      document.removeEventListener("mousedown", handler);
    };
  }, [userMenuOpen]);

  // Prevent background scrolling while mobile sidebar is open.
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // Close mobile sidebar when route changes
  useEffect(() => {
    if (previousPathnameRef.current !== pathname) {
      // Use setTimeout to defer setState and avoid cascading renders
      setTimeout(() => setOpen(false), 0);
      previousPathnameRef.current = pathname;
    }
  }, [pathname]);

  // Listen for filter changes from BodyImage component
  useEffect(() => {
    const handleFilterChanged = (e) => {
      setCurrentFilter(e.detail.filter || "all");
    };
    window.addEventListener("gallery:filter-changed", handleFilterChanged);
    return () => window.removeEventListener("gallery:filter-changed", handleFilterChanged);
  }, []);

  const handleUserIconClick = () => {
    if (!isLoggedIn) {
      googleLogin();
    }
  };

  const handleLogout = () => {
    setUserMenuOpen(false);
    logout();
  };

  const handleMobileLiked = () => {
    setOpen(false);
    
    // Navigate to gallery and trigger liked filter
    if (pathname !== "/gallery") {
      router.push("/gallery");
    }
    
    // Dispatch event to open liked filter
    window.dispatchEvent(new CustomEvent("gallery:open-liked"));
  };

  const handleMobileGallery = (resetFilter = false) => {
    setOpen(false);
    
    // Navigate to gallery
    if (pathname !== "/gallery") {
      router.push("/gallery");
    }
    
    // Reset filter if requested
    if (resetFilter) {
      window.dispatchEvent(new CustomEvent("gallery:reset-filter"));
    }
  };

  const handleMobileLogin = () => {
    setOpen(false);
    googleLogin();
  };

  const handleMobileLogout = () => {
    setOpen(false);
    logout();
  };

  return (
    <>
      {/* =========================================================
          MAIN NAVBAR
      ========================================================== */}
      <header className="fixed top-0 left-0 z-50 w-full shadow-[0_8px_28px_rgba(74,20,99,0.28)] after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-[linear-gradient(90deg,transparent,rgba(241,208,137,0.8),transparent)]">
        <div
          className="
            flex items-center justify-between
            h-[64px]
            px-4
            sm:h-[64px] sm:px-6
            lg:h-[68px] lg:px-10
            bg-[linear-gradient(90deg,#5b0f9e_0%,#a4166f_55%,#e8761a_100%)]
            text-white
          "
        >
          {/* =====================================================
              LOGO
          ====================================================== */}
          <Link
            href="/"
            className="
              relative flex h-[52px] w-[230px] shrink-0 items-center
              overflow-hidden
              sm:h-[52px] sm:w-[240px]
              lg:h-[56px] lg:w-[270px]
            "
          >
            <Image
              src="/header-logo-12.png"
              alt="Lovely Looks"
              fill
              priority
              sizes="270px"
              className="object-contain object-left"
            />
          </Link>

          {/* =====================================================
              DESKTOP NAVIGATION
          ====================================================== */}
          <nav className="hidden lg:flex items-center gap-1.5 text-sm font-semibold">
            {navLinks.map(({ href, label }) => {
              // Active state based on current route and filter
              const active = href === "/gallery" 
                ? pathname === "/gallery" && currentFilter !== "liked"
                : pathname === href || (href === "/blog" && pathname.startsWith("/blog/"));

              return (
                <Link
                  key={href}
                  href={href}
                  className={`
                    relative rounded-full px-4 py-2 tracking-[0.16em]
                    transition-all duration-200
                    ${active ? "bg-white/20 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.35)]" : "text-white/85 hover:bg-white/10 hover:text-white"}
                  `}
                >
                  {label.toUpperCase()}

                  
                </Link>
              );
            })}

            {/* Book Now */}
            <button
              type="button"
              onClick={handleBookNowClick}
              className="
                ml-3 rounded-full bg-[linear-gradient(90deg,#fff,#fbe9c9)] px-5 py-2
                text-xs font-bold tracking-[0.14em]
                text-[#7b1fa2]
                shadow-md
                transition duration-200
                hover:scale-[1.02]
                hover:bg-[#fff7fb]
              "
            >
              BOOK NOW
            </button>

            {/* =================================================
                DESKTOP USER PROFILE
            ================================================== */}
            <div
              className="relative"
              data-user-menu
              onMouseEnter={() => {
                if (isLoggedIn) {
                  setUserMenuOpen(true);
                }
              }}
              onMouseLeave={() => {
                if (isLoggedIn) {
                  setUserMenuOpen(false);
                }
              }}
            >
              <button
                type="button"
                onClick={handleUserIconClick}
                aria-label={
                  isLoggedIn
                    ? `${userEmail || "Account"} account`
                    : "Sign in"
                }
                title={
                  isLoggedIn
                    ? userEmail || "Account"
                    : "Sign in with Google"
                }
                className="
                  inline-flex
                  h-9 w-9
                  items-center justify-center
                  rounded-full
                  border border-white/35
                  bg-white/15
                  text-white
                  backdrop-blur-md
                  shadow-sm
                  transition-all duration-200
                  hover:bg-white/25
                  hover:scale-[1.04]
                  focus:outline-none
                  focus:ring-2
                  focus:ring-white/50
                "
              >
                {isLoggedIn ? (
                  <span
                    className="
                      flex h-7 w-7
                      items-center justify-center
                      rounded-full
                      bg-white
                      text-[11px]
                      font-bold
                      text-[#7b1fa2]
                      uppercase
                    "
                  >
                    {avatarLetter || <UserIcon size={15} />}
                  </span>
                ) : (
                  <UserIcon size={15} />
                )}
              </button>

              {/* =================================================
                  PROFESSIONAL HOVER DROPDOWN
              ================================================== */}
              {isLoggedIn && userMenuOpen && (
                // pt-2 keeps the hover area continuous between the avatar and the card
                <div className="absolute right-0 top-full z-[9999] w-[260px] pt-2">
                  <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-[0_12px_32px_rgba(0,0,0,0.16)]">
                    <div className="flex items-center gap-3 px-4 py-3.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#7b1fa2] text-sm font-bold text-white">
                        {avatarLetter || <UserIcon size={15} />}
                      </div>
                      <p className="min-w-0 break-all text-[13px] font-medium leading-snug text-gray-800" title={userEmail}>
                        {userEmail || "Account"}
                      </p>
                    </div>

                    <div className="h-px bg-gray-100" />

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-semibold text-gray-700 transition-colors hover:bg-[#fff5fa] hover:text-[#c2185b]"
                    >
                      <RiLogoutCircleLine size={16} />
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* =====================================================
              MOBILE HAMBURGER
          ====================================================== */}
          <button
            onClick={() => setOpen(true)}
            className="
              inline-flex
              h-10 w-10
              items-center justify-center
              rounded-full
              border border-white/20
              bg-white/10
              text-[1.35rem]
              text-white
              backdrop-blur-md
              transition
              hover:bg-white/20
              lg:hidden
            "
            aria-label="Open menu"
            type="button"
          >
            ☰
          </button>
        </div>
      </header>

       <div className="h-[64px] sm:h-[64px] lg:h-[68px]" />
       


      {/* =========================================================
          MOBILE OVERLAY
      ========================================================== */}
      {open && (
        <div
          className="
            fixed inset-0 z-[99998]
            bg-[#14051c]/55
            backdrop-blur-[3px]
          "
          onClick={() => setOpen(false)}
        />
      )}

      {/* =========================================================
          MOBILE SIDEBAR
      ========================================================== */}
      <aside
        className={`
          fixed top-0 right-0 z-[99999]
          h-full
          w-[82%]
          max-w-[320px]
          bg-[linear-gradient(180deg,#4a145f_0%,#7b1fa2_42%,#ad1457_100%)]
          text-white
          shadow-[-10px_0_30px_rgba(0,0,0,0.25)]
          flex flex-col
          px-6 py-5
          transition-transform
          duration-300
          ease-in-out
          ${open ? "translate-x-0" : "translate-x-full"}
        `}
      >
        {/* Sidebar Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="relative h-10 w-[180px] shrink-0 overflow-hidden">
            <Image
              src="/header-logo-12.png"
              alt="Lovely Looks Logo"
              fill
              sizes="180px"
              className="object-contain object-left"
            />
          </div>

          <button
            onClick={() => setOpen(false)}
            className="
              inline-flex h-10 w-10
              items-center justify-center
              rounded-full
              border border-white/20
              bg-white/10
              text-xl
              text-white
              transition
              hover:bg-white/20
            "
            aria-label="Close menu"
            type="button"
          >
            ✕
          </button>
        </div>

        {/* Description */}
        <div
          className="
            mb-6
            rounded-2xl
            border border-white/10
            bg-white/10
            p-4
            backdrop-blur-md
          "
        >
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-white/75">
            Why Lovely Looks?
          </p>

          <p className="mt-2 text-sm leading-6 text-white/90">
            Exclusive makeup services for extraordinary looks that make every
            occasion unforgettable.
          </p>
        </div>

        {/* Navigation Links */}
        <ul className="flex flex-col space-y-3">
          {navMobileLinks.map(({ href, label, filter, icon, iconLabel, requiresAuth, resetFilter }) => {
            // Skip auth-required items if not logged in
            if (requiresAuth && !isLoggedIn) return null;

            // Active state based on current route and filter
            const active = filter === "liked" 
              ? pathname === "/gallery" && currentFilter === "liked"
              : href === "/gallery" 
                ? pathname === "/gallery" && currentFilter !== "liked"
                : pathname === href || (href === "/blog" && pathname.startsWith("/blog/"));

            const handleClick = () => {
              if (resetFilter) {
                handleMobileGallery(true);
              } else if (filter === "liked") {
                handleMobileLiked();
              } else {
                // Regular navigation
                setOpen(false);
                if (pathname !== href) {
                  router.push(href);
                }
              }
            };

            return (
              <li key={href + (filter || "") + (resetFilter ? "-reset" : "")}>
                {icon ? (
                  <button
                    type="button"
                    onClick={handleClick}
                    className={`
                      flex items-center
                      gap-3
                      rounded-xl
                      px-4 py-3
                      text-base
                      font-semibold
                      tracking-wide
                      transition-all
                      duration-200
                      w-full text-left
                      ${
                        active
                          ? "bg-white text-[#7b1fa2] shadow-md"
                          : "bg-white/8 text-white hover:bg-white/15"
                      }
                    `}
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
                      {icon}
                    </span>
                    {iconLabel}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleClick}
                    className={`
                      flex items-center
                      rounded-xl
                      px-4 py-3
                      text-base
                      font-semibold
                      tracking-wide
                      transition-all
                      duration-200
                      w-full text-left
                      ${
                        active
                          ? "bg-white text-[#7b1fa2] shadow-md"
                          : "bg-white/8 text-white hover:bg-white/15"
                      }
                    `}
                  >
                    {label}
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {/* =======================================================
            MOBILE AUTH SECTION
        ======================================================== */}
        <div className="mt-4 flex flex-col gap-3 border-t border-white/20 pt-4">
          {!isLoggedIn ? (
            /* Logged out */
            <button
              type="button"
              onClick={handleMobileLogin}
              className="
                flex items-center
                gap-3
                rounded-xl
                bg-white/10
                px-4 py-3
                font-semibold
                text-white
                transition-all
                duration-200
                hover:bg-white/20
              "
            >
              <span
                className="
                  flex h-8 w-8
                  items-center justify-center
                  rounded-full
                  bg-white/20
                "
              >
                <UserIcon size={15} />
              </span>

              Login / Sign In
            </button>
          ) : (
            <>
              {/* Logged-in account */}
              <div
                className="
                  flex items-center
                  gap-3
                  rounded-xl
                  bg-white/10
                  px-4 py-3
                "
              >
                <span
                  className="
                    flex h-8 w-8
                    shrink-0
                    items-center justify-center
                    rounded-full
                    bg-white
                    text-xs
                    font-bold
                    text-[#7b1fa2]
                  "
                >
                  {avatarLetter || <UserIcon size={14} />}
                </span>

                <span className="truncate text-sm font-semibold text-white/90">
                  {userEmail || "Account"}
                </span>
              </div>

              {/* Logout */}
              <button
                type="button"
                onClick={handleMobileLogout}
                className="
                  flex items-center
                  gap-3
                  rounded-xl
                  bg-white/10
                  px-4 py-3
                  font-semibold
                  text-white
                  transition-all
                  duration-200
                  hover:bg-white/20
                "
              >
                <span
                  className="
                    flex h-8 w-8
                    items-center justify-center
                    rounded-full
                    bg-white/20
                    text-xs
                    font-bold
                    text-white/80
                  "
                >
                  <RiLogoutCircleLine size={16} />
                </span>

                Logout
              </button>
            </>
          )}
        </div>

        {/* Book Now */}
        <button
          type="button"
          onClick={handleBookNowClick}
          className="
            mt-auto pt-4
            inline-flex
            items-center
            justify-center
            rounded-xl
            bg-white
            px-5 py-3
            text-sm
            font-bold
            tracking-[0.14em]
            text-[#7b1fa2]
            shadow-[0_10px_24px_rgba(255,255,255,0.18)]
            transition
            duration-200
            hover:scale-[1.01]
            hover:bg-[#fff7fb]
          "
        >
          BOOK AN APPOINTMENT
        </button>
      </aside>
    </>
  );
}