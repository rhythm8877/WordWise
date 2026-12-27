import { Gentium_Plus, Mona_Sans } from "next/font/google";
import "./globals.css";

// Mona Sans is a variable font: its weight can move smoothly, which the practice word relies on.
const ui = Mona_Sans({ subsets: ["latin"], variable: "--font-ui" });
// Gentium was drawn for phonetic writing, so every IPA symbol looks right.
const reading = Gentium_Plus({ subsets: ["latin", "latin-ext", "greek"], weight: "400", style: ["normal", "italic"], variable: "--font-reading" });

export const metadata = {
  title: "WordWise: American English pronunciation practice",
  description: "Hear a word, say it, and get a real pronunciation score for every sound.",
};
export const viewport = { themeColor: "#ffc21a" };

export default function RootLayout({ children }) {
  return (
    <html lang="en-US" className={`${ui.variable} ${reading.variable}`}>
      <body>{children}</body>
    </html>
  );
}
