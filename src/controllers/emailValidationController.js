/**
 * Email Validation Controller
 *
 * Endpoints:
 *   POST /api/v1/validate/email       Validate a single email
 *   POST /api/v1/validate/email/batch  Validate up to 100 emails
 */

const emailValidation = require('../services/emailValidation.service');
const { AppError } = require('../middleware/errorHandler');

const validateSingle = async (req, res, next) => {
  try {
    const { email, options } = req.body;
    if (!email) {
      throw new AppError('email is required.', 400, 'VALIDATION_ERROR');
    }

    const result = await emailValidation.validate(email, {
      checkMxRecords: options?.checkMx !== false,
      rejectDisposable: options?.rejectDisposable !== false,
      rejectRole: options?.rejectRole === true,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const validateBatch = async (req, res, next) => {
  try {
    const { emails, options } = req.body;
    if (!Array.isArray(emails) || emails.length === 0) {
      throw new AppError('emails must be a non-empty array.', 400, 'VALIDATION_ERROR');
    }
    if (emails.length > 100) {
      throw new AppError('Maximum 100 emails per batch.', 400, 'BATCH_LIMIT_EXCEEDED');
    }

    const results = await emailValidation.validateBatch(emails, {
      checkMxRecords: options?.checkMx !== false,
      rejectDisposable: options?.rejectDisposable !== false,
      rejectRole: options?.rejectRole === true,
    });

    const valid = results.filter((r) => r.valid).length;
    const invalid = results.filter((r) => !r.valid).length;

    res.json({
      success: true,
      data: {
        total: results.length,
        valid,
        invalid,
        results,
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  validateSingle,
  validateBatch,
};
