import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

export const preferredRegion = "syd1";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ClinicDesk — Front desk, billing and reminders for small clinics",
  description:
    "Patients, appointments, visit notes with printable prescriptions, GST-ready billing, reminders and reports for small clinics. Web and Android.",
  openGraph: {
    title: "ClinicDesk",
    description:
      "Front desk, billing and reminders for small clinics. Web and Android.",
    siteName: "ClinicDesk",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh font-sans text-ink-900 antialiased">
        {children}
      </body>
    </html>
  );
}
