-- מבט חכם | SMART MABAT — סכימה ראשונית
-- כל הסכומים נשמרים באגורות (integer) כדי למנוע שגיאות עיגול.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ───────────── קטלוג ─────────────
CREATE TABLE categories (
  id            serial PRIMARY KEY,
  slug          text NOT NULL UNIQUE,
  name          text NOT NULL,
  description   text NOT NULL DEFAULT '',
  intent        text,                        -- add_camera | full_system | accessories | pest
  hidden        boolean NOT NULL DEFAULT false,
  regulated     boolean NOT NULL DEFAULT false, -- תכשירי הדברה — דורש פרטי רישום לפני פרסום
  sort_order    int NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE products (
  id                 serial PRIMARY KEY,
  slug               text NOT NULL UNIQUE,
  name               text NOT NULL,
  category_id        int NOT NULL REFERENCES categories(id),
  kind               text NOT NULL DEFAULT 'simple' CHECK (kind IN ('simple','kit')),
  brand              text,
  model              text,
  short_description  text NOT NULL DEFAULT '',
  description        text NOT NULL DEFAULT '',
  includes           text[] NOT NULL DEFAULT '{}',
  specs              jsonb NOT NULL DEFAULT '[]',     -- [{label, value}]
  warranty           text NOT NULL DEFAULT '',
  images             text[] NOT NULL DEFAULT '{}',
  variant_label      text,                            -- למשל "אורך כבל" / "נפח דיסק"
  status             text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  is_demo            boolean NOT NULL DEFAULT false,  -- נתוני הדגמה — דורשים החלפה/אישור
  featured           boolean NOT NULL DEFAULT false,
  -- תאימות למקליטים
  is_camera          boolean NOT NULL DEFAULT false,
  compat_features    text[] NOT NULL DEFAULT '{}',    -- live_record, motion, analytics, ptz
  -- רגולציה (תכשירי הדברה)
  reg_number                text,
  reg_expiry                date,
  reg_label_url             text,
  reg_public_use_approved   boolean NOT NULL DEFAULT false,
  reg_storage_shipping_ok   boolean NOT NULL DEFAULT false,
  reg_notes                 text,
  sort_order         int NOT NULL DEFAULT 0,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_category_idx ON products(category_id);

CREATE TABLE variants (
  id              serial PRIMARY KEY,
  product_id      int NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku             text NOT NULL UNIQUE,
  name            text NOT NULL DEFAULT '',   -- ערך הווריאנט, למשל "20 מ'"
  price_agorot    int NOT NULL CHECK (price_agorot >= 0),
  compare_at_agorot int,
  stock           int NOT NULL DEFAULT 0 CHECK (stock >= 0),     -- מלאי פיזי (לא רלוונטי לערכות)
  reserved        int NOT NULL DEFAULT 0 CHECK (reserved >= 0),  -- שמור לתשלומים פתוחים
  shelf_location  text NOT NULL DEFAULT '',
  weight_grams    int NOT NULL DEFAULT 0,
  active          boolean NOT NULL DEFAULT true,
  sort_order      int NOT NULL DEFAULT 0,
  CHECK (reserved <= stock)
);
CREATE INDEX variants_product_idx ON variants(product_id);

-- רכיבי ערכה: וריאנט של ערכה ← וריאנטים רגילים
CREATE TABLE kit_components (
  kit_variant_id        int NOT NULL REFERENCES variants(id) ON DELETE CASCADE,
  component_variant_id  int NOT NULL REFERENCES variants(id),
  qty                   int NOT NULL CHECK (qty > 0),
  PRIMARY KEY (kit_variant_id, component_variant_id),
  CHECK (kit_variant_id <> component_variant_id)
);

-- ───────────── תאימות למקליטים ─────────────
CREATE TABLE nvr_brands (
  id         serial PRIMARY KEY,
  name       text NOT NULL UNIQUE,
  priority   int NOT NULL DEFAULT 100
);

CREATE TABLE nvr_models (
  id         serial PRIMARY KEY,
  brand_id   int NOT NULL REFERENCES nvr_brands(id) ON DELETE CASCADE,
  model      text NOT NULL,
  notes      text NOT NULL DEFAULT '',
  UNIQUE (brand_id, model)
);

CREATE TABLE compat_results (
  id           serial PRIMARY KEY,
  product_id   int NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  nvr_model_id int NOT NULL REFERENCES nvr_models(id) ON DELETE CASCADE,
  feature      text NOT NULL CHECK (feature IN ('live_record','motion','analytics','ptz')),
  status       text NOT NULL CHECK (status IN ('compatible','partial','incompatible')),
  notes        text NOT NULL DEFAULT '',
  firmware     text NOT NULL DEFAULT '',
  tested_at    date,
  is_demo      boolean NOT NULL DEFAULT false,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, nvr_model_id, feature)
);

CREATE TABLE compat_inquiries (
  id            serial PRIMARY KEY,
  name          text NOT NULL,
  phone         text NOT NULL DEFAULT '',
  email         text NOT NULL DEFAULT '',
  nvr_brand     text NOT NULL,
  nvr_model     text NOT NULL,
  camera_model  text NOT NULL,
  product_id    int REFERENCES products(id) ON DELETE SET NULL,
  message       text NOT NULL DEFAULT '',
  status        text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','answered')),
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ───────────── הזמנות ─────────────
CREATE SEQUENCE order_number_seq START 10001;

CREATE TABLE orders (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number          text NOT NULL UNIQUE DEFAULT ('SM-' || nextval('order_number_seq')),
  public_token          text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18), 'hex'),
  checkout_key          text UNIQUE,     -- מפתח אידמפוטנטיות מהדפדפן (מונע הזמנה כפולה בלחיצה כפולה)
  status                text NOT NULL DEFAULT 'pending_payment' CHECK (status IN (
                          'pending_payment','payment_failed','expired',
                          'paid','picking','packed','ready_for_pickup','handed_to_courier','delivered',
                          'cancelled','return_requested','returned')),
  payment_status        text NOT NULL DEFAULT 'pending' CHECK (payment_status IN (
                          'pending','paid','failed','expired','refunded','partially_refunded')),
  needs_attention       boolean NOT NULL DEFAULT false,
  attention_reason      text,
  -- לקוח
  customer_name         text NOT NULL,
  customer_email        text NOT NULL,
  customer_phone        text NOT NULL,
  ship_method           text NOT NULL CHECK (ship_method IN ('courier','pickup_point')),
  ship_city             text NOT NULL DEFAULT '',
  ship_street           text NOT NULL DEFAULT '',
  ship_house            text NOT NULL DEFAULT '',
  ship_apartment        text NOT NULL DEFAULT '',
  ship_zip              text NOT NULL DEFAULT '',
  ship_notes            text NOT NULL DEFAULT '',
  business_name         text NOT NULL DEFAULT '',
  business_id           text NOT NULL DEFAULT '',  -- ח.פ / עוסק מורשה לחשבונית
  marketing_opt_in      boolean NOT NULL DEFAULT false,
  terms_accepted_at     timestamptz NOT NULL,
  -- סכומים (אגורות, כולל מע"מ)
  subtotal_agorot       int NOT NULL,
  shipping_agorot       int NOT NULL,
  total_agorot          int NOT NULL,
  refunded_agorot       int NOT NULL DEFAULT 0,
  -- תשלום (רק מזהים וסטטוסים — לעולם לא פרטי כרטיס)
  payment_provider      text NOT NULL,
  payment_session_id    text UNIQUE,
  payment_transaction_id text,
  paid_at               timestamptz,
  reservation_expires_at timestamptz,
  -- מסמך עסקה
  invoice_status        text NOT NULL DEFAULT 'not_required' CHECK (invoice_status IN ('not_required','pending','processing','issued','failed')),
  invoice_provider      text,
  invoice_number        text,
  invoice_url           text,
  invoice_error         text,
  invoice_attempts      int NOT NULL DEFAULT 0,
  -- משלוח
  shipment_status       text NOT NULL DEFAULT 'none' CHECK (shipment_status IN ('none','processing','created','failed')),
  shipping_provider     text,
  carrier_name          text,
  tracking_number       text,
  tracking_url          text,
  label_url             text,
  shipment_error        text,
  shipment_attempts     int NOT NULL DEFAULT 0,
  -- ביטול/החזרה
  cancel_reason         text,
  internal_notes        text NOT NULL DEFAULT '',
  is_demo               boolean NOT NULL DEFAULT false,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_status_idx ON orders(status);
CREATE INDEX orders_email_idx ON orders(lower(customer_email));

CREATE TABLE order_items (
  id              serial PRIMARY KEY,
  order_id        uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  variant_id      int NOT NULL REFERENCES variants(id),
  product_id      int NOT NULL REFERENCES products(id),
  sku             text NOT NULL,
  product_name    text NOT NULL,
  variant_name    text NOT NULL DEFAULT '',
  is_kit          boolean NOT NULL DEFAULT false,
  unit_price_agorot int NOT NULL,
  qty             int NOT NULL CHECK (qty > 0),
  line_total_agorot int NOT NULL
);
CREATE INDEX order_items_order_idx ON order_items(order_id);

-- שריון מלאי ברמת רכיב פיזי (ערכה מפורקת לרכיביה)
CREATE TABLE stock_reservations (
  id            serial PRIMARY KEY,
  order_id      uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  variant_id    int NOT NULL REFERENCES variants(id),
  qty           int NOT NULL CHECK (qty > 0),
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active','consumed','released')),
  expires_at    timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, variant_id)
);
CREATE INDEX stock_reservations_active_idx ON stock_reservations(status, expires_at);

-- תנועות מלאי (יומן ביקורת)
CREATE TABLE stock_movements (
  id          serial PRIMARY KEY,
  variant_id  int NOT NULL REFERENCES variants(id),
  delta       int NOT NULL,
  reason      text NOT NULL,   -- sale | return | adjust | restock | cancel
  order_id    uuid REFERENCES orders(id) ON DELETE SET NULL,
  note        text NOT NULL DEFAULT '',
  actor       text NOT NULL DEFAULT 'system',
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE order_events (
  id          serial PRIMARY KEY,
  order_id    uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  type        text NOT NULL,
  message     text NOT NULL,
  actor       text NOT NULL DEFAULT 'system',
  visible_to_customer boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_events_order_idx ON order_events(order_id);

-- אירועי ספק סליקה — מזהה אירוע ייחודי מבטיח עיבוד חד־פעמי
CREATE TABLE payment_events (
  id            serial PRIMARY KEY,
  provider      text NOT NULL,
  event_id      text NOT NULL,
  order_id      uuid REFERENCES orders(id) ON DELETE SET NULL,
  type          text NOT NULL,
  amount_agorot int,
  payload       jsonb NOT NULL DEFAULT '{}',
  result        text,
  received_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, event_id)
);

CREATE TABLE refunds (
  id            serial PRIMARY KEY,
  order_id      uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  amount_agorot int NOT NULL CHECK (amount_agorot > 0),
  reason        text NOT NULL DEFAULT '',
  provider_ref  text,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed','manual')),
  error         text,
  restock       boolean NOT NULL DEFAULT false,
  created_by    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ───────────── שירות ותוכן ─────────────
CREATE TABLE service_requests (
  id            serial PRIMARY KEY,
  type          text NOT NULL CHECK (type IN ('question','cancel','return','warranty')),
  order_number  text NOT NULL DEFAULT '',
  order_id      uuid REFERENCES orders(id) ON DELETE SET NULL,
  name          text NOT NULL,
  email         text NOT NULL DEFAULT '',
  phone         text NOT NULL DEFAULT '',
  message       text NOT NULL,
  status        text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','closed')),
  admin_notes   text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE content_pages (
  slug          text PRIMARY KEY,
  title         text NOT NULL,
  body          text NOT NULL,
  needs_review  boolean NOT NULL DEFAULT true,  -- טיוטה — לבדיקה משפטית לפני פרסום
  updated_at    timestamptz NOT NULL DEFAULT now(),
  updated_by    text
);

-- יומן מיילים תפעוליים (גם במצב הדגמה — לצפייה בפאנל)
CREATE TABLE email_log (
  id            serial PRIMARY KEY,
  order_id      uuid REFERENCES orders(id) ON DELETE CASCADE,
  kind          text NOT NULL,
  dedupe_key    text NOT NULL UNIQUE,
  to_address    text NOT NULL,
  subject       text NOT NULL,
  body_text     text NOT NULL,
  provider      text NOT NULL,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','demo')),
  error         text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ───────────── ניהול ─────────────
CREATE TABLE admin_users (
  id             serial PRIMARY KEY,
  email          text NOT NULL UNIQUE,
  name           text NOT NULL DEFAULT '',
  password_hash  text NOT NULL,
  active         boolean NOT NULL DEFAULT true,
  failed_logins  int NOT NULL DEFAULT 0,
  locked_until   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_login_at  timestamptz
);

CREATE TABLE admin_sessions (
  token_hash    text PRIMARY KEY,
  admin_id      int NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  expires_at    timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  user_agent    text NOT NULL DEFAULT ''
);
