const express = require("express");
const fs = require("fs");
const path = require("path");

const { PrismaClient } = require("@prisma/client");
const { upload } = require("../middleware/upload");
const {requireWebUserAuth} = require("../middleware/webAuth")
const {getProductReviewImageUrl,uploadFile} = require("../middleware/upload")
const router = express.Router();

const prisma = new PrismaClient();

function getReviewImageUrl(filename) {
  if (!filename) return null;
  if (filename.startsWith("http")) return filename;

  const baseUrl = process.env.BASE_URL || "https://www.dhandigi.dhandigigold.com";
  return `${baseUrl}/api/uploads/${filename}`;
}

const serializeBigInt = (data) => {
  return JSON.parse(
    JSON.stringify(data, (_, value) =>
      typeof value === "bigint"
        ? value.toString()
        : value
    )
  );
};

/* =====================================================
   DELETE IMAGE FILE
===================================================== */

const deleteImageFile = (imageUrl) => {
  try {
    if (!imageUrl) {
      return;
    }

    const relativePath = imageUrl.replace(/^\/+/, "");

    const filePath = path.join(
      process.cwd(),
      relativePath
    );

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);

      console.log(
        "Deleted image:",
        filePath
      );
    }
  } catch (error) {
    console.error(
      "Image delete error:",
      error.message
    );
  }
};

/* =====================================================
   DELETE NEWLY UPLOADED FILE
===================================================== */

const deleteUploadedFile = (file) => {
  try {
    if (!file) {
      return;
    }

    const filePath = path.join(
      process.cwd(),
      "uploads",
      "reviews",
      file.filename
    );

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);

      console.log(
        "Deleted uploaded image:",
        filePath
      );
    }
  } catch (error) {
    console.error(
      "Uploaded image delete error:",
      error.message
    );
  }
};

/* =====================================================
   STATUS CONVERSION
===================================================== */

const convertStatus = (status) => {
  return (
    status === true ||
    status === "true" ||
    status === "1"
  );
};

/* =====================================================
   VALIDATE ID
===================================================== */

const validateId = (id) => {
  if (
    id === undefined ||
    id === null ||
    String(id).trim() === ""
  ) {
    return {
      valid: false,
      message: "Review ID is required"
    };
  }

  if (!/^\d+$/.test(String(id))) {
    return {
      valid: false,
      message: "Invalid review ID"
    };
  }

  if (BigInt(id) <= 0n) {
    return {
      valid: false,
      message: "Invalid review ID"
    };
  }

  return {
    valid: true,
    id: BigInt(id)
  };
};

/* =====================================================
   CREATE REVIEW
   POST /review-add
===================================================== */

router.post(
  "/review-add",
  upload.single("user_image"),

  async (req, res) => {
    let uploadedFile = null;

    try {
      const {
        review_title,
        rating,
        name,
        reviewer_position,
        reviewer_address,
        review_content,
        status,
      } = req.body || {};

      uploadedFile = req.file;

      /* ---------------------------------------------
         TITLE
      --------------------------------------------- */

      if (!review_title?.trim()) {
        deleteUploadedFile(uploadedFile);

        return res.status(400).json({
          success: false,
          message: "Review title is required",
        });
      }

      /* ---------------------------------------------
         RATING
      --------------------------------------------- */

      const ratingNumber = Number(rating);

      if (
        !Number.isInteger(ratingNumber) ||
        ratingNumber < 1 ||
        ratingNumber > 5
      ) {
        deleteUploadedFile(uploadedFile);

        return res.status(400).json({
          success: false,
          message: "Rating must be between 1 and 5",
        });
      }

      /* ---------------------------------------------
         NAME
      --------------------------------------------- */

      if (!name?.trim()) {
        deleteUploadedFile(uploadedFile);

        return res.status(400).json({
          success: false,
          message: "Name is required",
        });
      }

      /* ---------------------------------------------
         POSITION
      --------------------------------------------- */

      if (!reviewer_position?.trim()) {
        deleteUploadedFile(uploadedFile);

        return res.status(400).json({
          success: false,
          message: "Reviewer position is required",
        });
      }

      /* ---------------------------------------------
         CONTENT
      --------------------------------------------- */

      if (!review_content?.trim()) {
        deleteUploadedFile(uploadedFile);

        return res.status(400).json({
          success: false,
          message: "Review content is required",
        });
      }

      /* ---------------------------------------------
         IMAGE
      --------------------------------------------- */

      // upload.js saves file inside:
      // uploads/

      // So DB path must be:
      // /uploads/filename.png

const userImageUrl = getReviewImageUrl(uploadedFile?.filename);

      /* ---------------------------------------------
         STATUS
      --------------------------------------------- */

      const reviewStatus =
        convertStatus(status);

      /* ---------------------------------------------
         CREATE
      --------------------------------------------- */

      const review =
        await prisma.review.create({
          data: {
            review_title:
              review_title.trim(),

            rating:
              ratingNumber,

            name:
              name.trim(),

            reviewer_position:
              reviewer_position.trim(),

            reviewer_address:
              reviewer_address?.trim() || null,

            user_image_url:
              userImageUrl,

            review_content:
              review_content.trim(),

            status:
              reviewStatus,
          },
        });

      /* ---------------------------------------------
         SUCCESS
      --------------------------------------------- */

      return res.status(201).json({
        success: true,

        message:
          "Review created successfully",

        data:
          serializeBigInt(review),
      });

    } catch (error) {

      deleteUploadedFile(
        uploadedFile
      );

      console.error(
        "Create review error:",
        error
      );

      return res.status(500).json({
        success: false,

        message:
          "Failed to create review",

        error:
          error.message,
      });
    }
  }
);

