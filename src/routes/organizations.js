/**
 * Organization Routes
 *
 * All routes require JWT auth (Bearer token).
 *
 * POST   /                              Create organization
 * GET    /                              List user's organizations
 * POST   /accept-invitation             Accept an invitation token
 * GET    /:orgId                        Get organization details
 * PATCH  /:orgId                        Update organization
 * DELETE /:orgId                        Delete organization
 *
 * GET    /:orgId/members                List members
 * PATCH  /:orgId/members/:userId        Update member role
 * DELETE /:orgId/members/:userId        Remove member
 *
 * POST   /:orgId/invitations            Invite member
 * GET    /:orgId/invitations            List pending invitations
 * DELETE /:orgId/invitations/:invId     Revoke invitation
 */

const { Router } = require('express');
const ctrl = require('../controllers/organizationController');

const router = Router();

// Org CRUD
router.post('/', ctrl.create);
router.get('/', ctrl.list);
router.post('/accept-invitation', ctrl.acceptInvitation);
router.get('/:orgId', ctrl.get);
router.patch('/:orgId', ctrl.update);
router.delete('/:orgId', ctrl.remove);

// Members
router.get('/:orgId/members', ctrl.listMembers);
router.patch('/:orgId/members/:userId', ctrl.updateMemberRole);
router.delete('/:orgId/members/:userId', ctrl.removeMember);

// Invitations
router.post('/:orgId/invitations', ctrl.invite);
router.get('/:orgId/invitations', ctrl.listInvitations);
router.delete('/:orgId/invitations/:invId', ctrl.revokeInvitation);

module.exports = router;
