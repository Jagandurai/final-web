import styles from "./hero.module.scss";

export default function Hero() {
  return (
    <section className={`banner-font ${styles.heroBanner}`}>
      <div className={styles.heroImage}></div>
      <div className={styles.shade}></div>

      <div className={styles.content}>
        <span className={styles.eyebrow}>Get in touch</span>
        <h1>
          We&apos;d love to <em>hear from you</em>
        </h1>
        <p>Reach out for bookings, bridal enquiries or any beauty question.</p>
        <a href="#contact-form" className={styles.cta}>
          Send a message
          <span aria-hidden="true">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14" />
              <path d="m6 13 6 6 6-6" />
            </svg>
          </span>
        </a>
      </div>

      <svg className={styles.wave} viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0,40 C240,90 480,0 720,30 C960,60 1200,90 1440,35 L1440,80 L0,80 Z" fill="#fff8fc" />
      </svg>
    </section>
  );
}
