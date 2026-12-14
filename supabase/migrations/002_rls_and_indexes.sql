-- SAUDAS Row Level Security (RLS) Policies & Performance Indexes

-- Helper Role Functions
CREATE OR REPLACE FUNCTION public.current_member_role()
RETURNS TEXT AS $$
  SELECT role FROM public.members WHERE auth_uid = auth.uid() LIMIT 1;
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT public.current_member_role() IN ('super_admin', 'finance_admin', 'member_admin', 'content_admin', 'blood_coordinator');
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.is_active_approved_member()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.members
    WHERE auth_uid = auth.uid() AND status = 'approved'
  );
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- Enable RLS across all sensitive tables
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blood_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistance_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Public Directory (Use public_members_view for consent-safe columns)
CREATE OR REPLACE VIEW public.public_members_view AS
SELECT
  id, serial_no, member_id_code, full_name, designation, committee_type,
  blood_group, area, profession, photo_url, is_available_for_blood, is_featured,
  public_contact_consent,
  CASE WHEN public_contact_consent THEN phone ELSE NULL END AS public_phone,
  joined_date
FROM public.members
WHERE status = 'approved';

CREATE POLICY "Members can read own full profile or admins read all"
  ON public.members FOR SELECT
  USING (auth_uid = auth.uid() OR public.is_admin());

CREATE POLICY "Admins manage members"
  ON public.members FOR ALL
  USING (public.current_member_role() IN ('super_admin', 'member_admin'));

-- Strictly Private Donations (Never publicly readable)
CREATE POLICY "Donors read own donations and Finance/Super Admins read all"
  ON public.donations FOR SELECT
  USING (donor_uid = auth.uid() OR public.current_member_role() IN ('super_admin', 'finance_admin'));

CREATE POLICY "Authenticated donors submit pending donations"
  ON public.donations FOR INSERT
  WITH CHECK (donor_uid = auth.uid() AND status = 'pending');

CREATE POLICY "Finance/Super Admins update donation verification status"
  ON public.donations FOR UPDATE
  USING (public.current_member_role() IN ('super_admin', 'finance_admin'));

-- Admin-Only Expenses
CREATE POLICY "Finance/Super Admins manage expenses"
  ON public.expenses FOR ALL
  USING (public.current_member_role() IN ('super_admin', 'finance_admin'));

-- Strictly Private Assistance Applications
CREATE POLICY "Applicants read own assistance requests and Admins read all"
  ON public.assistance_applications FOR SELECT
  USING (applicant_uid = auth.uid() OR public.is_admin());

CREATE POLICY "Authenticated applicants submit assistance requests"
  ON public.assistance_applications FOR INSERT
  WITH CHECK (applicant_uid = auth.uid() AND status = 'submitted');

-- Blood Requests (Approved visible publicly; submissions pending)
CREATE POLICY "Approved blood requests visible publicly"
  ON public.blood_requests FOR SELECT
  USING (status IN ('approved', 'fulfilled') OR posted_by_uid = auth.uid() OR public.current_member_role() IN ('super_admin', 'blood_coordinator'));

-- Community Messenger (Approved active members only)
CREATE POLICY "Approved active members read and send chat messages"
  ON public.messages FOR ALL
  USING (public.is_active_approved_member());

-- Immutable Append-Only Audit Logs (No UPDATE/DELETE allowed)
CREATE POLICY "Admins read audit logs"
  ON public.audit_logs FOR SELECT
  USING (public.is_admin());

CREATE POLICY "Admins append audit logs"
  ON public.audit_logs FOR INSERT
  WITH CHECK (public.is_admin() AND admin_uid = auth.uid());

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_members_status ON public.members(status);
CREATE INDEX IF NOT EXISTS idx_members_blood ON public.members(blood_group) WHERE is_available_for_blood = TRUE;
CREATE INDEX IF NOT EXISTS idx_blood_status ON public.blood_requests(status, urgency);
CREATE INDEX IF NOT EXISTS idx_donations_status_uid ON public.donations(status, donor_uid);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON public.messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
