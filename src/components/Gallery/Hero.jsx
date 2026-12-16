import styles from "./Hero.module.scss";

const services = [
  { n: "01", t: "Bridal Artistry", d: "Timeless looks for your biggest day" },
  { n: "02", t: "Signature Makeup", d: "Flawless finish, made for the camera" },
  { n: "03", t: "Hair & Skin Couture", d: "Styling and glow that lasts" },
];

// The four banner photographs: top-left, top-right, bottom-left, bottom-right.
const shots = [
  { src: "/gallery-banner/look-1.webp", caption: "Saree Drape", position: "center 12%" },
  { src: "/gallery-banner/look-2.webp", caption: "Bridal Makeup", position: "center 26%" },
  { src: "/gallery-banner/look-3.webp", caption: "Soft Glam", position: "center 38%" },
  { src: "/gallery-banner/look-4.webp", caption: "Hair & Jewellery", position: "center 28%" },
];

const stars = Array.from({ length: 26 }, (_, i) => ({
  left: `${(i * 41 + 7) % 97}%`,
  top: `${(i * 29 + 5) % 92}%`,
  size: i % 3 === 0 ? 16 + ((i * 3) % 12) : 3 + (i % 4),
  sparkle: i % 3 === 0,
  dur: 2.2 + ((i * 7) % 28) / 10,
  delay: -((i * 13) % 40) / 10,
}));

export default function Hero() {

  return (
    <section className={`banner-font ${styles.hero}`} aria-label="Gallery banner">
      <span className={styles.aurora} aria-hidden="true" />
      {stars.map((s, i) => (
        <span
          key={i}
          className={s.sparkle ? styles.sparkle : styles.dot}
          style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDuration: `${s.dur}s`, animationDelay: `${s.delay}s` }}
          aria-hidden="true"
        />
      ))}

      <div className={styles.inner}>
        <div className={styles.art} aria-hidden="true">
          {shots.map((shot, n) => (
            <figure key={n} className={`${styles.card} ${styles[`c${n + 1}`]}`}>
              <div className={styles.sway}>
                <div className={styles.polaroid}>
                  <div className={styles.photo}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={shot.src} alt="" style={{ objectPosition: shot.position }} />
                  </div>
                  <figcaption className={styles.caption}>{shot.caption}</figcaption>
                </div>
              </div>
            </figure>
          ))}

          <div className={styles.seal}>
            <svg viewBox="0 0 200 200">
              <defs>
                <path id="circ" d="M100,100 m-76,0 a76,76 0 1,1 152,0 a76,76 0 1,1 -152,0" />
              </defs>
              <text>
                <textPath href="#circ" textLength="470" lengthAdjust="spacing">
                  LOVELY LOOKS ✦ MEMORABLE MOMENTS ✦
                </textPath>
              </text>
            </svg>
            <b>✦</b>
          </div>
        </div>

        <div className={styles.copy}>
          <h1>
            <span className={styles.kicker}>
              <i /> Makeup &amp; Hairstyle Gallery in Sholinghur
            </span>
            <span className={styles.l1}>Every Look,</span>
            <span className={styles.l2}>
              a <em>Masterpiece</em>
            </span>
          </h1>

          <span className={styles.rule} aria-hidden="true"><b /></span>

          <p className={styles.lead}>
            Step inside our private collection of real transformations — crafted with care, captured in
            every detail, and made to be remembered.
          </p>

          <ul className={styles.list}>
            {services.map((s, i) => (
              <li key={s.n} style={{ animationDelay: `${1.3 + i * 0.15}s` }}>
                <span className={styles.num}>{s.n}</span>
                <div>
                  <strong>{s.t}</strong>
                  <small>{s.d}</small>
                </div>
              </li>
            ))}
          </ul>

          <div className={styles.actions}>
            <a href="#gallery" className={styles.primary}>
              <span>Enter the Gallery</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
            <a href="/contact" className={styles.link}>Reserve Your Look</a>
          </div>
        </div>
      </div>
      <svg className={styles.wave} viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-90,80 L-90,58 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 L1470,80 Z" fill="rgba(226,184,102,0.55)" />
        <path d="M-60,80 L-60,68 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 a30,30 0 0 1 60,0 L1500,80 Z" fill="#fffefe" />
      </svg>
    </section>
  );
}
