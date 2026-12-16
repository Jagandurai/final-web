"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Dialog, DialogBackdrop, DialogPanel } from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useBookingContext } from "./BookingContext";
import styles from "./Booking.module.scss";
import { toast } from "react-toastify";
import { businessToday, niceDate, refCode } from "@/src/lib/shared";
import Calendar from "@/src/components/Availability/Calendar";

const Booking = () => {
  const { showForm, toggleForm, looks, preset } = useBookingContext();

  const [formData, setFormData] = useState({
    firstName: "",
    phoneNumber: "",
    date: "",
    message: "",
    serviceName: "",
    website: "",
    slot: "",
  });

  // Falls back to a plain date field when the owner has not switched the calendar on.
  const [plainDate, setPlainDate] = useState(false);
  const usePlainDate = useCallback(() => setPlainDate(true), []);

  useEffect(() => {
    if (preset.date) setFormData((prev) => ({ ...prev, date: preset.date, slot: preset.slot }));
  }, [preset]);

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.firstName.trim()) {
      newErrors.firstName = "First Name is required";
    }

    if (!formData.phoneNumber.trim()) {
      newErrors.phoneNumber = "Phone Number is required";
    } else if (!/^\d{10}$/.test(formData.phoneNumber)) {
      newErrors.phoneNumber = "Phone number must be 10 digits";
    }

    if (!formData.date) {
      newErrors.date = "Date is required";
    }

    if (!formData.serviceName.trim()) {
      newErrors.serviceName = "Service Name is required";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const resetForm = () => {
    setFormData({
      firstName: "",
      phoneNumber: "",
      date: "",
      message: "",
      serviceName: "",
      website: "",
      slot: "",
    });
    setErrors({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      toast.error("Please fix the errors in the form.");
      return;
    }

    try {
      setIsSubmitting(true);

      const response = await fetch(
        "/api/email/booking",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ...formData, looks }),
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
        throw new Error(result.error || "Failed to submit booking.");
      }

      toast.success("Your booking has been submitted successfully!");
      resetForm();
      toggleForm();
    } catch (error) {
      console.error("Error sending booking:", error);
      toast.error(
        error.message ||
          "There was an error while submitting your booking. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    toggleForm();
  };

  return (
    <>
      <Dialog
        open={showForm}
        onClose={handleClose}
        className={styles.dialogRoot}
      >
        <DialogBackdrop className={styles.dialogBackdrop} />

        <div className={styles.dialogWrapper}>
          <div className={styles.dialogInner}>
            <DialogPanel className={styles.dialogPanel}>
              <button
                type="button"
                className={styles.modalCloseButton}
                onClick={handleClose}
                aria-label="Close booking form"
              >
                <XMarkIcon className={styles.closeIcon} />
              </button>

              <div className={styles.formContainer}>
                <div className={styles.imageContainer}>
                  <img
                    src="https://res.cloudinary.com/dtiaycw2o/image/upload/v1756199685/bookingform3_blcgfb.jpg"
                    alt="Booking form"
                    className={styles.image}
                  />
                  <div className={styles.caption}>
                    <small>Lovely Looks</small>
                    <strong>Your moment, beautifully styled</strong>
                  </div>
                </div>

                <div className={styles.formContent}>
                  <form onSubmit={handleSubmit}>
                    <h1 className={styles.heading}>Book an Appointment</h1>
                    <p className={styles.intro}>Share your details and preferred date.</p>
                    {looks.length > 0 && (
                      <p className={styles.looks}>
                        Selected looks: {looks.map(refCode).join(", ")}
                      </p>
                    )}

                    <div className={styles.formRow}>
                      <div className={styles.nameField}>
                        <label className={styles.label} htmlFor="booking-firstName">Name</label>
                        <input
                          type="text"
                          id="booking-firstName"
name="firstName"
                          value={formData.firstName}
                          onChange={handleChange}
                          placeholder="Your name"
                        />
                        {errors.firstName && (
                          <p className={styles.errorMessage}>
                            {errors.firstName}
                          </p>
                        )}
                      </div>

                      <div className={styles.contactField}>
                        <label className={styles.label} htmlFor="booking-phoneNumber">Phone</label>
                        <input
                          type="tel"
                          id="booking-phoneNumber"
name="phoneNumber"
                          value={formData.phoneNumber}
                          onChange={handleChange}
                          placeholder="10-digit number"
                        />
                        {errors.phoneNumber && (
                          <p className={styles.errorMessage}>
                            {errors.phoneNumber}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className={styles.formRow}>
                      <div className={styles.dateField}>
                        <span className={styles.label}>Date</span>
                        {plainDate ? (
                          <input
                            type="date"
                            aria-label="Preferred date"
                            name="date"
                            value={formData.date}
                            onChange={handleChange}
                            min={businessToday()}
                          />
                        ) : (
                          <details>
                            <summary>
                              {formData.date ? `${niceDate(formData.date)}${formData.slot ? `, ${formData.slot}` : ""}` : "Choose a date"}
                            </summary>
                            <Calendar
                              value={formData.date}
                              slot={formData.slot}
                              onDisabled={usePlainDate}
                              onSelect={(date, slot) => setFormData((prev) => ({ ...prev, date, slot }))}
                            />
                          </details>
                        )}
                        {errors.date && (
                          <p className={styles.errorMessage}>{errors.date}</p>
                        )}
                      </div>

                      <div className={styles.serviceNameField}>
                        <label className={styles.label} htmlFor="booking-serviceName">Service</label>
                        <input
                          type="text"
                          id="booking-serviceName"
name="serviceName"
                          value={formData.serviceName}
                          onChange={handleChange}
                          placeholder="e.g. Bridal"
                        />
                        {errors.serviceName && (
                          <p className={styles.errorMessage}>
                            {errors.serviceName}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Spam trap: invisible to people. */}
                    <input type="text" name="website" value={formData.website} onChange={handleChange} aria-hidden="true" tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} />

                    <div className={styles.messageField}>
                      <label className={styles.label} htmlFor="booking-message">Message (optional)</label>
                      <textarea
                        id="booking-message"
name="message"
                        value={formData.message}
                        onChange={handleChange}
                        placeholder="Anything we should know?"
                        rows="3"
                      />
                    </div>

                    <div className={styles.buttonGroup}>
                      <button
                        type="submit"
                        className={styles.bookButton}
                        disabled={isSubmitting}
                      >
                        {isSubmitting ? "Submitting..." : "Book Now"}
                      </button>
                      
                    </div>
                  </form>
                </div>
              </div>
            </DialogPanel>
          </div>
        </div>
      </Dialog>

    </>
  );
};

export default Booking;