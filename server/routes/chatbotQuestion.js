const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth"); // Adjust to your existing middleware path

const QUESTION_MODEL = prisma.amigoChatbotQuestion;

const parsePositiveInt = (value) => {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
};

const parseBoolean = (value, fallback) => {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true") return true;
  if (value === 0 || value === "0" || value === "false") return false;
  return fallback;
};

const sendError = (res, status, message) =>
  res.status(status).json({ success: false, message });

const questionOrder = [{ sortOrder: "asc" }, { id: "asc" }];

// ---------------------------------------------------------
// POST /chatbot-question/list
// ---------------------------------------------------------
router.post("/chatbot-question/list", async (req, res) => {
  try {
    const { search = "", status } = req.body || {};

    const where = {};

    if (typeof search === "string" && search.trim()) {
      where.question = {
        contains: search.trim(),
        mode: "insensitive",
      };
    }

    if (status === 1 || status === "1" || status === true) {
      where.isActive = true;
    } else if (status === 0 || status === "0" || status === false) {
      where.isActive = false;
    }

    const questions = await QUESTION_MODEL.findMany({
      where,
      orderBy: questionOrder,
    });

    return res.status(200).json({
      success: true,
      message: "Chatbot questions fetched successfully",
      data: questions,
    });
  } catch (error) {
    console.error("Chatbot question list error:", error);
    return sendError(res, 500, "Failed to fetch chatbot questions");
  }
});

// ---------------------------------------------------------
// POST /chatbot-question/get
// Body: { id }
// ---------------------------------------------------------
router.post("/chatbot-question/get", requireAdminAuth, async (req, res) => {
  try {
    const id = parsePositiveInt(req.body?.id);

    if (!id) {
      return sendError(res, 400, "Valid question ID is required");
    }

    const question = await QUESTION_MODEL.findUnique({
      where: { id },
    });

    if (!question) {
      return sendError(res, 404, "Chatbot question not found");
    }

    return res.status(200).json({
      success: true,
      message: "Chatbot question fetched successfully",
      data: question,
    });
  } catch (error) {
    console.error("Chatbot question get error:", error);
    return sendError(res, 500, "Failed to fetch chatbot question");
  }
});

