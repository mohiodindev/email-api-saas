/**
 * Organization Service
 *
 * Business logic for multi-tenant organizations:
 *   - Create / update / delete orgs
 *   - Invite / accept / remove members
 *   - Role-based permission checks
 */

const orgRepo = require('../repositories/organizationRepository');
const userRepository = require('../repositories/userRepository');
const { generateToken } = require('../utils/crypto');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const VALID_ROLES = ['owner', 'admin', 'developer', 'viewer'];
const INVITATION_EXPIRY_HOURS = 72;

const slugify = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);

// ── Permission helpers ───────────────────────────────────────

const ROLE_HIERARCHY = { owner: 4, admin: 3, developer: 2, viewer: 1 };

const hasMinRole = (memberRole, requiredRole) =>
  (ROLE_HIERARCHY[memberRole] || 0) >= (ROLE_HIERARCHY[requiredRole] || 99);

const assertMembership = async (orgId, userId, minRole = 'viewer') => {
  const member = await orgRepo.getMember(orgId, userId);
  if (!member) {
    throw new AppError('You are not a member of this organization.', 403, 'NOT_ORG_MEMBER');
  }
  if (!hasMinRole(member.role, minRole)) {
    throw new AppError(
      `Requires ${minRole} role or higher. You have: ${member.role}.`,
      403,
      'INSUFFICIENT_ORG_ROLE',
    );
  }
  return member;
};

// ── Org CRUD ─────────────────────────────────────────────────

const createOrganization = async ({ userId, name }) => {
  if (!name || name.trim().length < 2) {
    throw new AppError('Organization name must be at least 2 characters.', 400, 'VALIDATION_ERROR');
  }

  let slug = slugify(name);
  const existing = await orgRepo.findOrgBySlug(slug);
  if (existing) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }

  const org = await orgRepo.createOrg({ name: name.trim(), slug, ownerId: userId });
  logger.info('Organization created', { orgId: org.id, name: org.name, ownerId: userId });
  return org;
};

const getOrganization = async (orgId, userId) => {
  await assertMembership(orgId, userId);
  const org = await orgRepo.findOrgById(orgId);
  if (!org) {throw new AppError('Organization not found.', 404, 'ORG_NOT_FOUND');}
  return org;
};

const listOrganizations = (userId) => orgRepo.listOrgsForUser(userId);

const updateOrganization = async (orgId, userId, fields) => {
  await assertMembership(orgId, userId, 'admin');

  const updates = {};
  if (fields.name !== undefined) {updates.name = fields.name.trim();}
  if (fields.metadata !== undefined) {updates.metadata = fields.metadata;}

  const updated = await orgRepo.updateOrg(orgId, updates);
  if (!updated) {throw new AppError('Organization not found.', 404, 'ORG_NOT_FOUND');}
  return updated;
};

const deleteOrganization = async (orgId, userId) => {
  await assertMembership(orgId, userId, 'owner');
  const deleted = await orgRepo.deleteOrg(orgId);
  if (!deleted) {throw new AppError('Organization not found.', 404, 'ORG_NOT_FOUND');}
  logger.info('Organization deleted', { orgId, userId });
  return true;
};

// ── Members ──────────────────────────────────────────────────

const listMembers = async (orgId, userId) => {
  await assertMembership(orgId, userId);
  return orgRepo.listMembers(orgId);
};

const updateMemberRole = async (orgId, userId, targetUserId, newRole) => {
  const actor = await assertMembership(orgId, userId, 'admin');

  if (!VALID_ROLES.includes(newRole)) {
    throw new AppError(`Invalid role: ${newRole}. Valid: ${VALID_ROLES.join(', ')}`, 400, 'INVALID_ROLE');
  }
  if (newRole === 'owner' && actor.role !== 'owner') {
    throw new AppError('Only the owner can transfer ownership.', 403, 'INSUFFICIENT_ORG_ROLE');
  }
  if (targetUserId === userId && newRole !== actor.role) {
    throw new AppError('You cannot change your own role.', 400, 'CANNOT_CHANGE_OWN_ROLE');
  }

  const updated = await orgRepo.updateMemberRole(orgId, targetUserId, newRole);
  if (!updated) {throw new AppError('Member not found.', 404, 'MEMBER_NOT_FOUND');}

  logger.info('Org member role updated', { orgId, targetUserId, newRole, actorId: userId });
  return updated;
};

