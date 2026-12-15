"use client";

import styles from "./FAQ.module.scss";
import { useSettings } from "@/src/context/SettingsContext";


const FAQ = () => {
  const { faqs } = useSettings().content;
  return (
    <section className={styles.faqWrapper}>
      <h2 className={styles.heading}>Frequently Asked Questions (FAQs)</h2>

      <div className={styles.faqGroup}>
        {faqs.map((faq, index) => (
          <div key={index} className={styles.faqItem}>
            <button type="button" className={styles.faqTitle}>
              <h5 className={styles.faqSubHeading}>
                <span className={styles.faqText}>{faq.question}</span>
                <strong className={styles.faqIcon}></strong>
              </h5>
            </button>

            <div className={styles.faqBody}>
              <p>{faq.answer}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default FAQ;