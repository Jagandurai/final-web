"use client";

import { useState } from "react";
import { useForm, SubmitHandler } from "react-hook-form";
import styles from "./ContactForm.module.scss";
import { toast } from "react-toastify";
import { useSettings } from "@/src/context/SettingsContext";

type ContactFormData = {
  name: string;
  phone: string;
  subject: string;
  message: string;
  website?: string;
};

const ContactForm = () => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactFormData>();

  const [disabled, setDisabled] = useState(false);
  const { business, content } = useSettings();

  const onSubmit: SubmitHandler<ContactFormData> = async (data) => {
    try {
      setDisabled(true);

      const response = await fetch(
        "/api/email/contact",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(data),
        }
      );

      const contentType = response.headers.get("content-type");

      let result;

      if (contentType && contentType.includes("application/json")) {
        result = await response.json();
      } else {
        const text = await response.text();
        throw new Error(text || "Invalid server response");
      }

      if (!response.ok) {
        throw new Error(result.error || "Failed to submit contact form.");
      }

      toast.success("Form submission was successful!");
      reset();
    } catch (e: unknown) {
      console.error(e);

      const message =
        e instanceof Error
          ? e.message
          : "Uh oh. Something went wrong while sending the message.";

      toast.error(message);
    } finally {
      setDisabled(false);
    }
  };

  return (
    <section className={styles.contactPage}>
      <div className={styles.overlay}></div>

      <div className={styles.contactContainer}>
        <div className={styles.contactInfo}>
          <span className={styles.badge}>Get In Touch</span>
          <h2>Contact Us</h2>

          <p className={styles.infoIntro}>
            {content.contactIntro}
          </p>

          <div className={styles.infoCard}>
            <div className={styles.infoBlock}>
              <span className={styles.infoLabel}>Mobile</span>
              <p>{business.phone}</p>
            </div>

            <div className={styles.infoBlock}>
              <span className={styles.infoLabel}>Shop Opening Hours</span>
              <p>{business.hours}</p>
            </div>
          </div>
        </div>

        <div className={styles.contactForm}>
          <div className={styles.formCard}>
            <h3>Send us a Message</h3>

            <form id="contact-form" onSubmit={handleSubmit(onSubmit)} noValidate>
              {/* Spam trap: invisible to people. */}
              <input type="text" {...register("website")} aria-hidden="true" tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} />

              <div className={styles.formRow}>
                <label className={styles.inputLabel}>Name <span aria-hidden="true" style={{ color: "#e11d48", fontWeight: 700 }}>*</span></label>

                <input
                  type="text"
                  {...register("name", {
                    required: "Please enter your name",
                    maxLength: {
                      value: 30,
                      message: "Name must be 30 characters or less",
                    },
                  })}
                  className={styles.formControl}
                  placeholder="Enter your name"
                />

                {errors.name && (
                  <span className={styles.errorMessage}>
                    {errors.name.message}
                  </span>
                )}
              </div>

              <div className={styles.formRow}>
                <label className={styles.inputLabel}>Phone Number <span aria-hidden="true" style={{ color: "#e11d48", fontWeight: 700 }}>*</span></label>

                <input
                  type="tel"
                  {...register("phone", {
                    required: "Please enter your phone number",
                    pattern: {
                      value: /^[0-9]{10}$/,
                      message: "Please enter a valid 10-digit phone number",
                    },
                  })}
                  className={styles.formControl}
                  placeholder="Enter your phone number"
                />

                {errors.phone && (
                  <span className={styles.errorMessage}>
                    {errors.phone.message}
                  </span>
                )}
              </div>

              <div className={styles.formRow}>
                <label className={styles.inputLabel}>Subject <span aria-hidden="true" style={{ color: "#e11d48", fontWeight: 700 }}>*</span></label>

                <input
                  type="text"
                  {...register("subject", {
                    required: "Please enter a subject",
                    maxLength: {
                      value: 75,
                      message: "Subject cannot exceed 75 characters",
                    },
                  })}
                  className={styles.formControl}
                  placeholder="Enter subject"
                />

                {errors.subject && (
                  <span className={styles.errorMessage}>
                    {errors.subject.message}
                  </span>
                )}
              </div>

              <div className={styles.formRow}>
                <label className={styles.inputLabel}>Message <span aria-hidden="true" style={{ color: "#e11d48", fontWeight: 700 }}>*</span></label>

                <textarea
                  rows={4}
                  {...register("message", {
                    required: "Please enter a message",
                  })}
                  className={`${styles.formControl} ${styles.textarea}`}
                  placeholder="Write your message here..."
                />

                {errors.message && (
                  <span className={styles.errorMessage}>
                    {errors.message.message}
                  </span>
                )}
              </div>

              <div className={styles.formRow}>
                <button
                  className={styles.submitBtn}
                  disabled={disabled}
                  type="submit"
                >
                  {disabled ? "Submitting..." : "Submit Message"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

    </section>
  );
};

export default ContactForm;