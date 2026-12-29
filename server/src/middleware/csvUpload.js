import multer from "multer";
import { badRequest } from "../utils/httpError.js";

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 1024 * 1024, files: 1 },
    fileFilter(req, file, callback) {
        const name = String(file.originalname || "").toLowerCase();
        const type = String(file.mimetype || "").toLowerCase();
        const allowed = name.endsWith(".csv") || type.includes("csv") || type === "application/vnd.ms-excel" || type === "text/plain";
        if (!allowed) return callback(badRequest("Upload a CSV file"));
        callback(null, true);
    },
});

export function csvFile(req, res, next) {
    upload.single("file")(req, res, (error) => {
        if (!error) return next();
        if (error instanceof multer.MulterError) {
            if (error.code === "LIMIT_FILE_SIZE") return next(badRequest("CSV file must be 1 MB or smaller"));
            return next(badRequest("Could not read the CSV file"));
        }
        next(error);
    });
}
