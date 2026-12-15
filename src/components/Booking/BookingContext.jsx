"use client";

import { createContext, useContext, useState } from "react";

const BookingContext = createContext(null);

export const BookingProvider = ({ children }) => {
  const [showForm, setShowForm] = useState(false);
  // Gallery photographs the customer wants to ask about.
  const [looks, setLooks] = useState([]);
  // A date chosen elsewhere (calendar or assistant).
  const [preset, setPreset] = useState({ date: "", slot: "" });

  const toggleForm = () => {
    if (showForm) setLooks([]);
    setShowForm((prev) => !prev);
  };
  const openForm = () => setShowForm(true);
  const closeForm = () => {
    setLooks([]);
    setShowForm(false);
  };
  const bookDate = (date, slot = "") => {
    setPreset({ date, slot });
    setShowForm(true);
  };
  const enquireLooks = (ids) => {
    setLooks(ids.slice(0, 50));
    setShowForm(true);
  };

  return (
    <BookingContext.Provider
      value={{ showForm, toggleForm, openForm, closeForm, looks, enquireLooks, preset, bookDate }}
    >
      {children}
    </BookingContext.Provider>
  );
};

export const useBookingContext = () => {
  const context = useContext(BookingContext);

  if (!context) {
    throw new Error("useBookingContext must be used within BookingProvider");
  }

  return context;
};
