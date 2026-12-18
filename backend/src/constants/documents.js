// Single source of truth for document rules. The frontend mirrors the
// category list and limits in src/data/Documentdata.js.

export const DOCUMENT_CATEGORIES = [
  "Agreement",
  "KYC",
  "Rate Sheet",
  "Route List",
  "Invoice",
  "Other",
];

export const MAX_FILE_SIZE_MB = Number(process.env.MAX_UPLOAD_MB) || 10;
export const MAX_FILES_PER_UPLOAD = 5;
export const MAX_DESCRIPTION_LENGTH = 500;

/**
 * Allowed extensions -> canonical MIME type we store and serve.
 * We never trust the MIME type sent by the browser; the extension is
 * allow-listed here and the file's real content is verified after upload
 * (see verifyFileContent in services/documentStorage.js).
 */
export const ALLOWED_FILE_TYPES = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

// Types the browser can safely render inline (preview in a new tab)
export const INLINE_PREVIEW_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
]);