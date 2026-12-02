import "./env";
import { releaseExpiredReservations } from "../src/lib/orders";
import { pool } from "../src/lib/db";

releaseExpiredReservations()
  .then((n) => console.log(`שוחררו ${n} הזמנות שפג תוקף התשלום שלהן.`))
  .finally(() => pool().end());
