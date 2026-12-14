-- SAUDAS Private Digital Member ID Card System Migration
-- Enforces strict authorization, zero-PII QR verification RPC, and private storage bucket policies

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS blood_group_consent BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.member_id_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID UNIQUE NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  owner_uid UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  member_id_code TEXT NOT NULL,
  card_number TEXT UNIQUE NOT NULL,
  verification_token TEXT UNIQUE NOT NULL,
  blood_group_consent BOOLEAN NOT NULL DEFAULT FALSE,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expiry_date DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '1 year')::DATE,
  status TEXT NOT NULL CHECK (status IN ('active', 'revoked', 'expired')) DEFAULT 'active',
  reissue_count INTEGER NOT NULL DEFAULT 0,
  issued_by_uid UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_reason TEXT,
  storage_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.id_card_verifications (
  token TEXT PRIMARY KEY,
  card_id UUID NOT NULL REFERENCES public.member_id_cards(id) ON DELETE CASCADE,
  member_id_code TEXT NOT NULL,
  org_name TEXT NOT NULL DEFAULT 'সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস',
  validity_status TEXT NOT NULL CHECK (validity_status IN ('valid', 'revoked', 'invalid')) DEFAULT 'valid',
  issue_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.member_id_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.id_card_verifications ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_id_card_authorized(target_member_id UUID)
RETURNS BOOLEAN AS $$
  SELECT public.current_member_role() IN ('super_admin', 'member_admin')
  OR EXISTS (
    SELECT 1
    FROM public.members m
    JOIN public.member_id_cards c ON c.member_id = m.id
    WHERE m.id = target_member_id
      AND m.auth_uid = auth.uid()
      AND m.status = 'approved'
      AND c.status = 'active'
  );
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

CREATE POLICY "Owner approved member reads own active card or member admin reads all"
  ON public.member_id_cards FOR SELECT
  USING (public.is_id_card_authorized(member_id));

CREATE POLICY "Member and Super Admins manage all digital ID cards"
  ON public.member_id_cards FOR ALL
  USING (public.current_member_role() IN ('super_admin', 'member_admin'));

-- Never expose raw list of tokens publicly; require exact single-token RPC lookup returning zero PII
CREATE POLICY "Admins manage verification records"
  ON public.id_card_verifications FOR ALL
  USING (public.current_member_role() IN ('super_admin', 'member_admin'));

CREATE OR REPLACE FUNCTION public.verify_id_card_public(p_token TEXT)
RETURNS TABLE (
  member_id_code TEXT,
  org_name TEXT,
  validity_status TEXT,
  issue_date DATE,
  expiry_date DATE
) AS $$
  SELECT
    v.member_id_code,
    v.org_name,
    CASE
      WHEN v.validity_status = 'valid' AND v.expiry_date < CURRENT_DATE THEN 'invalid'
      ELSE v.validity_status
    END AS validity_status,
    v.issue_date,
    v.expiry_date
  FROM public.id_card_verifications v
  JOIN public.member_id_cards c ON c.id = v.card_id
  JOIN public.members m ON m.id = c.member_id
  WHERE v.token = p_token
    AND m.status = 'approved'
  LIMIT 1;
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- Strictly Private Storage Bucket for ID card exports (signed URLs only; never public)
INSERT INTO storage.buckets (id, name, public)
VALUES ('member-id-cards', 'member-id-cards', FALSE)
ON CONFLICT (id) DO UPDATE SET public = FALSE;

CREATE POLICY "Authorized member reads own ID card file or admin reads all"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'member-id-cards'
    AND (
      public.current_member_role() IN ('super_admin', 'member_admin')
      OR (
        auth.uid() IS NOT NULL
        AND (storage.foldername(name))[1] = auth.uid()::TEXT
        AND public.is_active_approved_member()
      )
    )
  );

CREATE POLICY "Only member or super admins upload/delete ID card storage files"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'member-id-cards'
    AND public.current_member_role() IN ('super_admin', 'member_admin')
  );

CREATE POLICY "Only member or super admins update/delete ID card files"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'member-id-cards'
    AND public.current_member_role() IN ('super_admin', 'member_admin')
  );

CREATE INDEX IF NOT EXISTS idx_member_id_cards_owner_status ON public.member_id_cards(owner_uid, status);
CREATE INDEX IF NOT EXISTS idx_id_card_verifications_token ON public.id_card_verifications(token);
