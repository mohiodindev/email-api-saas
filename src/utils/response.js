/**
 * Standardized API response helpers
 * Ensures consistent response format across all endpoints
 */

const success = (res, data, statusCode = 200, meta = null) => {
  const response = {
    success: true,
    data,
  };

  if (meta) {
    response.meta = meta;
  }

  return res.status(statusCode).json(response);
};

const created = (res, data) => {
  return success(res, data, 201);
};

const noContent = (res) => {
  return res.status(204).send();
};

module.exports = { success, created, noContent };
