import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  Filter,
  History,
  KeyRound,
  MinusCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { MemberAvatar } from '../../components/MemberAvatar';
import { useApp } from '../../contexts/AppContext';
import { BOOTSTRAP_SUPER_ADMIN_EMAIL } from '../../lib/firebase';
import {
  assignAdminRoleDoc,
  createNotificationDoc,
  deleteCustomAdminRoleDoc,
  recordAuditLog,
  revokeAdminRoleDoc,
  updateAdminAssignmentStatusDoc,
  upsertCustomAdminRoleDoc,
} from '../../services/firestoreService';
import {
  AdminAssignedRoleRef,
  AdminAssignmentStatus,
  AdminPermissionKey,
  AdminRoleDefinition,
  AdminRoleEntry,
  AdminRoleType,
  Member,
} from '../../types';
import {
  ADMIN_PERMISSIONS_CATALOG,
  ALL_ADMIN_PERMISSION_KEYS,
  formatBengaliDate,
  getAdminAssignmentStatusLabel,
  getAdminRoleDisplayList,
  getAdminRoleShortSummary,
  getPermissionLabelBn,
  getRoleLabelBn,
  getStatusLabelBn,
  isEligibleForAdminAssignment,
  resolveEffectivePermissions,
  resolveRoleDefaultPermissions,
  toBengaliNumber,
} from '../../utils/logic';

const EXACT_CONFIRM_TEXT =
  'আপনি কি নির্বাচিত সদস্যকে এই প্রশাসনিক দায়িত্ব প্রদান করতে চান?';
const EXACT_SUCCESS_TEXT =
  'সদস্যকে সফলভাবে প্রশাসনিক দায়িত্ব প্রদান করা হয়েছে। নির্বাচিত সদস্য এখন তার নিজস্ব অ্যাকাউন্ট থেকে নির্ধারিত অ্যাডমিন প্যানেল ব্যবহার করতে পারবেন।';

function getCommitteeLabelBn(committeeType: Member['committeeType']): string {
  if (committeeType === 'executive') return 'কার্যনির্বাহী কমিটি';
  if (committeeType === 'advisory') return 'উপদেষ্টা পরিষদ';
  return 'সাধারণ পরিষদ';
}

const PERMISSION_MODULES = Array.from(
  new Set(ADMIN_PERMISSIONS_CATALOG.map((p) => p.moduleBn))
);

function computePermissionOverrides(
  selected: AdminPermissionKey[],
  roleDefaults: AdminPermissionKey[],
  isSuperRole: boolean
): {
  permissions: AdminPermissionKey[];
  customGrantedPermissions: AdminPermissionKey[];
  revokedPermissions: AdminPermissionKey[];
} {
  if (isSuperRole) {
    return {
      permissions: [...ALL_ADMIN_PERMISSION_KEYS],
      customGrantedPermissions: [],
      revokedPermissions: [],
    };
  }
  const selectedSet = new Set(selected);
  const defaultsSet = new Set(roleDefaults);
  return {
    permissions: Array.from(selectedSet),
    customGrantedPermissions: Array.from(selectedSet).filter((p) => !defaultsSet.has(p)),
    revokedPermissions: Array.from(defaultsSet).filter((p) => !selectedSet.has(p)),
  };
}