/* =====================================================
   GET ALL REVIEWS
   POST /review-list
===================================================== */

router.post(
  "/review-list",

  async (req, res) => {
    try {

      const reviews =
        await prisma.review.findMany({
          orderBy: {
            created_at: "desc"
          }
        });

      return res.status(200).json({
        success: true,

        count:
          reviews.length,

        data:
          serializeBigInt(reviews)
      });

    } catch (error) {

      console.error(
        "Fetch reviews error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch reviews",
        error:
          error.message
      });
    }
  }
);

/* =====================================================
   GET SINGLE REVIEW
   POST /review-get-by-id
===================================================== */

// router.post(
//   "/review-get-by-id",

//   async (req, res) => {
//     try {

//       const { id } =
//         req.body || {};

//       const validation =
//         validateId(id);

//       if (!validation.valid) {
//         return res.status(400).json({
//           success: false,
//           message:
//             validation.message
//         });
//       }

//       const review =
//         await prisma.review.findUnique({
//           where: {
//             id:
//               validation.id
//           }
//         });

//       if (!review) {
//         return res.status(404).json({
//           success: false,
//           message:
//             "Review not found"
//         });
//       }

//       return res.status(200).json({
//         success: true,
//         data:
//           serializeBigInt(review)
//       });

//     } catch (error) {

//       console.error(
//         "Fetch review error:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Failed to fetch review",
//         error:
//           error.message
//       });
//     }
//   }
// );

/* =====================================================
   UPDATE REVIEW
   POST /review-update

   multipart/form-data
===================================================== */

