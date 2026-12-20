const fsSync = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const { logger } = require("../utils/logger");

const LOCAL_UPLOAD_ROOT = path.resolve(__dirname, "../uploads");

/**
 * Storage interface: defaults to local disk; supports S3-compatible storage when S3_BUCKET is configured.
 */
function getStorageDriver() {
  return process.env.S3_BUCKET ? "s3" : "local";
}

async function saveFile(localTempPath, filename) {
  const driver = getStorageDriver();
  if (driver === "s3") {
    try {
      const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");
      const client = new S3Client({
        region: process.env.S3_REGION || "us-east-1",
        ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true } : {}),
      });
      const body = await fsp.readFile(localTempPath);
      await client.send(
        new PutObjectCommand({
          Bucket: process.env.S3_BUCKET,
          Key: `uploads/${filename}`,
          Body: body,
        })
      );
      await fsp.unlink(localTempPath).catch(() => {});
      return { driver: "s3", key: `uploads/${filename}` };
    } catch (err) {
      logger.warn({ err: err.message }, "s3_upload_fallback_to_local");
    }
  }

  if (!fsSync.existsSync(LOCAL_UPLOAD_ROOT)) {
    fsSync.mkdirSync(LOCAL_UPLOAD_ROOT, { recursive: true });
  }
  return { driver: "local", path: path.resolve(LOCAL_UPLOAD_ROOT, path.basename(filename)) };
}

function resolveLocalPath(filename) {
  const safe = path.basename(filename || "");
  const full = path.resolve(LOCAL_UPLOAD_ROOT, safe);
  if (!full.startsWith(LOCAL_UPLOAD_ROOT + path.sep) || !fsSync.existsSync(full)) {
    return null;
  }
  return full;
}

module.exports = {
  LOCAL_UPLOAD_ROOT,
  getStorageDriver,
  saveFile,
  resolveLocalPath,
};
