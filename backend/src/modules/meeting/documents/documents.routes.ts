import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { requireAuth, requirePermission } from "../../../middleware/auth";
import * as documentsController from "./documents.controller";

const router = Router();
router.use(requireAuth);

const uploadDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const safe = path
      .basename(file.originalname)
      .replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`);
  },
});

const ALLOWED_DOCUMENT_EXTENSIONS = new Set([
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "csv", "txt", "png", "jpg", "jpeg", "webp", "gif", "svg"
]);

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB maximum per document
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).slice(1).toLowerCase();
    if (ALLOWED_DOCUMENT_EXTENSIONS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`File extension '.${ext}' is not permitted. Supported file types include PDF, Word, Excel, PowerPoint, Text, CSV, and standard image formats.`));
    }
  },
});

const handleUploadMiddleware = (req: any, res: any, next: any) => {
  upload.single("file")(req, res, (err: any) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ error: "File exceeds the maximum allowable size of 50MB." });
      }
      return res.status(400).json({ error: err.message || "File upload failed validation." });
    }
    next();
  });
};

router.get("/documents-overview/all", documentsController.getAllDocumentsOverview);
router.post(
  "/:id/documents",
  requirePermission("documents:upload"),
  handleUploadMiddleware,
  documentsController.uploadDocument
);
router.get(
  "/:id/documents/:documentId/download",
  requireAuth,
  documentsController.downloadDocument
);
router.get(
  "/:id/documents/:documentId/view",
  requireAuth,
  documentsController.viewDocument
);
router.delete(
  "/:id/documents/:documentId",
  requirePermission("documents:delete:all", "documents:delete:dept", "documents:delete:own"),
  documentsController.deleteDocument
);
router.delete(
  "/documents/:documentId",
  requirePermission("documents:delete:all", "documents:delete:dept", "documents:delete:own"),
  documentsController.deleteDocumentGlobal
);

export default router;