router.post(
  "/review-update",
  upload.single("user_image"),

  async (req, res) => {

    let uploadedFile = null;

    try {

      const {
        id,
        review_title,
        rating,
        name,
        reviewer_position,
        reviewer_address,
        review_content,
        status
      } = req.body || {};

      uploadedFile =
        req.file;

      /* ---------------------------------------------
         VALIDATE ID
      --------------------------------------------- */

      const validation =
        validateId(id);

      if (!validation.valid) {

        deleteUploadedFile(
          uploadedFile
        );

        return res.status(400).json({
          success: false,
          message:
            validation.message
        });
      }

      const reviewId =
        validation.id;

      /* ---------------------------------------------
         FIND EXISTING REVIEW
      --------------------------------------------- */

      const existingReview =
        await prisma.review.findUnique({
          where: {
            id:
              reviewId
          }
        });

      if (!existingReview) {

        deleteUploadedFile(
          uploadedFile
        );

        return res.status(404).json({
          success: false,
          message:
            "Review not found"
        });
      }

      /* ---------------------------------------------
         TITLE
      --------------------------------------------- */

      if (!review_title?.trim()) {

        deleteUploadedFile(
          uploadedFile
        );

        return res.status(400).json({
          success: false,
          message:
            "Review title is required"
        });
      }

      /* ---------------------------------------------
         RATING
      --------------------------------------------- */

      const ratingNumber =
        Number(rating);

      if (
        !Number.isInteger(
          ratingNumber
        ) ||
        ratingNumber < 1 ||
        ratingNumber > 5
      ) {

        deleteUploadedFile(
          uploadedFile
        );

        return res.status(400).json({
          success: false,
          message:
            "Rating must be between 1 and 5"
        });
      }

      /* ---------------------------------------------
         NAME
      --------------------------------------------- */

      if (!name?.trim()) {

        deleteUploadedFile(
          uploadedFile
        );

        return res.status(400).json({
          success: false,
          message:
            "Name is required"
        });
      }

      /* ---------------------------------------------
         POSITION
      --------------------------------------------- */

      if (!reviewer_position?.trim()) {

        deleteUploadedFile(
          uploadedFile
        );

        return res.status(400).json({
          success: false,
          message:
            "Reviewer position is required"
        });
      }

      /* ---------------------------------------------
         CONTENT
      --------------------------------------------- */

      if (!review_content?.trim()) {

        deleteUploadedFile(
          uploadedFile
        );

        return res.status(400).json({
          success: false,
          message:
            "Review content is required"
        });
      }

      /* ---------------------------------------------
         IMAGE

         No new image:
         KEEP OLD IMAGE

         New image:
         REPLACE OLD IMAGE
      --------------------------------------------- */

      let userImageUrl =
        existingReview.user_image_url;

      if (uploadedFile) {

       userImageUrl = getReviewImageUrl(uploadedFile.filename);
      }

      /* ---------------------------------------------
         STATUS
      --------------------------------------------- */

      const reviewStatus =
        convertStatus(status);

      /* ---------------------------------------------
         UPDATE DATABASE
      --------------------------------------------- */

      const updatedReview =
        await prisma.review.update({

          where: {
            id:
              reviewId
          },

          data: {

            review_title:
              review_title.trim(),

            rating:
              ratingNumber,

            name:
              name.trim(),

            reviewer_position:
              reviewer_position.trim(),

            reviewer_address:
              reviewer_address?.trim() || null,

            user_image_url:
              userImageUrl,

            review_content:
              review_content.trim(),

            status:
              reviewStatus,

            updated_at:
              new Date()
          }
        });

      /* ---------------------------------------------
         DELETE OLD IMAGE
         ONLY WHEN NEW IMAGE UPLOADED
      --------------------------------------------- */

      if (
        uploadedFile &&
        existingReview.user_image_url
      ) {

        deleteImageFile(
          existingReview.user_image_url
        );
      }

      /* ---------------------------------------------
         SUCCESS
      --------------------------------------------- */

      return res.status(200).json({

        success: true,

        message:
          "Review updated successfully",

        data:
          serializeBigInt(
            updatedReview
          )
      });

    } catch (error) {

      deleteUploadedFile(
        uploadedFile
      );

      console.error(
        "Update review error:",
        error
      );

      return res.status(500).json({

        success: false,

        message:
          "Failed to update review",

        error:
          error.message
      });
    }
  }
);

/* =====================================================
   UPDATE STATUS
   POST /review-status
===================================================== */

router.post(
  "/review-status",

  async (req, res) => {

    try {

      const {
        id,
        status
      } = req.body || {};

      /* ---------------------------------------------
         ID
      --------------------------------------------- */

      const validation =
        validateId(id);

      if (!validation.valid) {

        return res.status(400).json({
          success: false,
          message:
            validation.message
        });
      }

      /* ---------------------------------------------
         STATUS VALIDATION
      --------------------------------------------- */

      if (
        status !== true &&
        status !== false &&
        status !== "true" &&
        status !== "false" &&
        status !== "1" &&
        status !== "0"
      ) {

        return res.status(400).json({
          success: false,
          message:
            "Status must be true or false"
        });
      }

      const reviewStatus =
        convertStatus(status);

      /* ---------------------------------------------
         UPDATE
      --------------------------------------------- */

      const review =
        await prisma.review.update({

          where: {
            id:
              validation.id
          },

          data: {

            status:
              reviewStatus,

            updated_at:
              new Date()
          }
        });

      return res.status(200).json({

        success: true,

        message:
          reviewStatus
            ? "Review published successfully"
            : "Review unpublished successfully",

        data:
          serializeBigInt(review)
      });

    } catch (error) {

      console.error(
        "Update status error:",
        error
      );

      if (
        error.code === "P2025"
      ) {

        return res.status(404).json({
          success: false,
          message:
            "Review not found"
        });
      }

      return res.status(500).json({

        success: false,

        message:
          "Failed to update review status",

        error:
          error.message
      });
    }
  }
);

