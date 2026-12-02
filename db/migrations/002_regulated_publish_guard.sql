-- הגנה ברמת מסד הנתונים: מוצר בקטגוריה מפוקחת (תכשירי הדברה) לא יכול להיות "פעיל"
-- בלי מספר רישום, תוקף עתידי, תווית, אישור לקהל הרחב ובדיקת אחסון ומשלוח.
CREATE OR REPLACE FUNCTION enforce_regulated_publish() RETURNS trigger AS $$
DECLARE
  is_regulated boolean;
BEGIN
  IF NEW.status <> 'active' THEN
    RETURN NEW;
  END IF;
  SELECT regulated INTO is_regulated FROM categories WHERE id = NEW.category_id;
  IF is_regulated THEN
    IF coalesce(trim(NEW.reg_number), '') = ''
       OR NEW.reg_expiry IS NULL
       OR NEW.reg_expiry < current_date
       OR coalesce(trim(NEW.reg_label_url), '') = ''
       OR NOT NEW.reg_public_use_approved
       OR NOT NEW.reg_storage_shipping_ok THEN
      RAISE EXCEPTION 'REGULATED_PRODUCT_INCOMPLETE'
        USING HINT = 'מוצר מפוקח דורש מספר רישום, תוקף בתוקף, תווית, אישור לקהל הרחב ובדיקת אחסון ומשלוח לפני פרסום';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER products_regulated_publish
  BEFORE INSERT OR UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION enforce_regulated_publish();
