import fs from "node:fs/promises";
import path from "node:path";
import { fileTypeFromFile } from "file-type";

import ApiError from "../utils/ApiError.js";
import { ALLOWED_FILE_TYPES } from "../constants/documents.js";

/**
 * Local-disk storage driver.
 *
 * Files are stored OUTSIDE any web-served folder and are only ever streamed
 * through the authenticated download endpoint. To move to S3 / Hetzner Object
 * Storage later, keep these exported function names and swap the bodies;
 * nothing else in the app touches the filesystem.
 */
export const STORAGE_ROOT = path.resolve(
  process.env.UPLOAD_DIR || path.join(process.cwd(), "storage", "documents"),
);

export function toStorageKey(absolutePath) {
  return path.relative(STORAGE_ROOT, absolutePath).split(path.sep).join("/");
}

export function resolveStoragePath(storageKey) {
  const absolute = path.resolve(STORAGE_ROOT, storageKey);

  // Defence in depth: a key must never escape the storage root
  if (!absolute.startsWith(STORAGE_ROOT + path.sep)) {
    throw new ApiError(400, "Invalid file reference.");
  }

  return absolute;
}

export async function fileExists(absolutePath) {
  try {
    await fs.access(absolutePath);
    return true;
  } catch {
    return false;
  }
}

/** Best-effort delete. Never throws - a missing file must not block a DB delete. */
export async function removeFiles(storageKeys = []) {
  await Promise.all(
    storageKeys.filter(Boolean).map(async (key) => {
      try {
        await fs.unlink(resolveStoragePath(key));
      } catch (err) {
        if (err.code !== "ENOENT") {
          console.error(`Failed to delete stored file "${key}":`, err.message);
        }
      }
    }),
  );
}

// Binary formats we can positively identify from their magic bytes
const EXPECTED_SIGNATURE = {
  ".pdf": ["pdf"],
  ".png": ["png"],
  ".jpg": ["jpg"],
  ".jpeg": ["jpg"],
  ".docx": ["docx"],
  ".xlsx": ["xlsx"],
};

/**
 * Confirms the uploaded bytes really are what the extension claims, so a
 * renamed .exe / .html can't be stored as "invoice.pdf".
 */
export async function verifyFileContent(file) {
  const ext = path.extname(file.originalname).toLowerCase();

  if (!(ext in ALLOWED_FILE_TYPES)) {
    throw new ApiError(415, `"${file.originalname}" is not an allowed file type.`);
  }

  if (ext === ".csv") {
    // CSV has no magic bytes - reject anything that looks binary
    const handle = await fs.open(file.path, "r");
    try {
      const buffer = Buffer.alloc(4096);
      const { bytesRead } = await handle.read(buffer, 0, 4096, 0);
      if (buffer.subarray(0, bytesRead).includes(0)) {
        throw new ApiError(415, `"${file.originalname}" is not a valid CSV file.`);
      }
    } finally {
      await handle.close();
    }
    return;
  }

  const detected = await fileTypeFromFile(file.path);

  if (!detected || !EXPECTED_SIGNATURE[ext].includes(detected.ext)) {
    throw new ApiError(
      415,
      `"${file.originalname}" does not match its file extension.`,
    );
  }
}