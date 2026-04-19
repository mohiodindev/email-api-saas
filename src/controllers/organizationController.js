/**
 * Organization Controller
 *
 * Endpoints:
 *   POST   /api/v1/organizations              Create org
 *   GET    /api/v1/organizations              List user's orgs
 *   GET    /api/v1/organizations/:orgId       Get org details
 *   PATCH  /api/v1/organizations/:orgId       Update org
 *   DELETE /api/v1/organizations/:orgId       Delete org
 *
 *   GET    /api/v1/organizations/:orgId/members           List members
 *   PATCH  /api/v1/organizations/:orgId/members/:userId   Update role
 *   DELETE /api/v1/organizations/:orgId/members/:userId   Remove member
 *
 *   POST   /api/v1/organizations/:orgId/invitations       Invite member
 *   GET    /api/v1/organizations/:orgId/invitations       List pending
 *   DELETE /api/v1/organizations/:orgId/invitations/:invId Revoke
 *   POST   /api/v1/organizations/accept-invitation        Accept invite
 */

const orgService = require('../services/organizationService');
const { AppError } = require('../middleware/errorHandler');

// ── Org CRUD ─────────────────────────────────────────────────

const create = async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name) {throw new AppError('name is required.', 400, 'VALIDATION_ERROR');}
    const org = await orgService.createOrganization({ userId: req.user.id, name });
    res.status(201).json({ success: true, data: org });
  } catch (err) { next(err); }
};

const list = async (req, res, next) => {
  try {
    const orgs = await orgService.listOrganizations(req.user.id);
    res.json({ success: true, data: orgs });
  } catch (err) { next(err); }
};

const get = async (req, res, next) => {
  try {
    const org = await orgService.getOrganization(req.params.orgId, req.user.id);
    res.json({ success: true, data: org });
  } catch (err) { next(err); }
};

const update = async (req, res, next) => {
  try {
    const { name, metadata } = req.body;
    const org = await orgService.updateOrganization(req.params.orgId, req.user.id, { name, metadata });
    res.json({ success: true, data: org });
  } catch (err) { next(err); }
};

const remove = async (req, res, next) => {
  try {
    await orgService.deleteOrganization(req.params.orgId, req.user.id);
    res.json({ success: true, message: 'Organization deleted.' });
  } catch (err) { next(err); }
};

// ── Members ──────────────────────────────────────────────────

const listMembers = async (req, res, next) => {
  try {
    const members = await orgService.listMembers(req.params.orgId, req.user.id);
    res.json({ success: true, data: members });
  } catch (err) { next(err); }
};

const updateMemberRole = async (req, res, next) => {
  try {
    const { role } = req.body;
    if (!role) {throw new AppError('role is required.', 400, 'VALIDATION_ERROR');}
    const member = await orgService.updateMemberRole(
      req.params.orgId, req.user.id, req.params.userId, role,
    );
    res.json({ success: true, data: member });
  } catch (err) { next(err); }
};

const removeMember = async (req, res, next) => {
  try {
    await orgService.removeMember(req.params.orgId, req.user.id, req.params.userId);
    res.json({ success: true, message: 'Member removed.' });
  } catch (err) { next(err); }
};

// ── Invitations ──────────────────────────────────────────────

const invite = async (req, res, next) => {
  try {
    const { email, role } = req.body;
    if (!email) {throw new AppError('email is required.', 400, 'VALIDATION_ERROR');}
    const result = await orgService.inviteMember(req.params.orgId, req.user.id, { email, role });
    res.status(201).json({
      success: true,
      data: {
        invitation: result.invitation,
        token: result.token,
        message: 'Invitation created. Share the token with the invitee.',
      },
    });
  } catch (err) { next(err); }
};

const listInvitations = async (req, res, next) => {
  try {
    const invitations = await orgService.listInvitations(req.params.orgId, req.user.id);
    res.json({ success: true, data: invitations });
  } catch (err) { next(err); }
};

const revokeInvitation = async (req, res, next) => {
  try {
    await orgService.revokeInvitation(req.params.orgId, req.user.id, req.params.invId);
    res.json({ success: true, message: 'Invitation revoked.' });
  } catch (err) { next(err); }
};

const acceptInvitation = async (req, res, next) => {
  try {
    const { token } = req.body;
    if (!token) {throw new AppError('token is required.', 400, 'VALIDATION_ERROR');}
    const invitation = await orgService.acceptInvitation(token, req.user.id);
    res.json({
      success: true,
      data: invitation,
      message: 'Invitation accepted. You are now a member.',
    });
  } catch (err) { next(err); }
};

module.exports = {
  create,
  list,
  get,
  update,
  remove,
  listMembers,
  updateMemberRole,
  removeMember,
  invite,
  listInvitations,
  revokeInvitation,
  acceptInvitation,
};