/* =====================================================
   DELETE REVIEW
   POST /review-delete

   IMPORTANT:
   upload.none() allows Postman form-data
   to be parsed even though server.js skips
   express body parser for multipart/form-data.
===================================================== */

router.post(
  "/review-delete",

  upload.none(),

  async (req, res) => {

    try {

      const { id } =
        req.body || {};

      /* ---------------------------------------------
         VALIDATE ID
      --------------------------------------------- */

      const validation =
        validateId(id);

      if (!validation.valid) {

        return res.status(400).json({
          success: false,
          message:
            validation.message
        });
      }

      const reviewId =
        validation.id;

      /* ---------------------------------------------
         FIND REVIEW
      --------------------------------------------- */

      const review =
        await prisma.review.findUnique({

          where: {
            id:
              reviewId
          }
        });

      if (!review) {

        return res.status(404).json({
          success: false,
          message:
            "Review not found"
        });
      }

      /* ---------------------------------------------
         DELETE DATABASE RECORD
      --------------------------------------------- */

      await prisma.review.delete({

        where: {
          id:
            reviewId
        }
      });

      /* ---------------------------------------------
         DELETE IMAGE
      --------------------------------------------- */

      if (
        review.user_image_url
      ) {

        deleteImageFile(
          review.user_image_url
        );
      }

      /* ---------------------------------------------
         SUCCESS
      --------------------------------------------- */

      return res.status(200).json({

        success: true,

        message:
          "Review deleted successfully"
      });

    } catch (error) {

      console.error(
        "Delete review error:",
        error
      );

      if (
        error.code === "P2025"
      ) {

        return res.status(404).json({
          success: false,
          message:
            "Review not found"
        });
      }

      return res.status(500).json({

        success: false,

        message:
          "Failed to delete review",

        error:
          error.message
      });
    }
  }
);

// // ========================================================
// // 1. POST: SUBMIT / UPDATE A REVIEW (By Logged-in User)
// // ========================================================
// router.post('/ecommerce/add-review',requireWebUserAuth, async (req, res) => {
//   try {
//     const { pro_id, user_id, rating, title, review_text, images } = req.body;

//     // 1. Basic Validations
//     if (!pro_id) {
//       return res.status(400).json({ success: false, message: 'pro_id is required' });
//     }
//     if (!user_id) {
//       return res.status(400).json({ success: false, message: 'user_id is required' });
//     }
//     const numRating = parseInt(rating);
//     if (!numRating || numRating < 1 || numRating > 5) {
//       return res.status(400).json({ success: false, message: 'Rating must be an integer between 1 and 5' });
//     }

//     // 2. Verify User exists in amigo_users
//     const userExists = await prisma.amigoUsers.findUnique({
//       where: { id: parseInt(user_id) },
//       select: { id: true, fullName: true, userName: true },
//     });

//     if (!userExists) {
//       return res.status(404).json({ success: false, message: 'User not found' });
//     }

//     // 3. Upsert Review (Create if new, update if already exists)
//     const review = await prisma.productReview.upsert({
//       where: {
//         proId_userId: {
//           proId: String(pro_id),
//           userId: parseInt(user_id),
//         },
//       },
//       update: {
//         rating: numRating,
//         title: title || '',
//         reviewText: review_text || '',
//         images: Array.isArray(images) ? images : [],
//       },
//       create: {
//         proId: String(pro_id),
//         userId: parseInt(user_id),
//         rating: numRating,
//         title: title || '',
//         reviewText: review_text || '',
//         images: Array.isArray(images) ? images : [],
//         status: '1',
//       },
//       include: {
//         user: {
//           select: {
//             id: true,
//             fullName: true,
//             userName: true,
//             profilePicture: true,
//           },
//         },
//       },
//     });

//     return res.status(200).json({
//       success: true,
//       message: 'Review saved successfully',
//       data: review,
//     });
//   } catch (error) {
//     console.error('Error saving review:', error);
//     return res.status(500).json({ success: false, message: 'Internal server error' });
//   }
// });

