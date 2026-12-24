import { Archivo } from "next/font/google";
import "./globals.css";

const font = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font" });

export const metadata = {
  title: "Toaster — Internet speed test",
  description: "A fast, minimal internet speed test.",
};

export const viewport = { themeColor: "#0f1b3d" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}
