-- הגדרות תפעול הניתנות לשינוי מהפאנל (למשל הדמיית כשלים בספקי הדגמה)
CREATE TABLE app_settings (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
