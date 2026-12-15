"use client";

import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { googleLogout, useGoogleLogin } from "@react-oauth/google";
import axios from "axios";
import { toast } from "react-toastify";

const AUTH_API_BASE_URL = "/api/auth";

const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Load auth state from localStorage and validate with backend on mount
  useEffect(() => {
    const restoreSession = async () => {
      const storedLogin = localStorage.getItem("isLoggedIn");
      const storedEmail = localStorage.getItem("userEmail");
      
      if (storedLogin === "true" && storedEmail) {
        try {
          // Validate the session cookie with the server
          const res = await axios.get(`${AUTH_API_BASE_URL}/me`);
          
          if (res.data?.success) {
            setIsLoggedIn(true);
            setUserEmail(res.data.data.email);
            setIsAdmin(res.data.data.isAdmin || false);
          } else {
            // Session invalid, clear local storage
            localStorage.removeItem("isLoggedIn");
            localStorage.removeItem("userEmail");
          }
        } catch (error) {
          console.error("Session validation error:", error);
          // Session validation failed, clear local storage
          localStorage.removeItem("isLoggedIn");
          localStorage.removeItem("userEmail");
        }
      }
      
      setIsLoading(false);
    };

    restoreSession();
  }, []);

  // If the session cookie expires while the page is open, return to the signed-out state.
  useEffect(() => {
    if (!isLoggedIn) return;
    const interceptor = axios.interceptors.response.use(undefined, (error) => {
      if (error.response?.status === 401 && error.config?.url?.startsWith("/api/gallery")) {
        localStorage.removeItem("isLoggedIn");
        localStorage.removeItem("userEmail");
        setIsLoggedIn(false);
        setUserEmail("");
        setIsAdmin(false);
        toast.info("Your session has expired. Please sign in again.", { toastId: "session-expired" });
      }
      return Promise.reject(error);
    });
    return () => axios.interceptors.response.eject(interceptor);
  }, [isLoggedIn]);

  const login = useCallback(async (accessToken) => {
    // The server verifies the token with Google and sets the session cookie.
    const res = await axios.post(`${AUTH_API_BASE_URL}/google`, { accessToken });
    const { email, isAllowed } = res.data.data;

    localStorage.setItem("isLoggedIn", "true");
    localStorage.setItem("userEmail", email);
    setIsAdmin(isAllowed);
    setUserEmail(email);
    setIsLoggedIn(true);
    toast.success(`Welcome: ${email}`);
  }, []);

  const googleLogin = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      try {
        await login(tokenResponse.access_token);
      } catch (error) {
        console.error("Google popup login error:", error);
        toast.error("Failed to process login.");
      }
    },
    onError: () => {
      toast.error("Google Login Failed");
    },
  });

  const logout = useCallback(() => {
    googleLogout();
    axios
      .post(`${AUTH_API_BASE_URL}/logout`)
      .catch((error) => console.error("Logout error:", error));
    localStorage.removeItem("isLoggedIn");
    localStorage.removeItem("userEmail");
    setIsLoggedIn(false);
    setUserEmail("");
    setIsAdmin(false);
    toast.info("Logged out successfully");
  }, []);

  const value = {
    isLoggedIn,
    userEmail,
    isAdmin,
    isLoading,
    login,
    googleLogin,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
