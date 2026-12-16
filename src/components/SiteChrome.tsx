import type { ReactNode } from "react";
import { GoogleOAuthProvider } from "@react-oauth/google";
import Header from "@/src/components/Header/Header";
import Footer from "@/src/components/Footer/Footer";
import { BookingProvider } from "@/src/components/Booking/BookingContext";
import Booking from "@/src/components/Booking/Booking";
import AdvertisementPopup from "@/src/components/Booking/AdvertisementPopup";
import FloatingActions from "@/src/components/FloatingActions/FloatingActions";
import { AuthProvider } from "@/src/context/AuthContext";
import Toaster from "@/src/components/Toaster";
import ScrollRestoration from "@/src/components/ScrollRestoration";
import { SettingsProvider, type PublicSettings } from "@/src/context/SettingsContext";
import { FavoritesProvider } from "@/src/context/FavoritesContext";
import { LookbookProvider } from "@/src/context/LookbookContext";
import AssistantLauncher, { type AssistantInfo } from "@/src/components/Assistant/AssistantLauncher";

/** Header, footer and providers shared by every customer-facing page. */
export default function SiteChrome({
  children,
  settings,
  assistant,
}: {
  children: ReactNode;
  settings?: PublicSettings;
  assistant?: AssistantInfo;
}) {
  return (
    <GoogleOAuthProvider clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ""}>
      <SettingsProvider value={settings}>
      <AuthProvider>
        <FavoritesProvider>
        <LookbookProvider>
        <BookingProvider>
          <ScrollRestoration />
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
          <AdvertisementPopup />
          <Booking />
          <FloatingActions />
          {assistant?.enabled && <AssistantLauncher info={assistant} />}
          <Toaster />
        </BookingProvider>
        </LookbookProvider>
        </FavoritesProvider>
      </AuthProvider>
      </SettingsProvider>
    </GoogleOAuthProvider>
  );
}