// // ========================================================
// // 2. POST: GET REVIEWS & SUMMARY FOR A PRODUCT
// // ========================================================
// router.post('/ecommerce/get-reviews',requireWebUserAuth, async (req, res) => {
//   try {
//     const { pro_id, page = 1, limit = 10 } = req.body;

//     if (!pro_id) {
//       return res.status(400).json({ success: false, message: 'pro_id is required' });
//     }

//     const take = parseInt(limit) || 10;
//     const skip = ((parseInt(page) || 1) - 1) * take;

//     // Run parallel queries using Prisma transaction
//     const [reviews, stats, breakdown] = await prisma.$transaction([
//       // A. Paginated reviews joined with AmigoUsers info
//       prisma.productReview.findMany({
//         where: {
//           proId: String(pro_id),
//           status: '1',
//         },
//         include: {
//           user: {
//             select: {
//               id: true,
//               fullName: true,
//               userName: true,
//               profilePicture: true,
//             },
//           },
//         },
//         orderBy: { created: 'desc' },
//         skip,
//         take,
//       }),

//       // B. Average rating and total review count
//       prisma.productReview.aggregate({
//         where: { proId: String(pro_id), status: '1' },
//         _avg: { rating: true },
//         _count: { rating: true },
//       }),

//       // C. Star breakdown count (5-star, 4-star, etc.)
//       prisma.productReview.groupBy({
//         by: ['rating'],
//         where: { proId: String(pro_id), status: '1' },
//         _count: { rating: true },
//       }),
//     ]);

//     // Format star breakdown
//     const ratingBreakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
//     breakdown.forEach((item) => {
//       ratingBreakdown[item.rating] = item._count.rating;
//     });

//     const totalRecords = stats._count.rating || 0;
//     const avgRating = stats._avg.rating ? parseFloat(stats._avg.rating.toFixed(1)) : 0;

//     return res.status(200).json({
//       success: true,
//       data: {
//         pro_id,
//         pro_avg_starrating: avgRating,
//         pro_review_count: totalRecords,
//         rating_breakdown: ratingBreakdown,
//         reviews: reviews.map((r) => ({
//           id: r.id,
//           rating: r.rating,
//           title: r.title,
//           review_text: r.reviewText,
//           images: r.images,
//           is_verified_buyer: r.isVerifiedBuyer,
//           created_at: r.created,
//           user: {
//             id: r.user.id,
//             name: r.user.fullName || r.user.userName || 'Anonymous',
//             profile_picture: r.user.profilePicture,
//           },
//         })),
//         pagination: {
//           totalRecords,
//           totalPages: Math.ceil(totalRecords / take) || 1,
//           currentPage: parseInt(page) || 1,
//           limit: take,
//         },
//       },
//     });
//   } catch (error) {
//     console.error('Error fetching reviews:', error);
//     return res.status(500).json({ success: false, message: 'Internal server error' });
//   }
// });

// ========================================================
// CONFIG + HELPERS
// ========================================================

const PAYMENT_PAID_VALUES = ['Paid'];
const SHIPPING_DONE_VALUES = ['Delivered'];

const REASON_MESSAGES = {
  payment_not_completed: 'Your payment for this product is not completed yet',
  shipping_not_completed: 'You can review this product after your order is delivered',
};

// ⚠️ Match this to what requireWebUserAuth sets on req
const getAuthUserId = (req) => {
  const id = req.user?.id ?? req.webUser?.id ?? req.userId;
  const n = parseInt(id);
  return Number.isInteger(n) ? n : null;
};

const ciEquals = (field, values) =>
  values.map((v) => ({ [field]: { equals: v, mode: 'insensitive' } }));

/**
 * Eligible only if one of the user's orders:
 *   1. contains this product (amigo_order_items)
 *   2. has buy_gold_payment_status = Paid
 *   3. has shipping_status = Delivered
 */
