const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAppUserAuth } = require("../middleware/mobappAuth");
const { getImageUrl } = require("../middleware/upload");

// -----------------------------------------------------------------------------
// Get FAQ categories and grouped questions
// -----------------------------------------------------------------------------

router.post("/app-faq-category", requireAppUserAuth, async (req, res) => {
  try {
    const [categories, faqQuestions] = await Promise.all([
      prisma.amigoFaqCategory.findMany({
        select: {
          id: true,
          name: true,
        },
        orderBy: {
          id: "asc",
        },
      }),

      prisma.amigoFaqQuestionAndAnswer.findMany({
        select: {
          id: true,
          categoryId: true,
          question: true,
          answerType: true,
        },
        orderBy: {
          id: "asc",
        },
      }),
    ]);

    const groupedQuestions = Object.values(
      faqQuestions.reduce((result, item) => {
        const categoryId = item.categoryId;

        // Skip questions without a category.
        if (categoryId === null) return result;

        if (!result[categoryId]) {
          result[categoryId] = {
            categoryId,
            questions: [],
          };
        }

        result[categoryId].questions.push({
          id: item.id,
          question: item.question,
          answerType: item.answerType || "TEXT",
        });

        return result;
      }, {}),
    );

    return res.status(200).json({
      success: true,
      categories,
      questions: groupedQuestions,
    });
  } catch (error) {
    console.error("Error fetching FAQs:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

// -----------------------------------------------------------------------------
// Get answer for a specific FAQ question (TEXT or VIDEO)
// -----------------------------------------------------------------------------

router.post("/app-faq-answer", requireAppUserAuth, async (req, res) => {
  try {
    const { question_id } = req.body;

    if (
      question_id === undefined ||
      question_id === null ||
      question_id === ""
    ) {
      return res.status(400).json({
        success: false,
        message: "Question ID is required",
      });
    }

    const questionId = Number(question_id);

    if (!Number.isInteger(questionId) || questionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid question ID",
      });
    }

    const faq = await prisma.amigoFaqQuestionAndAnswer.findUnique({
      where: {
        id: questionId,
      },
      select: {
        id: true,
        categoryId: true,
        question: true,
        answerType: true,
        answer: true,
        answerVideo: true,
      },
    });

    if (!faq) {
      return res.status(404).json({
        success: false,
        message: "FAQ question not found",
      });
    }

    const data = {
      ...faq,
      answerType: faq.answerType || "TEXT",
      answerVideo: faq.answerVideo
        ? getImageUrl(faq.answerVideo, "faq_answers")
        : null,
    };

    return res.status(200).json({
      success: true,
      message: "FAQ question and answer fetched successfully",
      data,
    });
  } catch (error) {
    console.error("Error fetching FAQ answer:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

// -----------------------------------------------------------------------------
// Get FAQ Contact Us details
// -----------------------------------------------------------------------------

router.post("/app-faq-contact", async (req, res) => {
  try {
    const contactDetails = await prisma.amigoFaqContactUs.findMany({
      select: {
        id: true,
        title: true,
        subTitle: true,
        image: true,
        description: true,
        navigation: {
          select: {
            slug: true
          },
        },
        value: true
      },
      orderBy: {
        id: "asc",
      },
    });

    const data = contactDetails.map(({ navigation, ...item }) => ({
      ...item,
      image: item.image ? getImageUrl(item.image, "faq_contact_us") : null,
      navigation: navigation?.slug ?? null,
    }));

    return res.status(200).json({
      success: true,
      message: "Contact us details fetched successfully",
      data,
    });
  } catch (error) {
    console.error("Error fetching FAQ contact details:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

module.exports = router;
