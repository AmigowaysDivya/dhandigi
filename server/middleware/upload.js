const multer = require("multer");
const path = require("path");
const fs = require("fs");
const UPLOAD_ROOT = path.join(__dirname, "..", "uploads");

// Helper to get local base URL correctly
const getBaseUrl = () => {
  // If you are on localhost, use the local port. Otherwise use production URL.
  return process.env.BASE_URL || "http://localhost:5055";
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_ROOT);
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + path.extname(file.originalname);
    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  const allowed = [
    // Images
    "image/jpeg",
    "image/png",
    "image/jpg",
    "image/gif",
    "image/webp",

    // Videos
    "video/mp4",
    "video/webm",
    "video/quicktime",
    "video/x-msvideo",
    "video/x-matroska",

    // PHP proxy
    "application/octet-stream",
  ];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Unsupported file type: " + file.mimetype));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 100 * 1024 * 1024 },
});

const getImageUrl = (filename, folder = "") => {
  if (!filename) return null;

  if (filename.startsWith("http")) {
    return filename;
  }

  const baseUrl = process.env.BASE_URL || "https://www.dhandigigold.com";

  return `${baseUrl}/api/uploads/${folder ? `${folder}/` : ""}${filename}`;
};

const getBannerImageUrl = (filename) => {
  if (!filename) return null;

  if (filename.startsWith("http")) {
    return filename;
  }

  const baseUrl = process.env.BASE_URL || "https://www.dhandigigold.com";

  return `${baseUrl}/api/uploads/mobile_banner/${filename}`;
};

// FIXED: This was the broken function causing the /api/filename 404s
//Currently Its shows through the upload Folder..
const getWebBannerImageUrl = (filename) => {
  if (!filename) return null;
  if (filename.startsWith("http")) return filename;

  // Note: Standardize to use the same path structure as your other images
  return `${getBaseUrl()}/api${filename}`;
};

const getWebProfileImageUrl = (filename) => {
  if (!filename) return null;
  console.log(filename);
  if (filename.startsWith("http")) {
    return filename;
  }

  const baseUrl = process.env.BASE_URL || "https://www.dhandigigold.com";

  return `${baseUrl}/api/uploads/ProfileImage/${filename}`;
};

const getNomineeImageUrl = (filename) => {
  if (!filename) return null;
  if (filename.startsWith("http")) return filename;

  if (filename.startsWith("http")) {
    return filename;
  }

  const baseUrl = process.env.BASE_URL || "https://www.dhandigigold.com";

  return `${baseUrl}/api/uploads/NomineeImage/${filename}`;
};

const getKycImageUrl = (filename) => {
  if (!filename) return null;

  // Already a complete URL
  if (filename.startsWith("http://") || filename.startsWith("https://")) {
    return filename;
  }

  const baseUrl = process.env.BASE_URL || "https://www.dhandigigold.com";

  return `${baseUrl}/api/uploads/KycImage/${filename}`;
};

const getProductReviewImageUrl = (filename) => {
  if (!filename) return null;

  // Already a complete URL
  if (filename.startsWith("http://") || filename.startsWith("https://")) {
    return filename;
  }

  const baseUrl = process.env.BASE_URL || "https://www.dhandigigold.com";

  return `${baseUrl}/api/uploads/ProductReviews/${filename}`;
};

function uploadFile(folderName, type) {
  const uploadDir = path.join(UPLOAD_ROOT, folderName);
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const allowedTypes = {
    image: ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"],
    video: ["video/mp4", "video/webm", "video/ogg", "video/quicktime"],
  };

  if (!allowedTypes[type]) {
    throw new Error(`Invalid upload type: ${type}. Use image or video.`);
  }

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      const name = path
        .basename(file.originalname, ext)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      cb(null, `${name}${ext}`);
    },
  });

  const fileFilter = (req, file, cb) => {
    if (!allowedTypes[type].includes(file.mimetype)) {
      return cb(new Error(`Only ${type} files are allowed.`));
    }
    cb(null, true);
  };

  return multer({
    storage,
    fileFilter,
    limits: {
      fileSize: type === "video" ? 100 * 1024 * 1024 : 10 * 1024 * 1024,
    },
  });
}

// Admin/staff user profile photo → /api/uploads/users/<file>
const getUserImageUrl = (filename) => {
  if (!filename) return null;
  if (filename.startsWith("http://") || filename.startsWith("https://")) {
    return filename;
  }

  const baseUrl = process.env.BASE_URL || "https://www.dhandigigold.com";
  return `${baseUrl}/api/uploads/users/${filename}`;
};

module.exports = {
  uploadFile,
  upload,
  getImageUrl,
  getBannerImageUrl,
  getWebBannerImageUrl,
  getWebProfileImageUrl,
  getNomineeImageUrl,
  getKycImageUrl,
  getProductReviewImageUrl,
  getUserImageUrl,
};
