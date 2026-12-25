export class AppError extends Error {
  constructor(status, code, message, details = undefined, params = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.params = params;
  }
}

export function sendSuccess(res, data, status = 200) {
  return res.status(status).json({ success: true, data });
}
