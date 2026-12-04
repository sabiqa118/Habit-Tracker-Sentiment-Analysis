import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MoodHabit",
  description: "A habit journal that learns which habits actually improve your mood.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