const removeMember = async (orgId, userId, targetUserId) => {
  const actor = await assertMembership(orgId, userId, 'admin');
  const target = await orgRepo.getMember(orgId, targetUserId);

  if (!target) {throw new AppError('Member not found.', 404, 'MEMBER_NOT_FOUND');}
  if (target.role === 'owner') {
    throw new AppError('Cannot remove the organization owner.', 400, 'CANNOT_REMOVE_OWNER');
  }
  if (targetUserId === userId && actor.role !== 'owner') {
    // Allow self-removal if not owner
  }

  await orgRepo.removeMember(orgId, targetUserId);
  logger.info('Org member removed', { orgId, targetUserId, actorId: userId });
  return true;
};

// ── Invitations ──────────────────────────────────────────────

const inviteMember = async (orgId, userId, { email, role = 'viewer' }) => {
  await assertMembership(orgId, userId, 'admin');

  if (!VALID_ROLES.includes(role)) {
    throw new AppError(`Invalid role: ${role}.`, 400, 'INVALID_ROLE');
  }
  if (role === 'owner') {
    throw new AppError('Cannot invite as owner. Transfer ownership instead.', 400, 'CANNOT_INVITE_OWNER');
  }

  // Check if already a member
  const existingUser = await userRepository.findByEmail(email);
  if (existingUser) {
    const existingMember = await orgRepo.getMember(orgId, existingUser.id);
    if (existingMember) {
      throw new AppError('User is already a member of this organization.', 409, 'ALREADY_MEMBER');
    }
  }

  const token = generateToken();
  const expiresAt = new Date(Date.now() + INVITATION_EXPIRY_HOURS * 60 * 60 * 1000);

  const invitation = await orgRepo.createInvitation({
    orgId,
    email: email.toLowerCase(),
    role,
    token,
    invitedBy: userId,
    expiresAt,
  });

  logger.info('Org invitation sent', { orgId, email, role, invitedBy: userId });
  return { invitation, token };
};

const acceptInvitation = async (token, userId) => {
  const invitation = await orgRepo.findInvitationByToken(token);
  if (!invitation) {
    throw new AppError('Invalid or expired invitation.', 400, 'INVALID_INVITATION');
  }

  // Add user as member
  await orgRepo.addMember({
    orgId: invitation.org_id,
    userId,
    role: invitation.role,
  });

  await orgRepo.acceptInvitation(invitation.id);

  logger.info('Org invitation accepted', {
    orgId: invitation.org_id,
    userId,
    role: invitation.role,
  });
  return invitation;
};

const listInvitations = async (orgId, userId) => {
  await assertMembership(orgId, userId, 'admin');
  return orgRepo.listPendingInvitations(orgId);
};

const revokeInvitation = async (orgId, userId, invitationId) => {
  await assertMembership(orgId, userId, 'admin');
  const deleted = await orgRepo.deleteInvitation(invitationId, orgId);
  if (!deleted) {throw new AppError('Invitation not found.', 404, 'INVITATION_NOT_FOUND');}
  return true;
};

module.exports = {
  createOrganization,
  getOrganization,
  listOrganizations,
  updateOrganization,
  deleteOrganization,
  listMembers,
  updateMemberRole,
  removeMember,
  inviteMember,
  acceptInvitation,
  listInvitations,
  revokeInvitation,
  assertMembership,
  hasMinRole,
};
