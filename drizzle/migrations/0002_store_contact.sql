-- Step A: admin-editable store contact details (used site-wide: header, footer, contact page, WhatsApp links).
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS contact_number text NOT NULL DEFAULT '923700180095' CHECK (contact_number ~ '^[0-9]{10,15}$'),
  ADD COLUMN IF NOT EXISTS contact_email text NOT NULL DEFAULT 'rzshoes.pk@gmail.com' CHECK (length(contact_email) BETWEEN 5 AND 120),
  ADD COLUMN IF NOT EXISTS store_address text NOT NULL DEFAULT 'R.Z Shoes, Khajoor Wali Gali, Narowal, Punjab, Pakistan' CHECK (length(store_address) BETWEEN 5 AND 250);
