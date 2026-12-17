class ApiResponse {
  static success(data = null, message = 'Success', status = 200) {
    return { success: true, status, message, data };
  }

  static error(message = 'Error', status = 500, errors) {
    const body = { success: false, status, message };
    if (errors) body.errors = errors;
    return body;
  }

  static send(res, data = null, message = 'Success', status = 200) {
    return res.status(status).json(ApiResponse.success(data, message, status));
  }

  static sendError(res, message = 'Error', status = 500, errors) {
    return res.status(status).json(ApiResponse.error(message, status, errors));
  }
}

module.exports = ApiResponse;
