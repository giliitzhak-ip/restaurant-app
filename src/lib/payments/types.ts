export type CreateSessionInput = {
  orderId: string;
  orderNumber: string;
  amountAgorot: number;
  description: string;
  customer: { name: string; email: string; phone: string };
  successUrl: string;
  cancelUrl: string;
  webhookUrl: string;
};

export type NormalizedPaymentEvent = {
  eventId: string; // מזהה ייחודי של האירוע אצל הספק — משמש לחסימת עיבוד כפול
  type: "succeeded" | "failed";
  sessionId: string;
  transactionId: string | null;
  amountAgorot: number | null;
  raw: unknown;
};

export interface PaymentProvider {
  id: string;
  displayName: string;
  isDemo: boolean;
  /** האם הוזנו פרטי גישה והמתאם מומש */
  isConfigured(): boolean;
  /** יצירת דף תשלום מאובטח אצל הספק. האתר שומר רק את מזהה הסשן. */
  createSession(input: CreateSessionInput): Promise<{ sessionId: string; redirectUrl: string }>;
  /** אימות חתימה ונרמול אירוע. זורק שגיאה אם האימות נכשל. */
  parseWebhook(rawBody: string, headers: Headers): Promise<NormalizedPaymentEvent>;
  /** החזר כספי דרך הספק (אם נתמך). */
  refund?(input: { transactionId: string; amountAgorot: number; orderNumber: string }): Promise<{ reference: string }>;
}