// ---------------------------------------------------------
// POST /chatbot-question/save
// Create: { question, answer, parentQuestionId, ... }
// Update: include id
// ---------------------------------------------------------
router.post("/chatbot-question/save", requireAdminAuth, async (req, res) => {
  try {
    const {
      id: rawId,
      question: rawQuestion,
      answer: rawAnswer,
      parentQuestionId: rawParentId,
      sortOrder: rawSortOrder,
      feedbackEnabled: rawFeedbackEnabled,
      showContactSupport: rawShowContactSupport,
      navigation: rawNavigation,
      isActive: rawIsActive,
    } = req.body || {};

    const id = rawId == null || rawId === "" ? null : parsePositiveInt(rawId);
    const question = typeof rawQuestion === "string" ? rawQuestion.trim() : "";
    const answer = typeof rawAnswer === "string" ? rawAnswer.trim() : "";
    const navigation = typeof rawNavigation === "string" && rawNavigation.trim() ? rawNavigation.trim() : null;

    if (rawId != null && rawId !== "" && !id) {
      return sendError(res, 400, "Valid question ID is required");
    }

    if (!question) {
      return sendError(res, 400, "Question is required");
    }

    if (question.length > 500) {
      return sendError(res, 400, "Question cannot exceed 500 characters");
    }

    if (!answer) {
      return sendError(res, 400, "Answer is required");
    }

    if (navigation && navigation.length > 100) {
      return sendError(res, 400, "Navigation cannot exceed 100 characters");
    }

    const parentQuestionId =
      rawParentId == null || rawParentId === ""
        ? null
        : parsePositiveInt(rawParentId);

    if (rawParentId != null && rawParentId !== "" && !parentQuestionId) {
      return sendError(res, 400, "Invalid parent question ID");
    }

    const parsedSortOrder =
      rawSortOrder == null || rawSortOrder === "" ? 0 : Number(rawSortOrder);

    if (!Number.isInteger(parsedSortOrder) || parsedSortOrder < 0) {
      return sendError(res, 400, "Sort order must be a non-negative integer");
    }

    if (id) {
      const existing = await QUESTION_MODEL.findUnique({ where: { id } });

      if (!existing) {
        return sendError(res, 404, "Chatbot question not found");
      }
    }

    if (parentQuestionId) {
      const parent = await QUESTION_MODEL.findUnique({
        where: { id: parentQuestionId },
        select: { id: true },
      });

      if (!parent) {
        return sendError(res, 400, "Selected parent question does not exist");
      }
    }

    // Prevent self-parenting and moving a question under its own descendant.
    if (id && parentQuestionId) {
      if (id === parentQuestionId) {
        return sendError(res, 400, "A question cannot be its own parent");
      }

      const allQuestions = await QUESTION_MODEL.findMany({
        select: { id: true, parentQuestionId: true },
      });

      const childrenByParent = new Map();

      for (const item of allQuestions) {
        if (item.parentQuestionId == null) continue;

        const children = childrenByParent.get(item.parentQuestionId) || [];
        children.push(item.id);
        childrenByParent.set(item.parentQuestionId, children);
      }

      const descendants = new Set();
      const stack = [...(childrenByParent.get(id) || [])];

      while (stack.length) {
        const childId = stack.pop();

        if (descendants.has(childId)) continue;
        descendants.add(childId);
        stack.push(...(childrenByParent.get(childId) || []));
      }

      if (descendants.has(parentQuestionId)) {
        return sendError(
          res,
          400,
          "A question cannot be moved under one of its own child questions",
        );
      }
    }

    const data = {
      question,
      answer,
      parentQuestionId,
      sortOrder: parsedSortOrder,
      feedbackEnabled: parseBoolean(rawFeedbackEnabled, true),
      showContactSupport: parseBoolean(rawShowContactSupport, true),
      navigation,
      isActive: parseBoolean(rawIsActive, true),
    };

    const savedQuestion = id
      ? await QUESTION_MODEL.update({ where: { id }, data })
      : await QUESTION_MODEL.create({ data });

    return res.status(200).json({
      success: true,
      message: id
        ? "Chatbot question updated successfully"
        : "Chatbot question created successfully",
      data: savedQuestion,
    });
  } catch (error) {
    console.error("Chatbot question save error:", error);

    if (error.code === "P2003") {
      return sendError(res, 400, "Invalid parent question reference");
    }

    return sendError(res, 500, "Failed to save chatbot question");
  }
});

// ---------------------------------------------------------
// POST /chatbot-question/delete
// Body: { id }
// Deleting a parent also deletes its descendants (DB cascade).
// ---------------------------------------------------------
router.post("/chatbot-question/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = parsePositiveInt(req.body?.id);

    if (!id) {
      return sendError(res, 400, "Valid question ID is required");
    }

    const existing = await QUESTION_MODEL.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      return sendError(res, 404, "Chatbot question not found");
    }

    await QUESTION_MODEL.delete({ where: { id } });

    return res.status(200).json({
      success: true,
      message: "Chatbot question and its child questions deleted successfully",
    });
  } catch (error) {
    console.error("Chatbot question delete error:", error);
    return sendError(res, 500, "Failed to delete chatbot question");
  }
});

// ---------------------------------------------------------
// POST /chatbot-question/status
// Body: { id, is_active }
// ---------------------------------------------------------
router.post("/chatbot-question/status", requireAdminAuth, async (req, res) => {
  try {
    const id = parsePositiveInt(req.body?.id);
    const isActive = parseBoolean(req.body?.is_active, null);

    if (!id) {
      return sendError(res, 400, "Valid question ID is required");
    }

    if (isActive === null) {
      return sendError(res, 400, "Valid is_active value is required");
    }

    const existing = await QUESTION_MODEL.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      return sendError(res, 404, "Chatbot question not found");
    }

    const updated = await QUESTION_MODEL.update({
      where: { id },
      data: { isActive },
    });

    return res.status(200).json({
      success: true,
      message: `Chatbot question ${isActive ? "activated" : "deactivated"} successfully`,
      data: updated,
    });
  } catch (error) {
    console.error("Chatbot question status error:", error);
    return sendError(res, 500, "Failed to update chatbot question status");
  }
});

module.exports = router;
