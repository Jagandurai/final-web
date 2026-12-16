"use client";

import Link from "next/link";
import Image from "next/image";
import { Mail, MapPin, Phone } from "lucide-react";
import { useSettings } from "@/src/context/SettingsContext";
import { googleLinks } from "@/src/lib/google";
import { useBookingContext } from "@/src/components/Booking/BookingContext";

const Footer = () => {
  const currentYear = new Date().getFullYear();
  const { business, content, policies, blogNav } = useSettings();
  const { openForm } = useBookingContext();

  const socials = [
    { href: business.facebook,  src: "https://img.icons8.com/ios-filled/50/ffffff/facebook.png",      alt: "Facebook" },
    { href: business.twitter,   src: "https://img.icons8.com/ios-filled/50/ffffff/twitter.png",       alt: "Twitter" },
    { href: business.instagram, src: "https://img.icons8.com/ios-filled/50/ffffff/instagram-new.png", alt: "Instagram" },
    { href: business.pinterest, src: "https://img.icons8.com/ios-filled/50/ffffff/pinterest.png",     alt: "Pinterest" },
  ].filter((social) => social.href);

  const address = [
    { Icon: Phone, label: "Phone", text: business.phone, href: business.phone && `tel:${business.phone.replace(/[^+\d]/g, "")}` },
    { Icon: Mail, label: "Email", text: business.email, href: business.email && `mailto:${business.email}` },
    { Icon: MapPin, label: "Address", text: business.address },
  ].filter((item) => item.text);

  const quickLinks = [
    { href: "/",        label: "Home" },
    { href: "/service", label: "Service" },
    { href: "/gallery", label: "Gallery" },
    ...(blogNav ? [{ href: "/blog", label: "Blog" }] : []),
    { href: "/contact", label: "Contact Us" },
  ];

  // Links go live once the matching draft is approved in src/content/policies.ts.
  const conditions = Object.entries(policies).map(([slug, policy]) => ({
    label: policy.title,
    href: policy.approved ? `/${slug}` : "#",
  }));

  const title = (text) => (
    <div className="pb-4">
      <h3 className="text-sm font-bold uppercase tracking-[0.24em] text-[#e2b866]">{text}</h3>
      <span className="mt-2 block h-px w-10 bg-gradient-to-r from-[#e2b866] to-transparent" />
    </div>
  );
  const linkStyle = "inline-block py-1.5 text-[15px] text-[#e9d9f0] transition duration-200 hover:translate-x-1 hover:text-[#f6dc9b]";

  return (
    <footer className="relative overflow-hidden bg-gradient-to-br from-[#1a0824] via-[#34103f] to-[#4d1236] text-[#f8ecdd]">
      <div className="h-1 bg-[linear-gradient(90deg,#6d0fac,#fd1d1d_60%,#fcb045)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-25 [background-image:radial-gradient(#e2b866_1px,transparent_1px)] [background-size:26px_26px] [mask-image:linear-gradient(to_bottom,black,transparent_60%)]" />

      <div className="relative mx-auto max-w-7xl px-6 md:px-10">
        {/* Invitation to book */}
        <div className="flex flex-col items-center justify-between gap-5 border-b border-[#e2b866]/25 py-10 text-center md:flex-row md:text-left">
          <div>
            <h2 className="text-2xl font-bold text-[#f8ecdd] md:text-3xl">Ready for your new look?</h2>
            <div className="pt-2">
              <p className="text-sm text-[#e9d9f0]/80">Tell us the date and we will take care of the rest.</p>
            </div>
          </div>
          <button type="button" onClick={openForm} className="min-h-12 shrink-0 rounded-full bg-gradient-to-r from-[#f6dc9b] to-[#e2b866] px-8 text-sm font-extrabold uppercase tracking-[0.14em] text-[#3a1540] shadow-[0_10px_26px_rgba(226,184,102,0.3)] hover:-translate-y-0.5">
            Book Appointment
          </button>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.4fr_1.2fr_0.8fr_1fr] lg:gap-x-10">
          {/* Brand */}
          <div className="col-span-2 flex flex-col items-center gap-4 text-center lg:col-span-1 lg:items-start lg:text-left">
            <Image src="/footer-logo.png" alt="Lovely Looks" width={200} height={60} className="h-14 w-auto object-contain brightness-0 invert" />
            <p className="max-w-sm text-sm leading-7 text-[#e9d9f0]">{content.footerAbout}</p>
            <div className="flex gap-3 pt-1">
              {socials.map((social) => (
                <a key={social.alt} href={social.href} target="_blank" rel="noopener noreferrer" className="flex h-11 w-11 items-center justify-center rounded-full border border-[#e2b866]/45 bg-white/5 hover:-translate-y-1 hover:border-transparent hover:bg-[linear-gradient(135deg,#7b1fa2,#d81b60)]">
                  <img src={social.src} alt={social.alt} className="h-5 w-5" />
                </a>
              ))}
            </div>
          </div>

          {/* Contact */}
          <div className="col-span-2 lg:col-span-1">
            {title("Visit Us")}
            <ul className="space-y-4">
              {address.map(({ Icon, label, text, href }) => (
                <li key={label} className="flex items-start gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e2b866]/15 text-[#e2b866]">
                    <Icon size={16} aria-label={label} />
                  </span>
                  {href ? (
                    <a href={href} className="min-w-0 break-words pt-1.5 text-[15px] leading-6 text-[#e9d9f0] hover:text-[#f6dc9b]">{text}</a>
                  ) : (
                    <span className="min-w-0 break-words pt-1.5 text-[15px] leading-6 text-[#e9d9f0]">{text}</span>
                  )}
                </li>
              ))}
            </ul>
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
              {googleLinks(business).map((link) => (
                <li key={link.label}>
                  <a href={link.href} target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-sm font-semibold text-[#f6dc9b] underline underline-offset-4">{link.label}</a>
                </li>
              ))}
            </ul>
            <p lang="ta" className="mt-3 text-xs text-[#e9d9f0]/75">சோளிங்கர் பியூட்டி பார்லர் · திருமண மேக்கப்</p>
          </div>

          <div>
            {title("Explore")}
            <ul>
              {quickLinks.map((link) => (
                <li key={link.href}><Link href={link.href} className={linkStyle}>{link.label}</Link></li>
              ))}
            </ul>
          </div>

          <div>
            {title("Policies")}
            <ul>
              {conditions.map((item) => (
                <li key={item.label}><a href={item.href} className={linkStyle}>{item.label}</a></li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom bar; the extra space keeps the floating button clear of the text. */}
        <div className="flex flex-col items-center justify-between gap-2 border-t border-[#e2b866]/25 pt-5 pb-20 text-center text-xs text-[#e9d9f0]/75 md:flex-row md:pb-5 md:pr-20">
          <p>Copyright © {currentYear} <span className="font-semibold text-[#f6dc9b]">ʟᴏᴠᴇʟʏ ʟᴏᴏᴋꜱ</span>. All Rights Reserved.</p>
          <p>Designed and developed by <span className="animate-blink inline-block text-red-500">♥</span> <a href="https://www.linkedin.com/in/jagandurai" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#f6dc9b] underline underline-offset-4">Jagan</a></p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
