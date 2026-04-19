/**
 * Admin Auth Controller
 */

const adminAuthService = require('../services/adminAuthService');
const auditService = require('../services/auditService');
const { success } = require('../../utils/response');

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await adminAuthService.login(email, password);

    await auditService.logAction(
      'admin.login', 'admin_user', result.admin.id,
      { email: result.admin.email, role: result.admin.role },
      req.ip || 'unknown', result.admin.id, 'jwt',
    );

    return success(res, result);
  } catch (err) {
    next(err);
  }
};

const logout = async (req, res, next) => {
  try {
    await adminAuthService.logout(req.adminJti, req.adminTokenExp);

    await auditService.logAction(
      'admin.logout', 'admin_user', req.adminUserId,
      { email: req.adminEmail },
      req.adminIp, req.adminUserId, req.authMethod,
    );

    return success(res, { message: 'Logged out successfully.' });
  } catch (err) {
    next(err);
  }
};

const getMe = async (req, res, next) => {
  try {
    // JWT mode: fetch from DB. Secret mode: return limited info.
    if (req.authMethod === 'jwt' && req.adminUserId) {
      const admin = await adminAuthService.getMe(req.adminUserId);
      return success(res, { admin });
    }

    // Legacy secret mode
    return success(res, {
      admin: {
        id: null,
        email: null,
        role: 'super_admin',
        auth_method: 'secret',
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { login, logout, getMe };
