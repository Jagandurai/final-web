"use client";
import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import styles from "./Hero.module.scss";
import { useSettings } from "@/src/context/SettingsContext";

const fadeIn = (delay = 0.08, duration = 0.75) => ({
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: {
      delay,
      duration,
      ease: "easeOut",
    },
  },
});

const smoothRise = (delay = 0.15, duration = 1) => ({
  initial: { opacity: 0, y: 16, scale: 0.985 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay,
      duration,
      ease: [0.22, 1, 0.36, 1],
    },
  },
});

const FLOWER = "https://res.cloudinary.com/dtiaycw2o/image/upload/v1756199688/homeheroflower_l0owlr.webp";
const clamp = (min, v, max) => Math.min(max, Math.max(min, v));

const Hero = () => {
  const { content } = useSettings();
  const [w, setW] = useState(1440);

  useEffect(() => {
    const update = () => setW(window.innerWidth);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const desktop = w > 1600; // adaptive logic only above laptop size
  const personW = clamp(400, w * 0.21, 640);
  const flowerW = clamp(420, w * 0.2, 560);
  const step = flowerW * 0.8;
  const side = (w - personW) / 2;
  const cols = desktop ? 1 + Math.max(0, Math.ceil((side - flowerW) / step)) : 1;

  const vars = desktop
    ? { "--person": personW + "px", "--flower": flowerW + "px" }
    : undefined;

  const flowers = [];
  for (let i = 0; i < cols; i++) {
    const off = i * step;
    ["topLeft", "bottomLeft"].forEach((c) =>
      flowers.push(<img key={c + i} src={FLOWER} alt="" className={`${styles.flower} ${styles[c]}`} style={i ? { left: off, zIndex: 0 } : undefined} />)
    );
    ["topRight", "bottomRight"].forEach((c) =>
      flowers.push(<img key={c + i} src={FLOWER} alt="" className={`${styles.flower} ${styles[c]}`} style={i ? { right: off, zIndex: 0 } : undefined} />)
    );
  }

  return (
    <div className={styles.container} style={vars}>
      {flowers}

      <motion.div
        className={styles.person}
        initial="initial"
        animate="animate"
        variants={fadeIn(0.02, 0.35)}
      >
        <motion.img
          initial="initial"
          animate="animate"
          variants={smoothRise(0.06, 0.7)}
          src={content.heroImage}
          alt="Person"
        />
      </motion.div>
    </div>
  );
};

export default Hero;