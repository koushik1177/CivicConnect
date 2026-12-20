const { z } = require("zod");
const mongoose = require("mongoose");
const AppError = require("../utils/AppError");
const { PASSWORD_POLICY_MESSAGE } = require("./validate");

const objectIdSchema = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), {
    message: "Invalid ID format.",
  });

const categoryEnum = z.enum(["roads", "water", "electricity", "sanitation", "parks", "other"]);
const priorityEnum = z.enum(["low", "medium", "high"]);
const statusEnum = z.enum(["pending", "in_progress", "resolved", "rejected"]);

const strongPasswordSchema = z
  .string()
  .regex(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/, PASSWORD_POLICY_MESSAGE);

function validateRequest({ body, query, params } = {}) {
  return (req, res, next) => {
    try {
      if (params) {
        req.params = params.parse(req.params);
      }
      if (query) {
        req.query = query.parse(req.query);
      }
      if (body) {
        req.body = body.parse(req.body);
      }
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        const issues = err.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        }));
        return next(
          new AppError(400, issues[0]?.message || "Validation failed.", "VALIDATION_ERROR", issues)
        );
      }
      next(err);
    }
  };
}

const idParamSchema = z.object({ id: objectIdSchema });

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["createdAt", "priority", "status", "confirmationCount"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

module.exports = {
  z,
  objectIdSchema,
  categoryEnum,
  priorityEnum,
  statusEnum,
  strongPasswordSchema,
  validateRequest,
  idParamSchema,
  paginationQuerySchema,
};
