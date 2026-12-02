import type { Metadata, Viewport } from "next";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "מבט חכם | SMART MABAT — מצלמות אבטחה ומניעת מזיקים", template: "%s | מבט חכם" },
  description: "מצלמות אבטחה PoE, ערכות הרחבה, אביזרי התקנה ומוצרי מניעת מזיקים — מבית יצחק פרוייקטים.",
  robots: { index: false, follow: false }, // תצוגת בדיקה — להסיר לפני עלייה לאוויר
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b2545",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