const getReviewEligibility = async (userId, proId) => {
  // 1. Which orders of this user contain this product
  const items = await prisma.amigoOrderItems.findMany({
    where: { userId, productId: String(proId) },
    select: { orderId: true },
  });

  // order_id is a string holding amigo_orders.id
  const orderIds = [
    ...new Set(items.map((i) => parseInt(i.orderId)).filter(Number.isInteger)),
  ];
  if (orderIds.length === 0) {
    return { eligible: false, reason: 'not_purchased' };
  }

  const base = { id: { in: orderIds }, userId };

  // 2. Paid AND delivered
  const completed = await prisma.amigoOrders.findFirst({
    where: {
      ...base,
      AND: [
        { OR: ciEquals('buyGoldPaymentStatus', PAYMENT_PAID_VALUES) },
        { OR: ciEquals('shippingStatus', SHIPPING_DONE_VALUES) },
      ],
    },
    select: { id: true },
  });
  if (completed) return { eligible: true, reason: 'ok' };

  // 3. Not eligible: find out why
  const paidOnly = await prisma.amigoOrders.findFirst({
    where: { ...base, OR: ciEquals('buyGoldPaymentStatus', PAYMENT_PAID_VALUES) },
    select: { id: true },
  });

  return {
    eligible: false,
    reason: paidOnly ? 'shipping_not_completed' : 'payment_not_completed',
  };
};

