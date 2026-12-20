// backend/middlewares/upload.js
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const fsp = require("fs/promises");

// Ensure uploads directory exists
const uploadDir = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_EXTS = new Set([".jpeg", ".jpg", ".png", ".webp"]);
const ALLOWED_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTS.has(ext) ? ext : ".bin";
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `issue-${uniqueSuffix}${safeExt}`);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = ALLOWED_EXTS.has(path.extname(file.originalname).toLowerCase());
  const mime = ALLOWED_MIMES.has(file.mimetype);
  if (ext && mime) {
    cb(null, true);
  } else {
    cb(
      Object.assign(
        new Error("Only image files (jpeg, jpg, png, webp) are allowed."),
        { status: 400 }
      )
    );
  }
};

/**
 * Inspect magic bytes to verify the uploaded file is genuinely JPEG, PNG, or WebP.
 */
function detectImageMimeFromBuffer(buf) {
  if (!buf || buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

/**
 * Middleware to validate actual file contents after Multer saves to disk.
 * Removes all uploaded files from the request if any file fails magic-byte validation.
 */
const validateImageContent = async (req, res, next) => {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);

  if (files.length === 0) return next();

  try {
    for (const file of files) {
      const handle = await fsp.open(file.path, "r");
      let buffer;
      try {
        buffer = Buffer.alloc(12);
        const { bytesRead } = await handle.read(buffer, 0, 12, 0);
        buffer = buffer.subarray(0, bytesRead);
      } finally {
        await handle.close();
      }

      const detectedMime = detectImageMimeFromBuffer(buffer);
      const expectedMime =
        file.mimetype === "image/jpg" ? "image/jpeg" : file.mimetype;

      if (!detectedMime || detectedMime !== expectedMime) {
        await Promise.all(
          files.map((f) => fsp.unlink(f.path).catch(() => {}))
        );
        return res.status(400).json({
          success: false,
          message:
            "Uploaded file content does not match a valid JPEG, PNG, or WebP image.",
        });
      }
    }
    return next();
  } catch (err) {
    await Promise.all(files.map((f) => fsp.unlink(f.path).catch(() => {})));
    return next(err);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
});

upload.validateImageContent = validateImageContent;
upload.detectImageMimeFromBuffer = detectImageMimeFromBuffer;

module.exports = upload;
