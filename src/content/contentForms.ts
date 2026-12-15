/** The Website Content forms: one full-page form each. */
export const CONTENT_FORMS = {
  home: { title: "Home page", text: "Main banner, welcome message and photographs." },
  services: { title: "Services", text: "Names, descriptions and videos of your services." },
  footer: { title: "Footer & Contact", text: "The short texts in the footer and on the contact page." },
  testimonials: { title: "Testimonials", text: "What your customers say about you." },
  faqs: { title: "FAQs", text: "Common questions and your answers." },
  terms: { title: "Terms and Conditions", text: "Your booking and payment terms." },
  privacy: { title: "Privacy Policy", text: "How you handle customer details." },
  cancellation: { title: "Cancellation Policy", text: "What happens when a booking is cancelled." },
} as const;

export type ContentFormKey = keyof typeof CONTENT_FORMS;