// ========================================================
// 1. POST: CAN THE USER REVIEW THIS PRODUCT? (logged-in)
// ========================================================
router.post('/ecommerce/can-review', requireWebUserAuth, async (req, res) => {
  try {
    const userId = getAuthUserId(req);
    const { pro_id } = req.body;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (!pro_id) {
      return res.status(400).json({ success: false, message: 'pro_id is required' });
    }

    const [eligibility, existing] = await Promise.all([
      getReviewEligibility(userId, pro_id),
      prisma.productReview.findUnique({
        where: { proId_userId: { proId: String(pro_id), userId } },
        select: { id: true, rating: true, title: true, reviewText: true, images: true },
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        can_review: eligibility.eligible,
        reason: eligibility.reason,
        message: eligibility.eligible ? '' : REASON_MESSAGES[eligibility.reason],
        existing_review: existing,
      },
    });
  } catch (error) {
    console.error('Error checking review eligibility:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// ========================================================
// 2. POST: SUBMIT / UPDATE A REVIEW (paid + delivered buyers only)
// ========================================================
// ========================================================
// POST: SUBMIT / UPDATE A REVIEW (paid + delivered buyers only, photos optional)
// multipart/form-data fields:
//   pro_id, rating, title, review_text
//   images           -> 0..5 files
//   existing_images  -> JSON array of already-saved URLs to KEEP (edit only)
// ========================================================
const cleanupUploadedFiles = async (files = []) => {
  await Promise.all(
    files.map((f) =>
      f?.path ? fs.promises.unlink(f.path).catch(() => {}) : Promise.resolve()
    )
  );
};

const parseList = (val) => {
  if (!val) return [];

  if (Array.isArray(val)) {
    return val.map((item) => String(item).trim()).filter(Boolean);
  }

  const str = String(val).trim();
  if (!str) return [];

  // Handle JSON array string e.g. '["img1.jpg", "img2.jpg"]' or '[]'
  if (str.startsWith("[")) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      // Fall back to comma-separated parsing if invalid JSON
    }
  }

  // Handle single value or comma-separated values
  return str
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

MAX_REVIEW_IMAGES=5
router.post(
  "/ecommerce/add-review",
  requireWebUserAuth,
  uploadFile("ProductReviews", "image").array("images", MAX_REVIEW_IMAGES),
  async (req, res) => {
    try {
      const userId = getAuthUserId(req);
      const { pro_id, rating, title, review_text } = req.body;
      const files = req.files || [];

      // 1. Validations
      if (!userId) {
        return res.status(401).json({ success: false, message: "Unauthorized" });
      }
      if (!pro_id) {
        return res.status(400).json({ success: false, message: "pro_id is required" });
      }
      const numRating = parseInt(rating, 10);
      if (!numRating || numRating < 1 || numRating > 5) {
        return res.status(400).json({
          success: false,
          message: "Rating must be an integer between 1 and 5",
        });
      }
      if (title && String(title).length > 200) {
        return res.status(400).json({
          success: false,
          message: "Title must be 200 characters or fewer",
        });
      }

      // 2. User must exist
      const userExists = await prisma.amigoUsers.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!userExists) {
        return res.status(404).json({ success: false, message: "User not found" });
      }

      // 3. Purchase check: product in a Paid + Delivered order of this user
      const eligibility = await getReviewEligibility(userId, pro_id);
      if (!eligibility.eligible) {
        return res.status(403).json({
          success: false,
          reason: eligibility.reason,
          message: REASON_MESSAGES[eligibility.reason],
        });
      }

      // 4. Work out which old images stay (edit case)
      const existing = await prisma.productReview.findUnique({
        where: { proId_userId: { proId: String(pro_id), userId } },
        select: { images: true },
      });
      const currentImages = existing?.images || [];

      const existingList =
        req.body.existing_images === undefined
          ? null
          : parseList(req.body.existing_images);

      const keepImages =
        existingList === null
          ? currentImages
          : currentImages.filter(
              (img) =>
                existingList.includes(img) ||
                existingList.includes(getProductReviewImageUrl(img))
            );

      if (keepImages.length + files.length > MAX_REVIEW_IMAGES) {
        return res.status(400).json({
          success: false,
          message: `A review can have at most ${MAX_REVIEW_IMAGES} images`,
        });
      }

      // 5. Files are already saved by uploadFile("ProductReviews", "image")
      const newFilenames = files.map((f) => f.filename);
      const finalImages = [...keepImages, ...newFilenames];

      // 6. Create or update (one review per user per product)
      const review = await prisma.productReview.upsert({
        where: { proId_userId: { proId: String(pro_id), userId } },
        update: {
          rating: numRating,
          title: title || "",
          reviewText: review_text || "",
          images: finalImages,
        },
        create: {
          proId: String(pro_id),
          userId,
          rating: numRating,
          title: title || "",
          reviewText: review_text || "",
          images: finalImages,
          isVerifiedBuyer: true,
          status: "1",
        },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              userName: true,
              profilePicture: true,
            },
          },
        },
      });

      // 7. Return response with full image URLs using getProductReviewImageUrl
      return res.status(200).json({
        success: true,
        message: "Review saved successfully",
        data: {
          ...review,
          images: (review.images || []).map(getProductReviewImageUrl),
        },
      });
    } catch (error) {
      console.error("Error saving review:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  }
);
// ========================================================
// 3. POST: GET REVIEWS & SUMMARY (PUBLIC - no auth, all users can see)
// ========================================================
router.post('/ecommerce/get-reviews', async (req, res) => {
  try {
    const { pro_id, page = 1, limit = 10 } = req.body || {};

    if (!pro_id) {
      return res.status(400).json({ success: false, message: 'pro_id is required' });
    }

    const take = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 50);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;
    const where = { proId: String(pro_id), status: '1' };

    const [reviews, stats, breakdown] = await prisma.$transaction([
      prisma.productReview.findMany({
        where,
        include: {
          user: {
            select: { id: true, fullName: true, userName: true, profilePicture: true },
          },
        },
        orderBy: { created: 'desc' },
        skip,
        take,
      }),
      prisma.productReview.aggregate({
        where,
        _avg: { rating: true },
        _count: { rating: true },
      }),
      prisma.productReview.groupBy({
        by: ['rating'],
        where,
        _count: { rating: true },
        orderBy: { rating: 'asc' },
      }),
    ]);

    const ratingBreakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    breakdown.forEach((item) => {
      ratingBreakdown[item.rating] = item._count.rating;
    });

    const totalRecords = stats._count.rating || 0;
    const avgRating = stats._avg.rating ? parseFloat(stats._avg.rating.toFixed(1)) : 0;

    return res.status(200).json({
      success: true,
      data: {
        pro_id: String(pro_id),
        pro_avg_starrating: avgRating,
        pro_review_count: totalRecords,
        rating_breakdown: ratingBreakdown,
        reviews: reviews.map((r) => ({
          id: r.id,
          rating: r.rating,
          title: r.title,
          review_text: r.reviewText,
          images: (r.images || []).map(getProductReviewImageUrl).filter(Boolean),
          is_verified_buyer: r.isVerifiedBuyer,
          created_at: r.created,
          user: {
            id: r.user?.id || null,
            name: r.user?.fullName || r.user?.userName || 'Anonymous',
            profile_picture: r.user?.profilePicture || null,
          },
        })),
        pagination: {
          totalRecords,
          totalPages: Math.ceil(totalRecords / take) || 1,
          currentPage,
          limit: take,
        },
      },
    });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});
/* =====================================================
   EXPORT
===================================================== */

module.exports = router;