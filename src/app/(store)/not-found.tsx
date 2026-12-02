import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-page py-16 text-center">
      <h1 className="text-2xl font-bold text-navy-900">הדף לא נמצא</h1>
      <p className="mt-2 text-slate-600">ייתכן שהמוצר הוסר או שהקישור שגוי.</p>
      <Link href="/" className="btn-primary mt-5">לדף הבית</Link>
    </div>
  );
}
