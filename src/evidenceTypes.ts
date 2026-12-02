// Which evidence files can be attached, shared by the upload box and the server.
export const MAX_BYTES = 25 * 1024 * 1024;
export const ALLOWED: Record<string, string> = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
  ".pdf": "application/pdf", ".txt": "text/plain", ".csv": "text/csv", ".eml": "message/rfc822", ".msg": "application/vnd.ms-outlook",
  ".doc": "application/msword", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
export const ACCEPT = Object.keys(ALLOWED).join(",");
