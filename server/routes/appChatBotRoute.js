const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAppUserAuth } = require("../middleware/mobappAuth");

// --------------------------------------------------
// API 1: Get parent questions for the first screen
// POST /api/app-chatbot-parent-questions
// Body: { "user_id": 1 }
// --------------------------------------------------

router.post(
  "/app-chatbot-parent-questions",
  
  async (req, res) => {
    try {
      const userId = Number(req.body.user_id);

      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Valid user_id is required",
        });
      }

      const customer = await prisma.amigoUsers.findUnique({
        where: { id: userId },
        select: {
          id: true,
          fullName: true,
          phoneNumber: true,
          email: true,
          profilePicture: true,
        },
      });

      if (!customer) {
        return res.status(404).json({
          success: false,
          message: "Customer not found",
        });
      }

      const questions = await prisma.amigoChatbotQuestion.findMany({
        where: {
          parentQuestionId: null,
          isActive: true,
        },
        select: {
          id: true,
          question: true,
          sortOrder: true,
          navigation: true
        },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      });

      return res.status(200).json({
        success: true,
        message: "Parent questions fetched successfully",
        data: {
          customer,
          questions,
        },
      });
    } catch (error) {
      console.error("App chatbot parent questions error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch parent questions",
      });
    }
  },
);

// --------------------------------------------------
// API 2: Get selected parent answer and child questions
// POST /api/app-chatbot-response
// Body: { "user_id": 1, "parent_id": 10 }
// --------------------------------------------------

router.post("/app-chatbot-response",  async (req, res) => {
  try {
    const userId = Number(req.body.user_id);
    const parentId = Number(req.body.parent_id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid user_id is required",
      });
    }

    if (!Number.isInteger(parentId) || parentId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid parent_id is required",
      });
    }

    const customer = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        phoneNumber: true,
        email: true,
        profilePicture: true,
      },
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    const parent = await prisma.amigoChatbotQuestion.findFirst({
      where: {
        id: parentId,
        parentQuestionId: null,
        isActive: true,
      },
      select: {
        id: true,
        question: true,
        answer: true,
        sortOrder: true,
        feedbackEnabled: true,
        navigation: true,
        children: {
          where: {
            isActive: true,
          },
          select: {
            id: true,
            question: true,
            answer: true,
            parentQuestionId: true,
            sortOrder: true,
            feedbackEnabled: true,
            navigation: true
          },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        },
      },
    });

    if (!parent) {
      return res.status(404).json({
        success: false,
        message: "Parent question not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Chatbot response fetched successfully",
      data: {
        customer,
        parent: {
          id: parent.id,
          question: parent.question,
          answer: parent.answer,
          feedbackEnabled: parent.feedbackEnabled,
        },
        child_questions: parent.children.map((child) => ({
          id: child.id,
          question: child.question,
          answer: child.answer,
          parent_id: child.parentQuestionId,
          sort_order: child.sortOrder,
          feedback_enabled: child.feedbackEnabled,
        })),
      },
    });
  } catch (error) {
    console.error("App chatbot response error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch chatbot response",
    });
  }
});

module.exports = router;
