"use strict";

const { maskStored, isEncrypted } = require("./fieldCrypto");

// Sensitive student identifiers never leave the API in the clear. Every JSON response goes
// through here, so a new endpoint cannot forget to hide them. The one place that returns the
// real values (GET /students/:id/identifiers) opts out with res.locals.revealIds.
const SENSITIVE_KEYS = new Set(["aadharNumber", "penNumber", "samagraId", "apaarId"]);
const SENSITIVE_HINT = /"(aadharNumber|penNumber|samagraId|apaarId)"|enc:v1:/;

const maskDeep = (node) => {
  if (Array.isArray(node)) {
    node.forEach(maskDeep);
  } else if (node && typeof node === "object") {
    for (const k of Object.keys(node)) {
      const v = node[k];
      if (SENSITIVE_KEYS.has(k) && (typeof v === "string" || v == null)) node[k] = maskStored(v);
      else if (typeof v === "string" && isEncrypted(v)) node[k] = "********"; // ciphertext must never leak under another key name
      else maskDeep(v);
    }
  }
  return node;
};

// JSON text of the body, with sensitive identifiers masked.
const safeJson = (res, body) => {
  const text = JSON.stringify(body);
  if (res.locals && res.locals.revealIds) return text;
  if (!SENSITIVE_HINT.test(text)) return text;
  return JSON.stringify(maskDeep(JSON.parse(text)));
};
const sendBody = (res, statusCode, body) => res.status(statusCode).type("application/json").send(safeJson(res, body));

class ApiResponse {
  constructor(res) {
    this.res = res;
  }

  success({
    statusCode = 200,
    message = "Success",
    data = null,
    pagination = null,
  }) {
    const response = {
      success: true,
      statusCode,
      message,
      timestamp: new Date().toISOString(),
    };

    if (data !== null) response.data = data;
    if (pagination !== null) response.pagination = pagination;

    return sendBody(this.res, statusCode, response);
  }

  created({ message = "Created successfully", data = null }) {
    return this.success({ statusCode: 201, message, data });
  }

  noContent({ message = "Deleted successfully" }) {
    return this.res.status(200).json({
      success: true,
      statusCode: 200,
      message,
      timestamp: new Date().toISOString(),
    });
  }

  error({
    statusCode = 500,
    message = "Internal Server Error",
    errors = null,
  }) {
    const response = {
      success: false,
      statusCode,
      message,
      timestamp: new Date().toISOString(),
    };

    if (errors !== null) response.errors = errors;

    return this.res.status(statusCode).json(response);
  }

  badRequest({ message = "Bad Request", errors = null }) {
    return this.error({ statusCode: 400, message, errors });
  }

  unauthorized({ message = "Unauthorized. Please login." }) {
    return this.error({ statusCode: 401, message });
  }

  forbidden({ message = "Access denied. Insufficient permissions." }) {
    return this.error({ statusCode: 403, message });
  }

  notFound({ message = "Resource not found." }) {
    return this.error({ statusCode: 404, message });
  }

  conflict({ message = "Resource already exists.", errors = null }) {
    return this.error({ statusCode: 409, message, errors });
  }

  validationError({ message = "Validation failed", errors = [] }) {
    return this.error({ statusCode: 422, message, errors });
  }

  tooManyRequests({ message = "Too many requests. Please try again later." }) {
    return this.error({ statusCode: 429, message });
  }
}

const sendResponse = (res) => new ApiResponse(res);

module.exports = { sendResponse, ApiResponse };
