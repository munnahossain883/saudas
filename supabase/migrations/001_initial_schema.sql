-- SAUDAS (সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস)
-- Supabase PostgreSQL Initial Relational Schema Migration

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Roles & Permissions Reference
CREATE TABLE IF NOT EXISTS public.designations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  committee_type TEXT NOT NULL CHECK (committee_type IN ('executive', 'general', 'advisory')),
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Members Public & Private Profiles
CREATE TABLE IF NOT EXISTS public.members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  serial_no INTEGER,
  member_id_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT 'সাধারণ সদস্য',
  committee_type TEXT NOT NULL CHECK (committee_type IN ('executive', 'general', 'advisory')) DEFAULT 'general',
  blood_group TEXT NOT NULL CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-')),
  area TEXT NOT NULL,
  address TEXT,
  profession TEXT NOT NULL DEFAULT 'সমাজসেবক',
  dob DATE,
  phone TEXT,
  email TEXT,
  photo_url TEXT,
  public_contact_consent BOOLEAN NOT NULL DEFAULT FALSE,
  is_available_for_blood BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'finance_admin', 'member_admin', 'content_admin', 'blood_coordinator', 'member', 'pending', 'rejected', 'suspended', 'banned')) DEFAULT 'pending',
  status TEXT NOT NULL CHECK (status IN ('pending', 'under_review', 'approved', 'rejected', 'suspended', 'banned')) DEFAULT 'pending',
  joined_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Membership Applications
CREATE TABLE IF NOT EXISTS public.member_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  photo_url TEXT,
  phone TEXT NOT NULL,
  email TEXT,
  address TEXT NOT NULL,
  area TEXT NOT NULL,
  blood_group TEXT NOT NULL CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-')),
  profession TEXT NOT NULL,
  dob DATE,
  join_reason TEXT NOT NULL,
  agreed_rules BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'under_review', 'approved', 'rejected')) DEFAULT 'pending',
  assigned_member_id TEXT,
  review_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Blood Requests
CREATE TABLE IF NOT EXISTS public.blood_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_name TEXT NOT NULL,
  is_anonymized BOOLEAN NOT NULL DEFAULT FALSE,
  blood_group TEXT NOT NULL CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-')),
  units_needed INTEGER NOT NULL CHECK (units_needed >= 1 AND units_needed <= 20),
  hospital TEXT NOT NULL,
  location TEXT NOT NULL,
  needed_date DATE NOT NULL,
  expires_at DATE,
  contact_person TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  urgency TEXT NOT NULL CHECK (urgency IN ('critical', 'high', 'normal')) DEFAULT 'high',
  reason TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'fulfilled', 'expired')) DEFAULT 'pending',
  posted_by_uid UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  posted_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Events & Event Proposals
CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  event_date DATE NOT NULL,
  event_time TEXT,
  location TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('blood_camp', 'food_distribution', 'medical', 'education', 'relief', 'community')),
  banner_image TEXT,
  gallery_images JSONB DEFAULT '[]'::jsonb,
  organizer TEXT NOT NULL,
  registration_details TEXT,
  status TEXT NOT NULL CHECK (status IN ('upcoming', 'completed')) DEFAULT 'upcoming',
  published BOOLEAN NOT NULL DEFAULT TRUE,
  posted_by_uid UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.event_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  event_date DATE NOT NULL,
  event_time TEXT,
  location TEXT NOT NULL,
  category TEXT NOT NULL,
  banner_image TEXT,
  proposer_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  proposer_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Payment Accounts, Donations & Expenses (Private Financial Ledger)
CREATE TABLE IF NOT EXISTS public.payment_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL CHECK (type IN ('bkash', 'nagad', 'rocket', 'bank')),
  name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  account_holder TEXT,
  branch TEXT,
  instructions TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  donor_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 10),
  payment_method TEXT NOT NULL,
  transaction_id TEXT NOT NULL,
  sender_account_number TEXT NOT NULL,
  payment_date DATE NOT NULL,
  purpose TEXT NOT NULL,
  notes TEXT,
  public_recognition_consent BOOLEAN NOT NULL DEFAULT FALSE,
  is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'refunded')) DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL,
  description TEXT,
  receipt_url TEXT,
  created_by_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_by_name TEXT NOT NULL,
  approval_status TEXT NOT NULL CHECK (approval_status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Humanitarian Assistance Applications (Strictly Private)
CREATE TABLE IF NOT EXISTS public.assistance_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  applicant_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  address TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('medical', 'food', 'financial', 'education', 'emergency_relief')),
  description TEXT NOT NULL,
  document_url TEXT,
  requested_amount NUMERIC(12, 2) DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected', 'provided')) DEFAULT 'submitted',
  reviewer_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Announcements, Community Messages, Notifications, Gallery & Immutable Audit Logs
CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('normal', 'urgent')) DEFAULT 'normal',
  audience TEXT NOT NULL CHECK (audience IN ('public', 'members')) DEFAULT 'public',
  published BOOLEAN NOT NULL DEFAULT TRUE,
  author_uid UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id TEXT NOT NULL DEFAULT 'saudas_general',
  sender_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_name TEXT NOT NULL,
  sender_designation TEXT NOT NULL,
  sender_avatar TEXT,
  content TEXT NOT NULL,
  image_url TEXT,
  category TEXT NOT NULL CHECK (category IN ('general', 'blood_urgent', 'announcement')) DEFAULT 'general',
  reported BOOLEAN NOT NULL DEFAULT FALSE,
  moderated_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_uid TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('blood_request', 'announcement', 'event', 'membership', 'notice', 'messenger')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.gallery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  caption TEXT,
  category TEXT NOT NULL CHECK (category IN ('activity', 'event', 'blood_camp', 'relief', 'video')),
  image_url TEXT NOT NULL,
  video_url TEXT,
  has_beneficiary_consent BOOLEAN NOT NULL DEFAULT TRUE,
  published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_uid UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  admin_email TEXT NOT NULL,
  action_type TEXT NOT NULL,
  affected_table TEXT NOT NULL,
  affected_record_id TEXT NOT NULL,
  previous_value JSONB,
  new_value JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
