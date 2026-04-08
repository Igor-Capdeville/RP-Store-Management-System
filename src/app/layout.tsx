import type { Metadata } from "next";
import { Rye, Special_Elite, Inter } from "next/font/google";
import "./globals.css";

const rye = Rye({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-rye",
});

const specialElite = Special_Elite({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-special-elite",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Blacksmith Store Management",
  description: "Management system for the RedM Blacksmith Store",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${rye.variable} ${specialElite.variable} ${inter.variable} antialiased min-h-screen font-sans bg-parchment text-ink selection:bg-rust selection:text-white pb-10`}
      >
        {children}
      </body>
    </html>
  );
}
