/**
 * DRAFTS awaiting the business owner's approval. [PLACEHOLDERS] must be replaced first.
 * While `approved` is false the page is a 404 in production and the footer link stays inactive.
 */
export type Policy = {
  title: string;
  approved: boolean;
  sections: { heading: string; body: string }[];
};

export const policies: Record<"terms" | "privacy" | "cancellation", Policy> = {
  terms: {
    title: "Terms and Conditions",
    approved: false,
    sections: [
      { heading: "About us", body: "Lovely Looks, [LEGAL BUSINESS NAME], [REGISTERED ADDRESS]." },
      { heading: "Bookings", body: "A request sent through this website is an enquiry. It is confirmed only when [HOW BOOKINGS ARE CONFIRMED]." },
      { heading: "Prices and payment", body: "[PRICES, DEPOSIT AND PAYMENT TERMS]" },
      { heading: "Health and safety", body: "[ALLERGY, PATCH TEST AND SKIN CONDITION TERMS]" },
      { heading: "Photographs", body: "[WHEN CUSTOMER PHOTOS MAY BE PUBLISHED AND HOW TO ASK FOR REMOVAL]" },
      { heading: "Contact", body: "[CONTACT EMAIL AND PHONE]" },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    approved: false,
    sections: [
      { heading: "What we collect", body: "Booking and contact forms: your name, phone number and what you write. They are stored in our database and emailed to us through our email provider (Resend). Anonymous daily counts of page and photo views are kept; if Google Analytics is switched on, Google also receives usage data." },
      { heading: "Signing in", body: "If you sign in with Google we receive your email address. We store it with the pictures you mark as favourites and use a cookie to keep you signed in for up to 30 days." },
      { heading: "Service providers", body: "Hosting (Vercel), database (MongoDB Atlas), images (Cloudinary), email (Resend), sign-in (Google) and, for messages typed into the beauty assistant, AI text processing (Groq). Phone numbers and email addresses are removed before a message is sent for processing." },
      { heading: "How long we keep it", body: "[RETENTION PERIODS]" },
      { heading: "Your choices", body: "To see or delete your information, contact [PRIVACY CONTACT]." },
    ],
  },
  cancellation: {
    title: "Cancellation Policy",
    approved: false,
    sections: [
      { heading: "Cancelling", body: "[NOTICE PERIOD AND HOW TO CANCEL]" },
      { heading: "Rescheduling", body: "[RESCHEDULING TERMS]" },
      { heading: "Deposits and refunds", body: "[REFUND TERMS]" },
      { heading: "Late arrival and no-show", body: "[TERMS]" },
    ],
  },
};
