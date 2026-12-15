import { policies } from "./policies";
import { faqs } from "./faqs";
import { serviceContent } from "@/src/utils/serviceContent";
import { comments } from "@/src/utils/data";

const seo = () => ({ title: "", description: "", ogTitle: "", ogDescription: "", ogImage: "", noindex: false });
const CDN = "https://res.cloudinary.com/dtiaycw2o/image/upload";

/** The website's existing content. Admin edits are stored in the database and override it. */
export const defaults = {
  business: {
    name: "Lovely Looks",
    phone: "+91-9087992990",
    whatsapp: "919087992990",
    email: "lovelylooksv@gmail.com",
    address: "36/1, Bairaki madam street, Near Congress Building, Sholingur-631102, Tamil Nadu, India",
    hours: "10:00 AM to 8:00 PM",
    facebook: "https://facebook.com",
    twitter: "https://twitter.com",
    instagram: "https://instagram.com",
    pinterest: "https://pinterest.com",
  },
  gallery: { shuffle: true, allowDownload: false, showEmptyCategories: false },
  messages: {
    category:
      "Hi! Please explore our {name} collection using the link below. You can select your favourite looks and share them with us.",
    collection:
      "Hi! Here are some looks selected for you. Tap the hearts to shortlist your favourites and send them back to us.",
    enquiry: "Hi Lovely Looks! I would like to enquire about these looks.",
    photo: "Hi Lovely Looks! I am interested in this look.",
    lookbook: "Hi Lovely Looks!\n\nI have shortlisted some makeup and hairstyle looks for my special occasion.\n\nPlease review my Lookbook and help me choose the most suitable look.\n\nMy selected looks:\n{collectionUrl}",
    album: "Hi Lovely Looks! I am interested in this look:\n{albumUrl}\nPlease share your availability and pricing.",
    appointment: "Hi Lovely Looks! I would like to book an appointment on {date}. Please confirm availability.",
    /* What a visitor sends to a friend or family member. {title} {name} {category} {count} {description} {business} {url} */
    sharePhoto: "✨ Check out this beautiful {title} look from {business}!\n\nExplore this look for your special occasion.\n\nView Look:\n{url}",
    shareCategory: "💄 Explore the {name} collection from {business}.\n\nDiscover beautiful looks and inspiration for your special occasion.\n\nView Collection:\n{url}",
    shareCollection: "✨ Check out these {count} beautiful looks from {business}.\n\nExplore the selected collection and find your favourite look.\n\nView Selected Looks:\n{url}",
    shareLookbook: "✨ Take a look at my selected makeup and hairstyle inspiration from {business}.\n\n{name} — {count} selected photographs.\n\nView my Lookbook:\n{url}",
    shareRecommendation: "✨ Explore these personalised beauty looks recommended by {business}.\n\nDiscover inspiration matching your preferences.\n\nView Recommended Looks:\n{url}",
    shareAlbum: "✨ Take a look at the {name} album from {business}.\n\n{description}\n\nView Album:\n{url}",
    shareBlog: "💡 Discover useful beauty tips from {business}.\n\n{title}\n\nRead More:\n{url}",
  },
  assistant: {
    enabled: true,
    useAi: true,
    buttonText: "How can I help you?",
    subtitle: "Your personal beauty consultant",
    /** Minimise the panel once a requested result (gallery, page) has loaded. */
    autoMinimize: true,
    /** Quick actions the owner has switched off, comma separated: explore, favourites, lookbooks, book, contact. */
    hiddenActions: "",
    welcomeMessage: "Hi! Welcome to Lovely Looks. Let me help you find the perfect look for your special occasion.",
    fallbackMessage: "I can help you find looks and check dates. Please choose an option below.",
    whatsappMessage: "Hi Lovely Looks! I found these looks with your assistant. Please share your availability and pricing.",
    language: "English",
    resultLimit: 4,
    /** Stop asking and show results after this many questions. */
    maxQuestions: 10,
    /** Without an exact match: "related" shows close looks, "none" shows nothing. */
    fallback: "related",
    noMatchMessage: "No exact match.",
    questions: [
      {
        dimension: "",
        text: "",
        optional: true,
        multiple: false,
        enabled: true,
        showIfDimension: "",
        showIfValue: "", // one or more answer slugs, comma separated
        /** Order, wording and visibility of answers; unlisted answers follow as mapped. */
        options: [{ value: "", label: "", hidden: false }],
      },
    ],
  },
  availability: {
    enabled: false,
    workingDays: { sunday: true, monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true },
    capacity: 1,
    pendingBlocks: false,
    slots: [""],
    blocked: [{ from: "", to: "", note: "" }],
    openDates: [""],
  },
  content: {
    heroImage: `${CDN}/v1756199689/person_isbwyu.webp`,
    welcomeText1:
      "Step into a refined beauty experience crafted around you. From bridal makeup, party makeup, hair styling, skin treatments, hydrafacial, nail care, and complete salon services, we bring elegance, confidence, and expert attention to every visit.",
    welcomeText2:
      "At Lovely Looks, every service is thoughtfully designed to enhance your natural beauty with premium care, personalised attention, and a touch of luxury for every special moment and everyday glow.",
    exclusiveImage: `${CDN}/v1756199687/Exclusive_zsak4r.webp`,
    trialImage: `${CDN}/v1756199688/home-trail_tqf8fz.webp`,
    showcaseImages: [
      `${CDN}/v1756199690/showCase1_x8bgyk.webp`,
      `${CDN}/v1756199690/showCase2_rswno4.webp`,
      `${CDN}/v1756199690/showCase3_sg0ylw.webp`,
    ],
    footerAbout:
      "At Lovely Looks, we are passionate about helping you look your best with high-quality beauty and styling services tailored just for you.",
    contactIntro:
      "We are here to help. Please get in touch with us using the form or the contact details below. Whether it is bridal makeup, beauty services, or general enquiries, our team would love to hear from you.",
    services: serviceContent.map(({ title, description, videoUrl }) => ({ title, description, videoUrl })),
    testimonials: comments.map(({ name, post, comment, img }) => ({ name, post, comment, img })),
    faqs,
  },
  policies,
  seo: {
    home: seo(),
    service: seo(),
    contact: seo(),
    gallery: seo(),
    blog: seo(),
    defaults: seo(),
    verification: { googleSiteVerification: "", googleAnalyticsId: "" },
  },
};

export type SiteSettings = typeof defaults;