export const AdminRolePermissionsPage: React.FC = () => {
  const {
    firebaseUser,
    currentMemberProfile,
    members,
    privateMembers,
    designations,
    adminRoles,
    customAdminRoles,
    allAdminRoleDefinitions,
    auditLogs,
    isSuperAdmin,
    hasPermission,
    addToast,
  } = useApp();

  // Member selector filters (Step 1)
  const [memberSearch, setMemberSearch] = useState('');
  const [committeeFilter, setCommitteeFilter] = useState<'all' | Member['committeeType']>('all');
  const [designationFilter, setDesignationFilter] = useState('all');
  const [eligibilityFilter, setEligibilityFilter] = useState<'approved' | 'eligible' | 'all'>('approved');

  // Add Admin Modal & Assignment form state
  const [showAddAdminModal, setShowAddAdminModal] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [selectedRoleDefId, setSelectedRoleDefId] = useState<string>('role_member_admin');
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>(['role_member_admin']);
  const [selectedPermissions, setSelectedPermissions] = useState<AdminPermissionKey[]>(
    () => resolveRoleDefaultPermissions('member_admin')
  );
  const [assignStatus, setAssignStatus] = useState<'active' | 'suspended'>('active');
  const [startAt, setStartAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [notes, setNotes] = useState('');
  const [showAssignConfirmModal, setShowAssignConfirmModal] = useState(false);
  const [savingAssign, setSavingAssign] = useState(false);
  const [successBanner, setSuccessBanner] = useState('');

  // Custom role modal state
  const [showCustomRoleModal, setShowCustomRoleModal] = useState(false);
  const [editingCustomRole, setEditingCustomRole] = useState<AdminRoleDefinition | null>(null);
  const [customRoleNameBn, setCustomRoleNameBn] = useState('');
  const [customRoleNameEn, setCustomRoleNameEn] = useState('');
  const [customRoleDescBn, setCustomRoleDescBn] = useState('');
  const [customRolePerms, setCustomRolePerms] = useState<AdminPermissionKey[]>(['members.view']);
  const [savingCustomRole, setSavingCustomRole] = useState(false);

  // Managed admin list search & filters
  const [adminSearch, setAdminSearch] = useState('');
  const [adminStatusFilter, setAdminStatusFilter] = useState<
    'all' | 'active' | 'suspended' | 'expired' | 'scheduled'
  >('all');
  const [adminRoleFilter, setAdminRoleFilter] = useState('all');

  // Action Modals on existing assigned admins
  const [viewDetailsTarget, setViewDetailsTarget] = useState<AdminRoleEntry | null>(null);
  const [editRoleTarget, setEditRoleTarget] = useState<AdminRoleEntry | null>(null);
  const [editRoleDefId, setEditRoleDefId] = useState<string>('role_member_admin');
  const [editRoleIds, setEditRoleIds] = useState<string[]>(['role_member_admin']);
  const [editRolePerms, setEditRolePerms] = useState<AdminPermissionKey[]>([]);
  const [editStartAt, setEditStartAt] = useState('');
  const [editExpiresAt, setEditExpiresAt] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const [grantPermsTarget, setGrantPermsTarget] = useState<AdminRoleEntry | null>(null);
  const [grantSelected, setGrantSelected] = useState<AdminPermissionKey[]>([]);

  const [revokePermsTarget, setRevokePermsTarget] = useState<AdminRoleEntry | null>(null);
  const [revokeSelected, setRevokeSelected] = useState<AdminPermissionKey[]>([]);

  const [statusToggleTarget, setStatusToggleTarget] = useState<{
    entry: AdminRoleEntry;
    nextStatus: AdminAssignmentStatus;
  } | null>(null);
  const [revokeRoleTarget, setRevokeRoleTarget] = useState<AdminRoleEntry | null>(null);
  const [processingAction, setProcessingAction] = useState(false);

  // Audit history filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('all');

  const canManageRoles = isSuperAdmin || hasPermission('roles.manage');

  const adminByUid = useMemo(() => {
    const map: Record<string, AdminRoleEntry> = {};
    for (const entry of adminRoles) {
      map[entry.uid] = entry;
    }
    return map;
  }, [adminRoles]);

  const uniqueDesignations = useMemo(() => {
    const set = new Set<string>();
    for (const d of designations) {
      if (d.title) set.add(d.title);
    }
    for (const m of members) {
      if (m.designation) set.add(m.designation);
    }
    return Array.from(set);
  }, [designations, members]);

  const enrichedMembers = useMemo(() => {
    return members.map((m) => {
      const priv = m.uid ? privateMembers[m.uid] : undefined;
      const email = (priv?.email || m.email || '').trim();
      const phone = (priv?.phone || m.phone || '').trim();
      const photo = (priv?.photo && priv.photo.trim()) || m.photo || '';
      const photoUpdatedAt = priv?.photoUpdatedAt || m.photoUpdatedAt || '';
      const eligibility = isEligibleForAdminAssignment(m);
      const existingAdmin = m.uid ? adminByUid[m.uid] : undefined;
      return {
        member: { ...m, email, phone, photo, photoUpdatedAt },
        eligibility,
        existingAdmin,
      };
    });
  }, [members, privateMembers, adminByUid]);

  const filteredMemberChoices = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return enrichedMembers.filter(({ member, eligibility }) => {
      if (eligibilityFilter === 'eligible' && !eligibility.eligible) return false;
      if (eligibilityFilter === 'approved' && member.status !== 'approved') return false;
      if (committeeFilter !== 'all' && member.committeeType !== committeeFilter) return false;
      if (designationFilter !== 'all' && member.designation !== designationFilter) return false;
      if (!q) return true;
      return (
        member.name.toLowerCase().includes(q) ||
        member.memberIdCode.toLowerCase().includes(q) ||
        (member.phone || '').toLowerCase().includes(q) ||
        (member.email || '').toLowerCase().includes(q) ||
        member.designation.toLowerCase().includes(q)
      );
    });
  }, [enrichedMembers, eligibilityFilter, committeeFilter, designationFilter, memberSearch]);

  const selectedMemberRecord = useMemo(
    () => enrichedMembers.find((item) => item.member.id === selectedMemberId) || null,
    [enrichedMembers, selectedMemberId]
  );

  const selectedRoleDefs = useMemo(() => {
    const matched = allAdminRoleDefinitions.filter((r) => selectedRoleIds.includes(r.id));
    if (matched.length > 0) return matched;
    const fallback =
      allAdminRoleDefinitions.find((r) => r.id === selectedRoleDefId) ||
      allAdminRoleDefinitions[0];
    return fallback ? [fallback] : [];
  }, [allAdminRoleDefinitions, selectedRoleIds, selectedRoleDefId]);

  const selectedRoleDef = selectedRoleDefs[0] || allAdminRoleDefinitions[0];

  const combinedDefaultPermissions = useMemo(() => {
    if (selectedRoleDefs.some((r) => r.slug === 'super_admin')) {
      return [...ALL_ADMIN_PERMISSION_KEYS];
    }
    return Array.from(new Set(selectedRoleDefs.flatMap((r) => r.defaultPermissions)));
  }, [selectedRoleDefs]);

  const combinedRoleNameBn = useMemo(
    () => selectedRoleDefs.map((r) => r.nameBn).join(' + ') || selectedRoleDef.nameBn,
    [selectedRoleDefs, selectedRoleDef]
  );

  const handleSelectRoleDef = (roleDef: AdminRoleDefinition) => {
    let nextIds: string[];
    if (roleDef.slug === 'super_admin') {
      nextIds = [roleDef.id];
    } else {
      const withoutSuper = selectedRoleIds.filter((id) => {
        const def = allAdminRoleDefinitions.find((r) => r.id === id);
        return def && def.slug !== 'super_admin';
      });
      if (withoutSuper.includes(roleDef.id)) {
        if (withoutSuper.length === 1) {
          return;
        }
        nextIds = withoutSuper.filter((id) => id !== roleDef.id);
      } else {
        nextIds = [...withoutSuper, roleDef.id];
      }
    }
    setSelectedRoleIds(nextIds);
    setSelectedRoleDefId(nextIds[0] || roleDef.id);
    const nextDefs = allAdminRoleDefinitions.filter((r) => nextIds.includes(r.id));
    if (nextDefs.some((r) => r.slug === 'super_admin')) {
      setSelectedPermissions([...ALL_ADMIN_PERMISSION_KEYS]);
    } else {
      setSelectedPermissions(Array.from(new Set(nextDefs.flatMap((r) => r.defaultPermissions))));
    }
  };

  const handleTogglePermission = (perm: AdminPermissionKey) => {
    if (selectedRoleDefs.some((r) => r.slug === 'super_admin')) return;
    setSelectedPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSelectMember = (item: (typeof enrichedMembers)[number]) => {
    if (!item.eligibility.eligible) {
      addToast({
        type: 'warning',
        title: 'সদস্য নির্বাচনযোগ্য নন',
        message: item.eligibility.reason || 'শুধুমাত্র অনুমোদিত ও সক্রিয় পোর্টাল অ্যাকাউন্টযুক্ত সদস্য নির্বাচন করা যাবে।',
      });
      return;
    }
    setSelectedMemberId(item.member.id);
    setSuccessBanner('');
    if (item.existingAdmin) {
      const existingRefs = item.existingAdmin.assignedRoles || [];
      const matchedIds = existingRefs
        .map((ref) =>
          allAdminRoleDefinitions.find((r) => r.id === ref.roleId || r.slug === ref.roleSlug)?.id
        )
        .filter((id): id is string => Boolean(id));
      const matchedDef =
        allAdminRoleDefinitions.find(
          (r) =>
            (item.existingAdmin?.roleId && r.id === item.existingAdmin.roleId) ||
            r.slug === item.existingAdmin?.adminRole
        ) || allAdminRoleDefinitions[0];
      const nextRoleIds = matchedIds.length > 0 ? matchedIds : [matchedDef.id];
      setSelectedRoleIds(nextRoleIds);
      setSelectedRoleDefId(nextRoleIds[0]);
      const currentPerms = resolveEffectivePermissions({
        entry: { ...item.existingAdmin, status: 'active' },
        customRoles: customAdminRoles,
      });
      setSelectedPermissions(
        currentPerms.length > 0 ? currentPerms : [...matchedDef.defaultPermissions]
      );
      setAssignStatus(item.existingAdmin.status === 'suspended' ? 'suspended' : 'active');
      setStartAt(item.existingAdmin.startAt || '');
      setExpiresAt(item.existingAdmin.expiresAt || '');
      setNotes(item.existingAdmin.notes || '');
    }
  };

  const handleOpenAssignConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberRecord || !selectedMemberRecord.eligibility.eligible || !selectedMemberRecord.member.uid) {
      addToast({
        type: 'error',
        title: 'অনুমোদিত সদস্য নির্বাচন করুন',
        message: 'দায়িত্ব প্রদানের আগে তালিকা থেকে একজন বৈধ ও অনুমোদিত সদস্য নির্বাচন করুন।',
      });
      return;
    }
    if (!selectedMemberRecord.member.email || selectedMemberRecord.member.email.length < 3) {
      addToast({
        type: 'error',
        title: 'সদস্যের নিবন্ধিত ইমেইল পাওয়া যায়নি',
        message: 'প্রশাসনিক দায়িত্বের জন্য সদস্যের নিবন্ধিত ইমেইল অ্যাকাউন্ট থাকা আবশ্যক।',
      });
      return;
    }
    if (startAt && expiresAt && expiresAt < startAt) {
      addToast({
        type: 'error',
        title: 'সময়সীমা সঠিক নয়',
        message: 'মেয়াদোত্তীর্ণের তারিখ শুরুর তারিখের পূর্বে হতে পারবে না।',
      });
      return;
    }
    const adminRoleSlug: AdminRoleType = selectedRoleDef.isSystem
      ? (selectedRoleDef.slug as AdminRoleType)
      : 'custom_admin';
    if (adminRoleSlug !== 'super_admin' && selectedPermissions.length === 0) {
      addToast({
        type: 'error',
        title: 'অন্তত একটি অনুমতি নির্বাচন করুন',
        message: 'প্রশাসনিক দায়িত্বের জন্য কমপক্ষে একটি মডিউল অনুমতি নির্ধারণ করতে হবে।',
      });
      return;
    }
    setShowAssignConfirmModal(true);
  };

  const handleConfirmAssign = async () => {
    if (!selectedMemberRecord || !selectedMemberRecord.member.uid) return;
    const member = selectedMemberRecord.member;
    const targetUid = member.uid!;
    const primaryDef = selectedRoleDefs[0] || selectedRoleDef;
    const isSuperRole = selectedRoleDefs.some((r) => r.slug === 'super_admin');
    const adminRoleSlug: AdminRoleType = isSuperRole
      ? 'super_admin'
      : primaryDef.isSystem
      ? (primaryDef.slug as AdminRoleType)
      : 'custom_admin';
    const { permissions, customGrantedPermissions, revokedPermissions } =
      computePermissionOverrides(
        selectedPermissions,
        combinedDefaultPermissions,
        isSuperRole
      );

    const assignedRoleRefs: AdminAssignedRoleRef[] = selectedRoleDefs.map((r) => ({
      roleId: r.id,
      roleSlug: r.isSystem ? (r.slug as AdminRoleType) : 'custom_admin',
      roleNameBn: r.nameBn,
    }));

    const payload: AdminRoleEntry = {
      uid: targetUid,
      memberId: member.id,
      memberIdCode: member.memberIdCode,
      email: member.email || `${targetUid}@saudas.org`,
      name: member.name,
      phone: member.phone || '',
      photo: member.photo || '',
      designation: member.designation,
      adminRole: adminRoleSlug,
      roleId: primaryDef.id,
      roleNameBn: combinedRoleNameBn,
      assignedRoles: assignedRoleRefs,
      permissions,
      customGrantedPermissions,
      revokedPermissions,
      status: assignStatus,
      startAt: startAt.trim(),
      expiresAt: expiresAt.trim(),
      grantedBy: firebaseUser?.uid,
      grantedByName:
        currentMemberProfile?.name ||
        firebaseUser?.displayName ||
        firebaseUser?.email ||
        'সুপার অ্যাডমিন',
      assignedAt: new Date().toISOString(),
      notes: notes.trim(),
    };

    setSavingAssign(true);
    try {
      await assignAdminRoleDoc(payload);

      await createNotificationDoc({
        recipientUid: targetUid,
        recipientMemberId: member.memberIdCode,
        type: 'admin_role',
        title:
          assignStatus === 'active'
            ? `আপনাকে "${combinedRoleNameBn}" প্রশাসনিক দায়িত্ব প্রদান করা হয়েছে`
            : `আপনার "${combinedRoleNameBn}" দায়িত্ব সাময়িক স্থগিত অবস্থায় নির্ধারিত হয়েছে`,
        message:
          assignStatus === 'active'
            ? `আপনার বর্তমান অ্যাকাউন্ট থেকেই (${toBengaliNumber(permissions.length)}টি অনুমতিসহ) নির্ধারিত অ্যাডমিন প্যানেল সক্রিয় করা হয়েছে।`
            : 'সুপার অ্যাডমিন দায়িত্ব সক্রিয় করলে আপনি অ্যাডমিন প্যানেল ব্যবহার করতে পারবেন।',
        relatedId: targetUid,
        link: assignStatus === 'active' ? '/admin' : '/dashboard',
      });

      await recordAuditLog(
        selectedMemberRecord.existingAdmin ? 'UPDATE_ADMIN_ROLE' : 'ASSIGN_ADMIN_ROLE',
        'admins',
        targetUid,
        selectedMemberRecord.existingAdmin
          ? {
              adminRole: selectedMemberRecord.existingAdmin.adminRole,
              roleNameBn: selectedMemberRecord.existingAdmin.roleNameBn,
              status: selectedMemberRecord.existingAdmin.status || 'active',
              permissionsCount:
                selectedMemberRecord.existingAdmin.permissions?.length || 0,
            }
          : undefined,
        {
          memberIdCode: member.memberIdCode,
          name: member.name,
          adminRole: adminRoleSlug,
          roleNameBn: combinedRoleNameBn,
          assignedRoles: assignedRoleRefs,
          status: assignStatus,
          permissions,
          startAt: startAt.trim(),
          expiresAt: expiresAt.trim(),
        }
      );

      setShowAssignConfirmModal(false);
      setShowAddAdminModal(false);
      setSuccessBanner(EXACT_SUCCESS_TEXT);
      addToast({
        type: 'success',
        title: 'প্রশাসনিক দায়িত্ব প্রদান সম্পন্ন',
        message: EXACT_SUCCESS_TEXT,
      });

      // Reset form cleanly
      setSelectedMemberId('');
      setSelectedRoleIds(['role_member_admin']);
      setSelectedRoleDefId('role_member_admin');
      setSelectedPermissions(resolveRoleDefaultPermissions('member_admin'));
      setStartAt('');
      setExpiresAt('');
      setNotes('');
      setAssignStatus('active');
    } catch (err) {
      addToast({
        type: 'error',
        title: 'প্রশাসনিক দায়িত্ব প্রদান ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : 'পুনরায় চেষ্টা করুন।',
      });
    } finally {
      setSavingAssign(false);
    }
  };

  // Custom role modal helpers
  const openCreateCustomRoleModal = (existing?: AdminRoleDefinition) => {
    if (existing) {
      setEditingCustomRole(existing);
      setCustomRoleNameBn(existing.nameBn);
      setCustomRoleNameEn(existing.nameEn || '');
      setCustomRoleDescBn(existing.descriptionBn);
      setCustomRolePerms([...existing.defaultPermissions]);
    } else {
      setEditingCustomRole(null);
      setCustomRoleNameBn('');
      setCustomRoleNameEn('');
      setCustomRoleDescBn('');
      setCustomRolePerms(['members.view']);
    }
    setShowCustomRoleModal(true);
  };

  const handleSaveCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customRoleNameBn.trim() || customRolePerms.length === 0) {
      addToast({
        type: 'error',
        title: 'তথ্য অসম্পূর্ণ',
        message: 'কাস্টম রোলের বাংলা নাম এবং অন্তত একটি অনুমতি নির্বাচন করুন।',
      });
      return;
    }

    const id = editingCustomRole?.id || `custom_role_${Date.now()}`;
    const slug =
      editingCustomRole?.slug ||
      `custom_${Date.now()}`;
    const roleDef: AdminRoleDefinition = {
      id,
      slug,
      nameBn: customRoleNameBn.trim(),
      nameEn: customRoleNameEn.trim(),
      descriptionBn:
        customRoleDescBn.trim() || `${customRoleNameBn.trim()} এর জন্য কাস্টম প্রশাসনিক দায়িত্ব।`,
      defaultPermissions: customRolePerms,
      isSystem: false,
      isActive: true,
      createdBy: firebaseUser?.uid,
      createdAt: editingCustomRole?.createdAt || new Date().toISOString(),
    };

    setSavingCustomRole(true);
    try {
      await upsertCustomAdminRoleDoc(roleDef);
      await recordAuditLog(
        editingCustomRole ? 'UPDATE_CUSTOM_ADMIN_ROLE' : 'CREATE_CUSTOM_ADMIN_ROLE',
        'admin_roles',
        id,
        editingCustomRole ? { nameBn: editingCustomRole.nameBn, permissions: editingCustomRole.defaultPermissions } : undefined,
        { nameBn: roleDef.nameBn, defaultPermissions: roleDef.defaultPermissions }
      );
      addToast({
        type: 'success',
        title: editingCustomRole ? 'কাস্টম রোল হালনাগাদ হয়েছে' : 'নতুন কাস্টম রোল তৈরি হয়েছে',
      });
      setShowCustomRoleModal(false);
      handleSelectRoleDef(roleDef);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'কাস্টম রোল সংরক্ষণ ব্যর্থ',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setSavingCustomRole(false);
    }
  };

  const handleDeleteCustomRole = async (roleDef: AdminRoleDefinition) => {
    if (roleDef.isSystem) return;
    try {
      await deleteCustomAdminRoleDoc(roleDef.id);
      await recordAuditLog('DELETE_CUSTOM_ADMIN_ROLE', 'admin_roles', roleDef.id, {
        nameBn: roleDef.nameBn,
      });
      if (selectedRoleDefId === roleDef.id) {
        handleSelectRoleDef(allAdminRoleDefinitions[0]);
      }
      addToast({ type: 'info', title: `"${roleDef.nameBn}" কাস্টম রোল অপসারণ করা হয়েছে` });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'রোল মুছে ফেলা যায়নি',
        message: err instanceof Error ? err.message : '',
      });
    }
  };

  // Filtered active/managed admin entries
  const filteredAdminRoles = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return adminRoles.filter((entry) => {
      const statusInfo = getAdminAssignmentStatusLabel(entry);
      if (adminStatusFilter !== 'all' && statusInfo.code !== adminStatusFilter) return false;
      if (adminRoleFilter !== 'all') {
        const matchRole =
          entry.roleId === adminRoleFilter ||
          entry.adminRole === adminRoleFilter ||
          entry.assignedRoles?.some(
            (r) => r.roleId === adminRoleFilter || r.roleSlug === adminRoleFilter
          );
        if (!matchRole) return false;
      }
      if (!q) return true;
      const roleLabel = getAdminRoleDisplayList(entry).join(' ').toLowerCase();
      return (
        (entry.name || '').toLowerCase().includes(q) ||
        (entry.memberIdCode || '').toLowerCase().includes(q) ||
        entry.email.toLowerCase().includes(q) ||
        roleLabel.includes(q)
      );
    });
  }, [adminRoles, adminSearch, adminStatusFilter, adminRoleFilter]);

  // Helper to resolve member record for existing admin entry
  const findMemberForAdmin = (entry: AdminRoleEntry): Member | undefined =>
    members.find((m) => (entry.memberId && m.id === entry.memberId) || (m.uid && m.uid === entry.uid));

  const isProtectedSelfOrBootstrap = (entry: AdminRoleEntry): boolean =>
    entry.uid === firebaseUser?.uid ||
    entry.email.toLowerCase() === BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase();

  // Open Edit Role modal
  const openEditRoleModal = (entry: AdminRoleEntry) => {
    const matchedDef =
      allAdminRoleDefinitions.find(
        (r) => (entry.roleId && r.id === entry.roleId) || r.slug === entry.adminRole
      ) || allAdminRoleDefinitions[0];
    const existingIds = (entry.assignedRoles || [])
      .map((ref) =>
        allAdminRoleDefinitions.find((r) => r.id === ref.roleId || r.slug === ref.roleSlug)?.id
      )
      .filter((id): id is string => Boolean(id));
    const initIds = existingIds.length > 0 ? existingIds : [matchedDef.id];
    setEditRoleTarget(entry);
    setEditRoleIds(initIds);
    setEditRoleDefId(initIds[0]);
    const currentPerms = resolveEffectivePermissions({
      entry: { ...entry, status: 'active' },
      customRoles: customAdminRoles,
    });
    setEditRolePerms(currentPerms.length > 0 ? currentPerms : [...matchedDef.defaultPermissions]);
    setEditStartAt(entry.startAt || '');
    setEditExpiresAt(entry.expiresAt || '');
    setEditNotes(entry.notes || '');
  };

  const handleSaveEditRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRoleTarget) return;
    if (editStartAt && editExpiresAt && editExpiresAt < editStartAt) {
      addToast({
        type: 'error',
        title: 'সময়সীমা সঠিক নয়',
        message: 'মেয়াদোত্তীর্ণের তারিখ শুরুর তারিখের পূর্বে হতে পারবে না।',
      });
      return;
    }

    const chosenDefs = allAdminRoleDefinitions.filter((r) => editRoleIds.includes(r.id));
    const effectiveDefs =
      chosenDefs.length > 0
        ? chosenDefs
        : [allAdminRoleDefinitions.find((r) => r.id === editRoleDefId) || allAdminRoleDefinitions[0]];
    const chosenDef = effectiveDefs[0];
    const isSuper = effectiveDefs.some((d) => d.slug === 'super_admin');
    const adminRoleSlug: AdminRoleType = isSuper
      ? 'super_admin'
      : chosenDef.isSystem
      ? (chosenDef.slug as AdminRoleType)
      : 'custom_admin';
    const combinedDefaults = isSuper
      ? [...ALL_ADMIN_PERMISSION_KEYS]
      : Array.from(new Set(effectiveDefs.flatMap((d) => d.defaultPermissions)));
    const combinedEditRoleNameBn = effectiveDefs.map((d) => d.nameBn).join(' + ');
    const assignedRoleRefs: AdminAssignedRoleRef[] = effectiveDefs.map((d) => ({
      roleId: d.id,
      roleSlug: d.isSystem ? (d.slug as AdminRoleType) : 'custom_admin',
      roleNameBn: d.nameBn,
    }));

    const { permissions, customGrantedPermissions, revokedPermissions } =
      computePermissionOverrides(
        editRolePerms,
        combinedDefaults,
        isSuper
      );

    setProcessingAction(true);
    try {
      const updatedEntry: AdminRoleEntry = {
        ...editRoleTarget,
        adminRole: adminRoleSlug,
        roleId: chosenDef.id,
        roleNameBn: combinedEditRoleNameBn,
        assignedRoles: assignedRoleRefs,
        permissions,
        customGrantedPermissions,
        revokedPermissions,
        startAt: editStartAt.trim(),
        expiresAt: editExpiresAt.trim(),
        notes: editNotes.trim(),
        grantedBy: firebaseUser?.uid,
        grantedByName:
          currentMemberProfile?.name || firebaseUser?.displayName || firebaseUser?.email || 'সুপার অ্যাডমিন',
      };
      await assignAdminRoleDoc(updatedEntry);
      await createNotificationDoc({
        recipientUid: editRoleTarget.uid,
        recipientMemberId: editRoleTarget.memberIdCode || '',
        type: 'admin_role',
        title: 'আপনার প্রশাসনিক দায়িত্ব হালনাগাদ করা হয়েছে',
        message: `নতুন নির্ধারিত দায়িত্ব: ${combinedEditRoleNameBn} (${toBengaliNumber(permissions.length)}টি অনুমতি)।`,
        relatedId: editRoleTarget.uid,
        link: '/admin',
      });
      await recordAuditLog(
        'UPDATE_ADMIN_ROLE',
        'admins',
        editRoleTarget.uid,
        {
          adminRole: editRoleTarget.adminRole,
          roleNameBn: editRoleTarget.roleNameBn,
          permissions: editRoleTarget.permissions,
        },
        {
          adminRole: adminRoleSlug,
          roleNameBn: combinedEditRoleNameBn,
          assignedRoles: assignedRoleRefs,
          permissions,
          startAt: editStartAt.trim(),
          expiresAt: editExpiresAt.trim(),
        }
      );
      addToast({ type: 'success', title: 'অ্যাডমিন দায়িত্ব ও অনুমতি হালনাগাদ হয়েছে' });
      setEditRoleTarget(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'হালনাগাদ ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setProcessingAction(false);
    }
  };

  // Quick Grant Extra Permissions
  const openGrantPermsModal = (entry: AdminRoleEntry) => {
    setGrantPermsTarget(entry);
    setGrantSelected([]);
  };

  const handleConfirmGrantPerms = async () => {
    if (!grantPermsTarget || grantSelected.length === 0) return;
    const baseRoleDef = allAdminRoleDefinitions.find(
      (r) =>
        (grantPermsTarget.roleId && r.id === grantPermsTarget.roleId) ||
        r.slug === grantPermsTarget.adminRole
    );
    const existingEffective = resolveEffectivePermissions({
      entry: { ...grantPermsTarget, status: 'active' },
      customRoles: customAdminRoles,
    });
    const merged = Array.from(new Set([...existingEffective, ...grantSelected]));
    const { permissions, customGrantedPermissions, revokedPermissions } =
      computePermissionOverrides(
        merged,
        baseRoleDef?.defaultPermissions || [],
        grantPermsTarget.adminRole === 'super_admin'
      );

    setProcessingAction(true);
    try {
      await assignAdminRoleDoc({
        ...grantPermsTarget,
        permissions,
        customGrantedPermissions,
        revokedPermissions,
      });
      await createNotificationDoc({
        recipientUid: grantPermsTarget.uid,
        recipientMemberId: grantPermsTarget.memberIdCode || '',
        type: 'admin_role',
        title: 'আপনার অ্যাডমিন অ্যাকাউন্টে অতিরিক্ত অনুমতি যুক্ত হয়েছে',
        message: grantSelected.map((p) => getPermissionLabelBn(p)).join(', '),
        relatedId: grantPermsTarget.uid,
        link: '/admin',
      });
      await recordAuditLog(
        'GRANT_ADMIN_PERMISSION',
        'admins',
        grantPermsTarget.uid,
        { permissions: existingEffective },
        { granted: grantSelected, permissions }
      );
      addToast({ type: 'success', title: 'অতিরিক্ত অনুমতি প্রদান সম্পন্ন হয়েছে' });
      setGrantPermsTarget(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'অনুমতি প্রদান ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setProcessingAction(false);
    }
  };

  // Quick Revoke Specific Permissions
  const openRevokePermsModal = (entry: AdminRoleEntry) => {
    setRevokePermsTarget(entry);
    setRevokeSelected([]);
  };

  const handleConfirmRevokePerms = async () => {
    if (!revokePermsTarget || revokeSelected.length === 0) return;
    const baseRoleDef = allAdminRoleDefinitions.find(
      (r) =>
        (revokePermsTarget.roleId && r.id === revokePermsTarget.roleId) ||
        r.slug === revokePermsTarget.adminRole
    );
    const existingEffective = resolveEffectivePermissions({
      entry: { ...revokePermsTarget, status: 'active' },
      customRoles: customAdminRoles,
    });
    const revokeSet = new Set(revokeSelected);
    const remaining = existingEffective.filter((p) => !revokeSet.has(p));
    if (remaining.length === 0) {
      addToast({
        type: 'warning',
        title: 'সকল অনুমতি অপসারণ করা যাবে না',
        message: 'সম্পূর্ণ অ্যাডমিন দায়িত্ব বাতিল করতে "দায়িত্ব সম্পূর্ণ বাতিল করুন" ব্যবহার করুন।',
      });
      return;
    }

    const { permissions, customGrantedPermissions, revokedPermissions } =
      computePermissionOverrides(
        remaining,
        baseRoleDef?.defaultPermissions || [],
        revokePermsTarget.adminRole === 'super_admin'
      );

    setProcessingAction(true);
    try {
      await assignAdminRoleDoc({
        ...revokePermsTarget,
        permissions,
        customGrantedPermissions,
        revokedPermissions,
      });
      await createNotificationDoc({
        recipientUid: revokePermsTarget.uid,
        recipientMemberId: revokePermsTarget.memberIdCode || '',
        type: 'admin_role',
        title: 'আপনার অ্যাডমিন অনুমতি আংশিক সংশোধন করা হয়েছে',
        message: `অপসারিত অনুমতি: ${revokeSelected.map((p) => getPermissionLabelBn(p)).join(', ')}`,
        relatedId: revokePermsTarget.uid,
        link: '/admin',
      });
      await recordAuditLog(
        'REVOKE_ADMIN_PERMISSION',
        'admins',
        revokePermsTarget.uid,
        { permissions: existingEffective },
        { revoked: revokeSelected, permissions }
      );
      addToast({ type: 'info', title: 'নির্বাচিত অনুমতিসমূহ বাতিল করা হয়েছে' });
      setRevokePermsTarget(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'অনুমতি বাতিল ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setProcessingAction(false);
    }
  };

  // Suspend or Reactivate Admin Role
  const handleConfirmStatusToggle = async () => {
    if (!statusToggleTarget) return;
    const { entry, nextStatus } = statusToggleTarget;
    setProcessingAction(true);
    try {
      await updateAdminAssignmentStatusDoc(entry.uid, nextStatus, entry.adminRole);
      await createNotificationDoc({
        recipientUid: entry.uid,
        recipientMemberId: entry.memberIdCode || '',
        type: 'admin_role',
        title:
          nextStatus === 'suspended'
            ? 'আপনার প্রশাসনিক দায়িত্ব সাময়িক স্থগিত করা হয়েছে'
            : 'আপনার প্রশাসনিক দায়িত্ব পুনরায় সক্রিয় হয়েছে',
        message:
          nextStatus === 'suspended'
            ? 'আপনার সাধারণ অনুমোদিত সদস্যপদ, প্রোফাইল ও ডিজিটাল আইডি কার্ড সচল থাকবে।'
            : 'আপনি এখন থেকে পুনরায় নির্ধারিত অ্যাডমিন প্যানেল ব্যবহার করতে পারবেন।',
        relatedId: entry.uid,
        link: nextStatus === 'active' ? '/admin' : '/dashboard',
      });
      await recordAuditLog(
        nextStatus === 'suspended' ? 'SUSPEND_ADMIN_ROLE' : 'ACTIVATE_ADMIN_ROLE',
        'admins',
        entry.uid,
        { status: entry.status || 'active', roleNameBn: entry.roleNameBn },
        { status: nextStatus, memberIdCode: entry.memberIdCode }
      );
      addToast({
        type: nextStatus === 'suspended' ? 'warning' : 'success',
        title:
          nextStatus === 'suspended'
            ? 'প্রশাসনিক দায়িত্ব সাময়িক স্থগিত করা হয়েছে'
            : 'প্রশাসনিক দায়িত্ব পুনরায় সক্রিয় হয়েছে',
      });
      setStatusToggleTarget(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'অবস্থা পরিবর্তন ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setProcessingAction(false);
    }
  };

  // Full Admin Role Revocation (Preserving Approved Member Account)
  const handleConfirmFullRevoke = async () => {
    if (!revokeRoleTarget) return;
    const target = revokeRoleTarget;
    setProcessingAction(true);
    try {
      await revokeAdminRoleDoc(target.uid);
      await createNotificationDoc({
        recipientUid: target.uid,
        recipientMemberId: target.memberIdCode || '',
        type: 'admin_role',
        title: 'আপনার প্রশাসনিক দায়িত্ব প্রত্যাহার করা হয়েছে',
        message: 'আপনার সাধারণ অনুমোদিত সদস্য অ্যাকাউন্ট, প্রোফাইল ও ডিজিটাল আইডি কার্ড যথারীতি বহাল রয়েছে।',
        relatedId: target.uid,
        link: '/dashboard',
      });
      await recordAuditLog(
        'REVOKE_ADMIN_ROLE',
        'admins',
        target.uid,
        {
          email: target.email,
          name: target.name,
          memberIdCode: target.memberIdCode,
          adminRole: target.adminRole,
          roleNameBn: target.roleNameBn,
        },
        { memberStatusPreserved: 'approved', adminAccessRemoved: true }
      );
      addToast({
        type: 'info',
        title: 'অ্যাডমিন দায়িত্ব সম্পূর্ণ বাতিল হয়েছে',
        message: 'সদস্যের সাধারণ অনুমোদিত সদস্যপদ ও প্রোফাইল অক্ষুণ্ণ রয়েছে।',
      });
      setRevokeRoleTarget(null);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'দায়িত্ব বাতিল ব্যর্থ হয়েছে',
        message: err instanceof Error ? err.message : '',
      });
    } finally {
      setProcessingAction(false);
    }
  };

  // Role & Permission Audit Logs
  const roleAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs
      .filter(
        (log) =>
          log.affectedCollection === 'admins' ||
          log.affectedCollection === 'admin_roles' ||
          log.actionType.includes('ADMIN_ROLE') ||
          log.actionType.includes('PERMISSION')
      )
      .filter((log) => {
        if (auditActionFilter !== 'all' && log.actionType !== auditActionFilter) return false;
        if (!q) return true;
        return (
          log.actionType.toLowerCase().includes(q) ||
          log.adminEmail.toLowerCase().includes(q) ||
          log.affectedRecordId.toLowerCase().includes(q) ||
          (log.newValue || '').toLowerCase().includes(q) ||
          (log.previousValue || '').toLowerCase().includes(q)
        );
      });
  }, [auditLogs, auditSearch, auditActionFilter]);

  if (!canManageRoles) {
    return (
      <div className="bg-white border border-red-200 rounded-2xl p-8 text-center space-y-3">
        <ShieldAlert className="w-9 h-9 text-red-600 mx-auto" />
        <h1 className="text-lg font-bold text-slate-900">শুধুমাত্র সুপার অ্যাডমিনের জন্য সংরক্ষিত</h1>
        <p className="text-xs sm:text-sm text-slate-600">
          সদস্যদের প্রশাসনিক দায়িত্ব প্রদান, পরিবর্তন, স্থগিত ও বাতিল করার ক্ষমতা শুধুমাত্র সুপার অ্যাডমিন এবং অনুমোদিত রোল পরিচালনাকারীর।
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            অ্যাডমিন রোল ও অনুমতি ব্যবস্থাপনা
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            বিদ্যমান অনুমোদিত সদস্যদের মধ্য থেকে প্রশাসনিক দায়িত্ব প্রদান, পরিবর্তন, স্থগিত ও নিয়ন্ত্রণ করুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openCreateCustomRoleModal()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer transition"
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>কাস্টম রোল তৈরি করুন</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddAdminModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold cursor-pointer transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>নতুন অ্যাডমিন যোগ করুন</span>
          </button>
        </div>
      </div>

      {/* Prominent Success Feedback Banner */}
      {successBanner && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 flex items-start justify-between gap-3 text-emerald-950"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-bold">দায়িত্ব সফলভাবে সক্রিয় হয়েছে</p>
              <p className="text-xs sm:text-sm leading-relaxed">{successBanner}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner('')}
            className="p-1 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            aria-label="বার্তা বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* MODAL: Add New Admin & Assign Role */}
      {showAddAdminModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-2 sm:p-4">
          <form
            onSubmit={handleOpenAssignConfirm}
            className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200"
          >
            <div className="shrink-0 px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-white">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-emerald-700" />
                  <span>নতুন অ্যাডমিন যোগ করুন</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  অনুমোদিত সদস্য নির্বাচন করে রিয়েল-টাইমে অ্যাডমিন দায়িত্ব সক্রিয় করুন।
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 tabular-nums">
                  <Users className="w-3.5 h-3.5 text-emerald-700" />
                  নির্বাচনযোগ্য: {toBengaliNumber(enrichedMembers.filter((item) => item.eligibility.eligible).length)} জন
                </span>
                <button
                  type="button"
                  onClick={() => setShowAddAdminModal(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-7">

        {/* STEP 1: Searchable & Filterable Approved Member Selection */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center">
                ১
              </span>
              <span>অনুমোদিত সদস্য নির্বাচন করুন</span>
            </h3>
            {selectedMemberRecord && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                <UserCheck className="w-3.5 h-3.5" />
                নির্বাচিত: {selectedMemberRecord.member.name} ({selectedMemberRecord.member.memberIdCode})
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                aria-label="সদস্য খুঁজুন"
                placeholder="নাম, সদস্য আইডি (SAUDAS-...), মোবাইল বা ইমেইল দিয়ে খুঁজুন..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <select
              value={committeeFilter}
              onChange={(e) => setCommitteeFilter(e.target.value as typeof committeeFilter)}
              aria-label="কমিটি ফিল্টার"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="all">সকল কমিটি</option>
              <option value="executive">কার্যনির্বাহী কমিটি</option>
              <option value="general">সাধারণ পরিষদ</option>
              <option value="advisory">উপদেষ্টা পরিষদ</option>
            </select>

            <select
              value={designationFilter}
              onChange={(e) => setDesignationFilter(e.target.value)}
              aria-label="পদবি ফিল্টার"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="all">সকল পদবি</option>
              {uniqueDesignations.map((desig) => (
                <option key={desig} value={desig}>
                  {desig}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              {[
                { key: 'approved', label: 'অনুমোদিত সদস্য' },
                { key: 'eligible', label: 'পোর্টাল অ্যাকাউন্টযুক্ত (নির্বাচনযোগ্য)' },
                { key: 'all', label: 'সকল সদস্য (অপেক্ষমাণ/স্থগিতসহ)' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setEligibilityFilter(tab.key as typeof eligibilityFilter)}
                  className={`px-3 py-1 rounded-lg font-bold cursor-pointer transition ${
                    eligibilityFilter === tab.key
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-slate-500">
              প্রদর্শিত সদস্য: {toBengaliNumber(filteredMemberChoices.length)} জন
            </span>
          </div>

          {/* Selectable Member Cards Grid */}
          <div className="max-h-96 overflow-y-auto border border-slate-200 rounded-2xl p-3 bg-slate-50/70 grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredMemberChoices.length === 0 ? (
              <div className="col-span-full py-8 text-center text-xs sm:text-sm text-slate-500">
                আপনার অনুসন্ধান বা ফিল্টার অনুযায়ী কোনো সদস্য পাওয়া যায়নি।
              </div>
            ) : (
              filteredMemberChoices.map(({ member, eligibility, existingAdmin }) => {
                const isSelected = selectedMemberId === member.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => handleSelectMember({ member, eligibility, existingAdmin })}
                    aria-pressed={isSelected}
                    className={`w-full text-left rounded-2xl p-3.5 border transition flex items-start gap-3 ${
                      isSelected
                        ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/30 cursor-pointer'
                        : eligibility.eligible
                        ? 'bg-white border-slate-200 hover:border-emerald-400 cursor-pointer'
                        : 'bg-slate-100/80 border-slate-200 opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <MemberAvatar
                      src={member.photo}
                      name={member.name}
                      version={member.photoUpdatedAt}
                      className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0 bg-white"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <p className="text-sm font-bold text-slate-900 truncate">{member.name}</p>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            eligibility.eligible
                              ? 'bg-emerald-100 text-emerald-800'
                              : member.status === 'approved'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {eligibility.eligible
                            ? 'নির্বাচনযোগ্য ✓'
                            : member.status === 'approved'
                            ? 'পোর্টাল অ্যাকাউন্ট নেই'
                            : getStatusLabelBn(member.status)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600">
                        <span className="font-mono font-bold text-emerald-800">
                          {member.memberIdCode}
                        </span>
                        <span>• {member.designation}</span>
                        <span>• {getCommitteeLabelBn(member.committeeType)}</span>
                      </div>

                      <div className="text-[11px] text-slate-500 space-y-0.5">
                        <p className="truncate">
                          ইমেইল:{' '}
                          <span className="font-mono text-slate-700">
                            {member.email || 'ইমেইল সংযুক্ত নয়'}
                          </span>
                        </p>
                        <p>
                          মোবাইল:{' '}
                          <span className="font-mono text-slate-700">
                            {member.phone ? toBengaliNumber(member.phone) : 'নম্বর নেই'}
                          </span>
                        </p>
                      </div>

                      {existingAdmin && (
                        <p className="text-[10px] font-bold text-blue-800 bg-blue-50 border border-blue-200 rounded px-2 py-0.5 inline-block">
                          বর্তমান দায়িত্ব: {existingAdmin.roleNameBn || getRoleLabelBn(existingAdmin.adminRole)}
                        </p>
                      )}

                      {!eligibility.eligible && eligibility.reason && (
                        <p className="text-[10px] text-red-700 leading-snug pt-0.5">
                          {eligibility.reason}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {selectedMemberRecord?.existingAdmin && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-blue-700 shrink-0" />
              <span>
                এই সদস্যের ইতিমধ্যে <strong>"{getAdminRoleDisplayList(selectedMemberRecord.existingAdmin).join(' + ')}"</strong> দায়িত্ব নির্ধারিত রয়েছে। নতুন তথ্য জমা দিলে পূর্বের দায়িত্বটি হালনাগাদ হবে।
              </span>
            </div>
          )}

          {enrichedMembers.some((item) => item.member.status === 'approved' && !item.eligibility.hasLinkedAccount) && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                যেসব অনুমোদিত সদস্যের পোর্টাল অ্যাকাউন্ট (UID) এখনো সংযুক্ত নয়, তাদের প্রোফাইলে লগইন অ্যাকাউন্ট সংযুক্ত করলে এখানে নির্বাচনযোগ্য হবে।
              </span>
              <Link
                to="/admin/members"
                className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-950 font-bold hover:bg-amber-100 transition shrink-0"
              >
                সদস্য ব্যবস্থাপনায় অ্যাকাউন্ট লিংক করুন →
              </Link>
            </div>
          )}
        </section>

        {/* STEP 2: Predefined 10 Roles + Custom Roles Multi-Selector */}
        <section className="space-y-3 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center">
                  ২
                </span>
                <span>প্রশাসনিক দায়িত্ব / রোল নির্বাচন করুন (একাধিক নির্বাচনযোগ্য)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                সদস্যকে এক বা একাধিক প্রশাসনিক রোল একত্রে প্রদান করা যাবে। নির্বাচিত রোলসমূহের সকল ডিফল্ট অনুমতি স্বয়ংক্রিয়ভাবে একীভূত হবে।
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCreateCustomRoleModal()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-700" />
              <span>নতুন কাস্টম রোল</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {allAdminRoleDefinitions.map((roleDef) => {
              const active = selectedRoleIds.includes(roleDef.id);
              return (
                <div
                  key={roleDef.id}
                  className={`rounded-2xl border p-3.5 transition flex flex-col justify-between gap-2 ${
                    active
                      ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/25'
                      : 'bg-white border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectRoleDef(roleDef)}
                    className="text-left space-y-1 cursor-pointer w-full"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        {active && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
                        <span>{roleDef.nameBn}</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          roleDef.isSystem
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {roleDef.isSystem ? 'সিস্টেম রোল' : 'কাস্টম রোল'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-snug">{roleDef.descriptionBn}</p>
                    <p className="text-[11px] font-bold text-emerald-800 pt-1">
                      ডিফল্ট অনুমতি: {toBengaliNumber(roleDef.defaultPermissions.length)}টি
                    </p>
                  </button>

                  {!roleDef.isSystem && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => openCreateCustomRoleModal(roleDef)}
                        className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        সম্পাদনা
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCustomRole(roleDef)}
                        className="text-[11px] font-bold text-red-600 hover:underline cursor-pointer"
                      >
                        মুছুন
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* STEP 3: Granular Module Permission Customization */}
        <section className="space-y-3 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center">
                  ৩
                </span>
                <span>মডিউল-ভিত্তিক অনুমতি কাস্টমাইজ করুন</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                নির্বাচিত রোলসমূহ: <strong>{combinedRoleNameBn}</strong> • মোট সক্রিয় অনুমতি:{' '}
                <strong className="text-emerald-800">
                  {toBengaliNumber(selectedPermissions.length)}টি
                </strong>
              </p>
            </div>

            {!selectedRoleDefs.some((r) => r.slug === 'super_admin') && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedPermissions([...combinedDefaultPermissions])}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>রোলের ডিফল্ট রিসেট</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPermissions([...ALL_ADMIN_PERMISSION_KEYS])}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-800 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>সকল অনুমতি দিন</span>
                </button>
              </div>
            )}
          </div>

          {selectedRoleDefs.some((r) => r.slug === 'super_admin') ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs text-emerald-900">
              সুপার অ্যাডমিন রোলে সংস্থার সকল ({toBengaliNumber(ALL_ADMIN_PERMISSION_KEYS.length)}টি) অনুমতি স্বয়ংক্রিয়ভাবে অন্তর্ভুক্ত থাকে।
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {PERMISSION_MODULES.map((mod) => {
                const modPerms = ADMIN_PERMISSIONS_CATALOG.filter((p) => p.moduleBn === mod);
                return (
                  <div
                    key={mod}
                    className="border border-slate-200 rounded-2xl p-4 bg-slate-50/50 space-y-2.5"
                  >
                    <h4 className="text-xs font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                      {mod}
                    </h4>
                    <div className="space-y-2">
                      {modPerms.map((perm) => {
                        const checked = selectedPermissions.includes(perm.key);
                        const isDefault = combinedDefaultPermissions.includes(perm.key);
                        return (
                          <label
                            key={perm.key}
                            className="flex items-start gap-2.5 cursor-pointer text-xs p-1.5 rounded-xl hover:bg-white transition"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleTogglePermission(perm.key)}
                              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-slate-900">{perm.labelBn}</span>
                                {checked && !isDefault && (
                                  <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                                    অতিরিক্ত
                                  </span>
                                )}
                                {!checked && isDefault && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                    অপসারিত
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 leading-snug">
                                {perm.descriptionBn}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* STEP 4 & STEP 5: Status & Optional Schedule / Notes */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
          <section className="space-y-3">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center">
                ৪
              </span>
              <span>দায়িত্বের অবস্থা নির্ধারণ করুন</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAssignStatus('active')}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                  assignStatus === 'active'
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <p className="text-xs font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>সক্রিয় (তাৎক্ষণিক কার্যকর)</span>
                </p>
                <p className="text-[11px] text-slate-600 mt-1">
                  সংরক্ষণের সাথে সাথেই সদস্য লগআউট ছাড়াই অ্যাডমিন প্যানেল ব্যবহার করতে পারবেন।
                </p>
              </button>

              <button
                type="button"
                onClick={() => setAssignStatus('suspended')}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                  assignStatus === 'suspended'
                    ? 'bg-amber-50 border-amber-500 text-amber-950'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <p className="text-xs font-bold flex items-center gap-1.5">
                  <PauseCircle className="w-4 h-4 text-amber-700" />
                  <span>সাময়িক স্থগিত</span>
                </p>
                <p className="text-[11px] text-slate-600 mt-1">
                  দায়িত্বটি সংরক্ষিত থাকবে কিন্তু সক্রিয় না করা পর্যন্ত অ্যাডমিন সুবিধা বন্ধ থাকবে।
                </p>
              </button>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center">
                ৫
              </span>
              <span>ঐচ্ছিক সময়সীমা ও প্রশাসনিক নোট</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  শুরুর তারিখ (ঐচ্ছিক)
                </label>
                <input
                  type="date"
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  মেয়াদোত্তীর্ণের তারিখ (ঐচ্ছিক)
                </label>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                প্রশাসনিক নোট (ঐচ্ছিক)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="উদা: বার্ষিক সাধারণ সভার সিদ্ধান্ত অনুযায়ী ৬ মাসের জন্য নির্ধারিত"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </section>
        </div>

        {/* STEP 6: Review Summary */}
        <section className="pt-4 border-t border-slate-100 space-y-3">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {selectedMemberRecord ? (
              <div className="flex items-center gap-3.5 min-w-0">
                <MemberAvatar
                  src={selectedMemberRecord.member.photo}
                  name={selectedMemberRecord.member.name}
                  version={selectedMemberRecord.member.photoUpdatedAt}
                  className="w-12 h-12 rounded-xl object-cover border-2 border-emerald-600 shrink-0 bg-white"
                />
                <div className="min-w-0 space-y-0.5 text-xs">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {selectedMemberRecord.member.name}{' '}
                    <span className="font-mono text-emerald-800">
                      ({selectedMemberRecord.member.memberIdCode})
                    </span>
                  </p>
                  <p className="text-slate-600 truncate">
                    দায়িত্ব: <strong className="text-slate-900">{combinedRoleNameBn}</strong> • অনুমতি:{' '}
                    <strong className="tabular-nums">{toBengaliNumber(selectedPermissions.length)}টি</strong> •{' '}
                    <strong>{assignStatus === 'active' ? 'সক্রিয়' : 'সাময়িক স্থগিত'}</strong>
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-slate-500">
                উপরের তালিকা থেকে একজন অনুমোদিত সদস্য ও প্রশাসনিক রোল নির্বাচন করুন।
              </p>
            )}
          </div>
        </section>
            </div>

            <div className="shrink-0 px-5 py-4 border-t border-slate-100 bg-white flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowAddAdminModal(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={!selectedMemberRecord || savingAssign}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold cursor-pointer transition"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>অ্যাডমিন হিসেবে নিয়োগ দিন</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Managed Admin Responsibility List */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              দায়িত্বপ্রাপ্ত অ্যাডমিন তালিকা ও ব্যবস্থাপনা ({toBengaliNumber(adminRoles.length)})
            </h2>
            <p className="text-xs text-slate-500">
              সক্রিয়, সাময়িক স্থগিত বা মেয়াদোত্তীর্ণ অ্যাডমিন দায়িত্বসমূহ দেখুন এবং রিয়েল-টাইমে নিয়ন্ত্রণ করুন।
            </p>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={adminSearch}
              onChange={(e) => setAdminSearch(e.target.value)}
              placeholder="নাম, সদস্য আইডি, ইমেইল বা রোল খুঁজুন..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <select
            value={adminStatusFilter}
            onChange={(e) => setAdminStatusFilter(e.target.value as typeof adminStatusFilter)}
            aria-label="অ্যাডমিন অবস্থা ফিল্টার"
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="all">সকল অবস্থা</option>
            <option value="active">সক্রিয়</option>
            <option value="suspended">সাময়িক স্থগিত</option>
            <option value="scheduled">নির্ধারিত (আসন্ন)</option>
            <option value="expired">মেয়াদোত্তীর্ণ</option>
          </select>

          <select
            value={adminRoleFilter}
            onChange={(e) => setAdminRoleFilter(e.target.value)}
            aria-label="রোল ফিল্টার"
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="all">সকল রোল</option>
            {allAdminRoleDefinitions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nameBn}
              </option>
            ))}
          </select>
        </div>

        {/* Clean Admin List: Desktop Table & Mobile Cards */}
        {filteredAdminRoles.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            কোনো দায়িত্বপ্রাপ্ত অ্যাডমিন রেকর্ড পাওয়া যায়নি।
          </div>
        ) : (
          <>
            {/* Desktop Clean Table */}
            <div className="hidden md:block bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <th className="py-3.5 px-4 font-bold">অ্যাডমিন সদস্য</th>
                    <th className="py-3.5 px-4 font-bold">অ্যাডমিন রোল ও সারসংক্ষেপ</th>
                    <th className="py-3.5 px-4 font-bold">অবস্থা</th>
                    <th className="py-3.5 px-4 font-bold text-right">ব্যবস্থাপনা</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAdminRoles.map((entry) => {
                    const linkedMember = findMemberForAdmin(entry);
                    const priv = linkedMember?.uid ? privateMembers[linkedMember.uid] : undefined;
                    const photo =
                      (entry.photo && entry.photo.trim()) ||
                      (priv?.photo && priv.photo.trim()) ||
                      linkedMember?.photo ||
                      '';
                    const statusInfo = getAdminAssignmentStatusLabel(entry);
                    const roleBadges = getAdminRoleDisplayList(entry);
                    const shortSummary = getAdminRoleShortSummary(entry, allAdminRoleDefinitions);
                    const protectedEntry = isProtectedSelfOrBootstrap(entry);

                    return (
                      <tr key={entry.uid} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <MemberAvatar
                              src={photo}
                              name={entry.name || linkedMember?.name || 'অ্যাডমিন'}
                              version={linkedMember?.photoUpdatedAt}
                              className="w-11 h-11 rounded-xl object-cover border border-slate-200 bg-slate-100 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 truncate">
                                {entry.name || linkedMember?.name || 'প্রশাসক'}
                              </p>
                              <div className="flex items-center gap-2 text-xs text-slate-500">
                                {(entry.memberIdCode || linkedMember?.memberIdCode) && (
                                  <span className="font-mono font-semibold text-emerald-800">
                                    {entry.memberIdCode || linkedMember?.memberIdCode}
                                  </span>
                                )}
                                {(entry.designation || linkedMember?.designation) && (
                                  <span className="truncate">
                                    • {entry.designation || linkedMember?.designation}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 max-w-sm">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            {roleBadges.map((badgeLabel) => (
                              <span
                                key={badgeLabel}
                                className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold"
                              >
                                {badgeLabel}
                              </span>
                            ))}
                          </div>
                          <p className="text-xs text-slate-500 line-clamp-1">{shortSummary}</p>
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-bold ${
                              statusInfo.code === 'active'
                                ? 'bg-emerald-100 text-emerald-800'
                                : statusInfo.code === 'suspended'
                                ? 'bg-amber-100 text-amber-800'
                                : statusInfo.code === 'scheduled'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {statusInfo.labelBn}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewDetailsTarget(entry)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-700" />
                              <span>বিস্তারিত দেখুন</span>
                            </button>

                            {!protectedEntry ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditRoleModal(entry)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>দায়িত্ব পরিবর্তন</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setStatusToggleTarget({
                                      entry,
                                      nextStatus: entry.status === 'suspended' ? 'active' : 'suspended',
                                    })
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                    entry.status === 'suspended'
                                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                      : 'border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900'
                                  }`}
                                >
                                  {entry.status === 'suspended' ? (
                                    <>
                                      <PlayCircle className="w-3.5 h-3.5" />
                                      <span>সক্রিয়</span>
                                    </>
                                  ) : (
                                    <>
                                      <PauseCircle className="w-3.5 h-3.5" />
                                      <span>স্থগিত</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setRevokeRoleTarget(entry)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>অ্যাডমিন বাতিল</span>
                                </button>
                              </>
                            ) : (
                              <span className="text-[11px] font-semibold text-slate-400 px-2">
                                মূল সুরক্ষিত অ্যাকাউন্ট
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Clean Card List */}
            <div className="md:hidden space-y-3">
              {filteredAdminRoles.map((entry) => {
                const linkedMember = findMemberForAdmin(entry);
                const priv = linkedMember?.uid ? privateMembers[linkedMember.uid] : undefined;
                const photo =
                  (entry.photo && entry.photo.trim()) ||
                  (priv?.photo && priv.photo.trim()) ||
                  linkedMember?.photo ||
                  '';
                const statusInfo = getAdminAssignmentStatusLabel(entry);
                const roleBadges = getAdminRoleDisplayList(entry);
                const shortSummary = getAdminRoleShortSummary(entry, allAdminRoleDefinitions);
                const protectedEntry = isProtectedSelfOrBootstrap(entry);

                return (
                  <div
                    key={entry.uid}
                    className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <MemberAvatar
                          src={photo}
                          name={entry.name || linkedMember?.name || 'অ্যাডমিন'}
                          version={linkedMember?.photoUpdatedAt}
                          className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-slate-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">
                            {entry.name || linkedMember?.name || 'প্রশাসক'}
                          </h3>
                          {(entry.memberIdCode || linkedMember?.memberIdCode) && (
                            <p className="text-xs font-mono font-semibold text-emerald-800">
                              {entry.memberIdCode || linkedMember?.memberIdCode}
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${
                          statusInfo.code === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : statusInfo.code === 'suspended'
                            ? 'bg-amber-100 text-amber-800'
                            : statusInfo.code === 'scheduled'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {statusInfo.labelBn}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap gap-1.5">
                        {roleBadges.map((badgeLabel) => (
                          <span
                            key={badgeLabel}
                            className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold"
                          >
                            {badgeLabel}
                          </span>
                        ))}
                      </div>
                      <p className="text-xs text-slate-500">{shortSummary}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setViewDetailsTarget(entry)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-emerald-700" />
                        <span>বিস্তারিত দেখুন</span>
                      </button>

                      {!protectedEntry && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditRoleModal(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-900 text-xs font-bold cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>দায়িত্ব পরিবর্তন</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setStatusToggleTarget({
                                entry,
                                nextStatus: entry.status === 'suspended' ? 'active' : 'suspended',
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                              entry.status === 'suspended'
                                ? 'bg-emerald-700 text-white'
                                : 'border border-amber-200 bg-amber-50 text-amber-900'
                            }`}
                          >
                            {entry.status === 'suspended' ? (
                              <>
                                <PlayCircle className="w-3.5 h-3.5" />
                                <span>সক্রিয়</span>
                              </>
                            ) : (
                              <>
                                <PauseCircle className="w-3.5 h-3.5" />
                                <span>স্থগিত</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setRevokeRoleTarget(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-bold cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>অ্যাডমিন বাতিল</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Audit Log History for Admin Role & Permission Changes */}
      <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <History className="w-5 h-5 text-emerald-700" />
              <span>অ্যাডমিন দায়িত্ব ও অনুমতি অডিট লগ ইতিহাস</span>
            </h2>
            <p className="text-xs text-slate-500">
              অ্যাডমিন দায়িত্ব প্রদান, পরিবর্তন, স্থগিত, প্রত্যাহার ও কাস্টম রোলের অপরিবর্তনীয় রেকর্ড।
            </p>
          </div>
          <span className="text-xs font-bold text-slate-600">
            মোট রেকর্ড: {toBengaliNumber(roleAuditLogs.length)}টি
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="সদস্য আইডি, অ্যাডমিন ইমেইল বা বিবরণ খুঁজুন..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <select
            value={auditActionFilter}
            onChange={(e) => setAuditActionFilter(e.target.value)}
            aria-label="অডিট অ্যাকশন ফিল্টার"
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="all">সকল কার্যক্রম</option>
            <option value="ASSIGN_ADMIN_ROLE">দায়িত্ব প্রদান (ASSIGN_ADMIN_ROLE)</option>
            <option value="UPDATE_ADMIN_ROLE">দায়িত্ব পরিবর্তন (UPDATE_ADMIN_ROLE)</option>
            <option value="GRANT_ADMIN_PERMISSION">অনুমতি প্রদান (GRANT_ADMIN_PERMISSION)</option>
            <option value="REVOKE_ADMIN_PERMISSION">অনুমতি বাতিল (REVOKE_ADMIN_PERMISSION)</option>
            <option value="SUSPEND_ADMIN_ROLE">দায়িত্ব স্থগিত (SUSPEND_ADMIN_ROLE)</option>
            <option value="ACTIVATE_ADMIN_ROLE">পুনঃসক্রিয় (ACTIVATE_ADMIN_ROLE)</option>
            <option value="REVOKE_ADMIN_ROLE">সম্পূর্ণ বাতিল (REVOKE_ADMIN_ROLE)</option>
            <option value="CREATE_CUSTOM_ADMIN_ROLE">কাস্টম রোল তৈরি</option>
          </select>
        </div>

        {roleAuditLogs.length === 0 ? (
          <div className="py-8 text-center text-xs sm:text-sm text-slate-500">
            অ্যাডমিন দায়িত্ব সংক্রান্ত কোনো অডিট লগ এখনো রেকর্ড হয়নি।
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {roleAuditLogs.slice(0, 40).map((log) => (
              <div key={log.id} className="py-3 space-y-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-mono font-bold text-[11px]">
                      <Activity className="w-3 h-3" />
                      {log.actionType}
                    </span>
                    <span className="font-mono text-slate-600">{log.affectedRecordId}</span>
                  </div>
                  <span className="text-slate-500 font-mono">{log.adminEmail}</span>
                </div>
                {log.newValue && (
                  <p className="text-[11px] text-slate-600 font-mono break-all bg-slate-50 p-2 rounded-lg">
                    নতুন তথ্য: {log.newValue}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* MODAL 1: Final Assignment Confirmation (Exact Required Prompt Text) */}
      {showAssignConfirmModal && selectedMemberRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200"
          >
            <div className="flex items-center gap-2.5 text-emerald-800">
              <ShieldCheck className="w-6 h-6 shrink-0" />
              <h3 className="text-base sm:text-lg font-bold">চূড়ান্ত নিশ্চিতকরণ</h3>
            </div>
            <p className="text-sm font-bold text-slate-900 leading-relaxed">
              {EXACT_CONFIRM_TEXT}
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs space-y-1">
              <p>
                সদস্য: <strong>{selectedMemberRecord.member.name}</strong> (
                {selectedMemberRecord.member.memberIdCode})
              </p>
              <p>
                ইমেইল: <span className="font-mono">{selectedMemberRecord.member.email}</span>
              </p>
              <p>
                নির্ধারিত রোল: <strong className="text-emerald-800">{combinedRoleNameBn}</strong>
              </p>
              <p>
                অনুমতি সংখ্যা: <strong>{toBengaliNumber(selectedPermissions.length)}টি</strong> • অবস্থা:{' '}
                <strong>{assignStatus === 'active' ? 'সক্রিয়' : 'সাময়িক স্থগিত'}</strong>
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingAssign}
                onClick={() => setShowAssignConfirmModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বাতিল করুন
              </button>
              <button
                type="button"
                disabled={savingAssign}
                onClick={() => void handleConfirmAssign()}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {savingAssign ? 'সংরক্ষণ হচ্ছে...' : 'হ্যাঁ, দায়িত্ব প্রদান করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Custom Role Builder */}
      {showCustomRoleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleSaveCustomRole}
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {editingCustomRole ? 'কাস্টম রোল সম্পাদনা' : 'নতুন কাস্টম অ্যাডমিন রোল তৈরি'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomRoleModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    রোলের বাংলা নাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={customRoleNameBn}
                    onChange={(e) => setCustomRoleNameBn(e.target.value)}
                    placeholder="উদা: আঞ্চলিক ত্রাণ সমন্বয়ক"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ইংরেজি রেফারেন্স নাম (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={customRoleNameEn}
                    onChange={(e) => setCustomRoleNameEn(e.target.value)}
                    placeholder="Regional Relief Coordinator"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  দায়িত্বের বিবরণ
                </label>
                <input
                  type="text"
                  value={customRoleDescBn}
                  onChange={(e) => setCustomRoleDescBn(e.target.value)}
                  placeholder="এই রোলের আওতাভুক্ত কাজের সংক্ষিপ্ত বর্ণনা..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-800">
                  ডিফল্ট অনুমতি নির্বাচন করুন ({toBengaliNumber(customRolePerms.length)}টি):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ADMIN_PERMISSIONS_CATALOG.map((perm) => {
                    const checked = customRolePerms.includes(perm.key);
                    return (
                      <label
                        key={perm.key}
                        className="flex items-start gap-2 p-2 rounded-xl border border-slate-200 text-xs cursor-pointer hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCustomRolePerms((prev) =>
                              prev.includes(perm.key)
                                ? prev.filter((k) => k !== perm.key)
                                : [...prev, perm.key]
                            )
                          }
                          className="mt-0.5"
                        />
                        <span>
                          <strong className="block text-slate-900">{perm.labelBn}</strong>
                          <span className="text-[11px] text-slate-500">{perm.moduleBn}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 flex justify-end gap-2 bg-white">
              <button
                type="button"
                onClick={() => setShowCustomRoleModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingCustomRole}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                {savingCustomRole ? 'সংরক্ষণ হচ্ছে...' : 'কাস্টম রোল সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: View Assignment Details */}
      {viewDetailsTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                প্রশাসনিক দায়িত্বের বিস্তারিত বিবরণ
              </h3>
              <button
                type="button"
                onClick={() => setViewDetailsTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1.5">
                <p className="text-sm font-bold text-slate-900">
                  {viewDetailsTarget.name || 'প্রশাসক'} ({viewDetailsTarget.memberIdCode || viewDetailsTarget.uid})
                </p>
                <p className="text-slate-600">ইমেইল: {viewDetailsTarget.email}</p>
                <p className="text-slate-600">
                  নির্ধারিত রোল:{' '}
                  <strong className="text-emerald-800">
                    {getAdminRoleDisplayList(viewDetailsTarget).join(' + ')}
                  </strong>
                </p>
                <p className="text-slate-600">
                  অবস্থা: <strong>{getAdminAssignmentStatusLabel(viewDetailsTarget).labelBn}</strong>
                </p>
                <div className="flex flex-wrap gap-3 text-slate-500 pt-1">
                  {viewDetailsTarget.grantedByName && (
                    <span>দায়িত্ব প্রদানকারী: {viewDetailsTarget.grantedByName}</span>
                  )}
                  {viewDetailsTarget.startAt && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      শুরু: {formatBengaliDate(viewDetailsTarget.startAt)}
                    </span>
                  )}
                  {viewDetailsTarget.expiresAt && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      মেয়াদ: {formatBengaliDate(viewDetailsTarget.expiresAt)}
                    </span>
                  )}
                </div>
                {viewDetailsTarget.notes && (
                  <p className="text-slate-700 pt-1">নোট: {viewDetailsTarget.notes}</p>
                )}
              </div>

              <div className="space-y-2">
                <p className="font-bold text-slate-900">সক্রিয় অনুমতি তালিকা:</p>
                <div className="flex flex-wrap gap-1.5">
                  {resolveEffectivePermissions({
                    entry: { ...viewDetailsTarget, status: 'active' },
                    customRoles: customAdminRoles,
                  }).map((perm) => (
                    <span
                      key={perm}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold"
                    >
                      {getPermissionLabelBn(perm)}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              {!isProtectedSelfOrBootstrap(viewDetailsTarget) &&
              viewDetailsTarget.adminRole !== 'super_admin' ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewDetailsTarget;
                      setViewDetailsTarget(null);
                      openGrantPermsModal(target);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-bold cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>অতিরিক্ত অনুমতি</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewDetailsTarget;
                      setViewDetailsTarget(null);
                      openRevokePermsModal(target);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    <MinusCircle className="w-3.5 h-3.5 text-amber-700" />
                    <span>অনুমতি বাতিল</span>
                  </button>
                </div>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setViewDetailsTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Edit Role & Permissions */}
      {editRoleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleSaveEditRole}
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                দায়িত্ব পরিবর্তন ({editRoleTarget.name || editRoleTarget.email})
              </h3>
              <button
                type="button"
                onClick={() => setEditRoleTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <p className="block text-xs font-bold text-slate-700 mb-2">
                  প্রশাসনিক রোল নির্বাচন করুন (একাধিক নির্বাচনযোগ্য)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {allAdminRoleDefinitions.map((r) => {
                    const checked = editRoleIds.includes(r.id);
                    return (
                      <label
                        key={r.id}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                          checked
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            let nextIds: string[];
                            if (r.slug === 'super_admin') {
                              nextIds = checked && editRoleIds.length > 1 ? editRoleIds.filter((id) => id !== r.id) : [r.id];
                            } else {
                              const noSuper = editRoleIds.filter((id) => {
                                const d = allAdminRoleDefinitions.find((x) => x.id === id);
                                return d && d.slug !== 'super_admin';
                              });
                              if (noSuper.includes(r.id)) {
                                if (noSuper.length === 1) return;
                                nextIds = noSuper.filter((id) => id !== r.id);
                              } else {
                                nextIds = [...noSuper, r.id];
                              }
                            }
                            setEditRoleIds(nextIds);
                            setEditRoleDefId(nextIds[0]);
                            const defs = allAdminRoleDefinitions.filter((d) => nextIds.includes(d.id));
                            if (defs.some((d) => d.slug === 'super_admin')) {
                              setEditRolePerms([...ALL_ADMIN_PERMISSION_KEYS]);
                            } else {
                              setEditRolePerms(Array.from(new Set(defs.flatMap((d) => d.defaultPermissions))));
                            }
                          }}
                        />
                        <span>{r.nameBn}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">শুরুর তারিখ</label>
                  <input
                    type="date"
                    value={editStartAt}
                    onChange={(e) => setEditStartAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">মেয়াদোত্তীর্ণ</label>
                  <input
                    type="date"
                    value={editExpiresAt}
                    onChange={(e) => setEditExpiresAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">নোট</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-800">
                  অনুমতি কাস্টমাইজেশন ({toBengaliNumber(editRolePerms.length)}টি):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ADMIN_PERMISSIONS_CATALOG.map((perm) => (
                    <label
                      key={perm.key}
                      className="flex items-start gap-2 p-2 rounded-xl border border-slate-200 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={editRolePerms.includes(perm.key)}
                        onChange={() =>
                          setEditRolePerms((prev) =>
                            prev.includes(perm.key)
                              ? prev.filter((k) => k !== perm.key)
                              : [...prev, perm.key]
                          )
                        }
                        className="mt-0.5"
                      />
                      <span className="font-semibold text-slate-800">{perm.labelBn}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-100 flex justify-end gap-2 bg-white">
              <button
                type="button"
                onClick={() => setEditRoleTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={processingAction}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                {processingAction ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 5: Quick Grant Extra Permissions */}
      {grantPermsTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[88dvh] flex flex-col overflow-hidden border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                অতিরিক্ত অনুমতি প্রদান ({grantPermsTarget.name || grantPermsTarget.email})
              </h3>
              <button
                type="button"
                onClick={() => setGrantPermsTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-2">
              {(() => {
                const existing = new Set(
                  resolveEffectivePermissions({
                    entry: { ...grantPermsTarget, status: 'active' },
                    customRoles: customAdminRoles,
                  })
                );
                const available = ADMIN_PERMISSIONS_CATALOG.filter((p) => !existing.has(p.key));
                if (available.length === 0) {
                  return (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      এই অ্যাডমিনের কাছে ইতিমধ্যেই সকল অনুমতি সক্রিয় রয়েছে।
                    </p>
                  );
                }
                return available.map((perm) => (
                  <label
                    key={perm.key}
                    className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 text-xs cursor-pointer hover:bg-emerald-50/40"
                  >
                    <input
                      type="checkbox"
                      checked={grantSelected.includes(perm.key)}
                      onChange={() =>
                        setGrantSelected((prev) =>
                          prev.includes(perm.key)
                            ? prev.filter((k) => k !== perm.key)
                            : [...prev, perm.key]
                        )
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <p className="font-bold text-slate-900">{perm.labelBn}</p>
                      <p className="text-[11px] text-slate-500">{perm.descriptionBn}</p>
                    </div>
                  </label>
                ));
              })()}
            </div>
            <div className="px-5 py-3.5 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGrantPermsTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={processingAction || grantSelected.length === 0}
                onClick={() => void handleConfirmGrantPerms()}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {processingAction ? 'সংরক্ষণ...' : 'অতিরিক্ত অনুমতি যুক্ত করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: Quick Revoke Specific Permissions */}
      {revokePermsTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[88dvh] flex flex-col overflow-hidden border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                নির্দিষ্ট অনুমতি বাতিল করুন ({revokePermsTarget.name || revokePermsTarget.email})
              </h3>
              <button
                type="button"
                onClick={() => setRevokePermsTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-2">
              <p className="text-xs text-slate-500 mb-2">
                যে অনুমতিগুলো অপসারণ করতে চান সেগুলো টিক চিহ্ন দিন:
              </p>
              {resolveEffectivePermissions({
                entry: { ...revokePermsTarget, status: 'active' },
                customRoles: customAdminRoles,
              }).map((key) => (
                <label
                  key={key}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 text-xs cursor-pointer hover:bg-red-50/40"
                >
                  <input
                    type="checkbox"
                    checked={revokeSelected.includes(key)}
                    onChange={() =>
                      setRevokeSelected((prev) =>
                        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
                      )
                    }
                  />
                  <span className="font-bold text-slate-900">{getPermissionLabelBn(key)}</span>
                </label>
              ))}
            </div>
            <div className="px-5 py-3.5 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokePermsTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={processingAction || revokeSelected.length === 0}
                onClick={() => void handleConfirmRevokePerms()}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {processingAction ? 'প্রক্রিয়াকরণ...' : 'নির্বাচিত অনুমতি বাতিল করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 7: Suspend / Reactivate Admin Role */}
      {statusToggleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              {statusToggleTarget.nextStatus === 'suspended' ? (
                <PauseCircle className="w-5 h-5 text-amber-600" />
              ) : (
                <PlayCircle className="w-5 h-5 text-emerald-700" />
              )}
              <span>
                {statusToggleTarget.nextStatus === 'suspended'
                  ? 'প্রশাসনিক দায়িত্ব সাময়িক স্থগিত করবেন?'
                  : 'প্রশাসনিক দায়িত্ব পুনরায় সক্রিয় করবেন?'}
              </span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              সদস্য <strong>{statusToggleTarget.entry.name || statusToggleTarget.entry.email}</strong>-এর
              অ্যাডমিন দায়িত্ব{' '}
              {statusToggleTarget.nextStatus === 'suspended' ? 'সাময়িক স্থগিত' : 'পুনরায় সক্রিয়'} করলে তা
              তাৎক্ষণিকভাবে কার্যকর হবে। এতে তার অনুমোদিত সদস্য অ্যাকাউন্ট ও ডিজিটাল আইডি কার্ড অক্ষুণ্ণ থাকবে।
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStatusToggleTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                disabled={processingAction}
                onClick={() => void handleConfirmStatusToggle()}
                className={`px-5 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
                  statusToggleTarget.nextStatus === 'suspended'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {processingAction
                  ? 'প্রক্রিয়াকরণ...'
                  : statusToggleTarget.nextStatus === 'suspended'
                  ? 'দায়িত্ব স্থগিত করুন'
                  : 'দায়িত্ব সক্রিয় করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 8: Full Revoke Admin Role (Preserving Member Account) */}
      {revokeRoleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200">
            <div className="flex items-center gap-2 text-red-700">
              <Shield className="w-5 h-5" />
              <h3 className="text-base sm:text-lg font-bold">
                প্রশাসনিক দায়িত্ব সম্পূর্ণ বাতিল করুন
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              সদস্য <strong>{revokeRoleTarget.name || revokeRoleTarget.email}</strong>-এর সকল অ্যাডমিন
              অধিকার তাৎক্ষণিকভাবে বাতিল হয়ে যাবে। তবে তার সাধারণ অনুমোদিত সদস্যপদ, প্রোফাইল এবং ডিজিটাল আইডি কার্ড পূর্বের মতোই সচল থাকবে।
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRevokeRoleTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                disabled={processingAction}
                onClick={() => void handleConfirmFullRevoke()}
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {processingAction ? 'বাতিল হচ্ছে...' : 'সম্পূর্ণ বাতিল করুন'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
