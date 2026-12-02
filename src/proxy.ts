import { NextResponse, type NextRequest } from "next/server";

/**
 * בדיקה מהירה לפני רינדור: ללא עוגיית ניהול — הפניה למסך הכניסה.
 * האימות המלא (מול טבלת הסשנים) מתבצע בכל דף ובכל פעולת שרת דרך requireAdmin().
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/admin") && pathname !== "/admin/login" && !req.cookies.get("sm_admin")) {
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }
  const res = NextResponse.next();
  if (pathname.startsWith("/admin")) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Cache-Control", "no-store");
  }
  return res;
}

export const config = { matcher: ["/admin/:path*"] };
