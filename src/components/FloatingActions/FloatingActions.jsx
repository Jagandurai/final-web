"use client";

import { useEffect, useState } from "react";

export default function FloatingActions() {
  const [showButtons, setShowButtons] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setShowButtons(window.scrollY > 120);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll);

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleBackToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  return (
    <div
      className={`fixed bottom-24 right-4 z-[950] flex flex-col items-center gap-3 transition-all duration-300 ${
        showButtons
          ? "translate-y-0 opacity-100"
          : "pointer-events-none translate-y-6 opacity-0"
      }`}
    >
      <button
        type="button"
        onClick={handleBackToTop}
        aria-label="Back to top"
        className="flex items-center justify-center"
      >
        <img
          src="https://img.icons8.com/?size=100&id=63247&format=png&color=000000"
          alt="Back to top"
          width="42"
          height="42"
          className="h-[46px] w-[46px] sm:h-[35px] sm:w-[35px]"
        />
      </button>
    </div>
  );
}