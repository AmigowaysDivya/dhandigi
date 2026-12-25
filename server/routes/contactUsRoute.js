const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireWebUserAuth, } = require("../middleware/webAuth");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { requireAppUserAuth } = require("../middleware/mobappAuth")
const { sendNotification } = require("../utils/otpService2");
const { createUserActivity } = require("../utils/userActivity");

router.post("/contact-us/create", async (req, res) => {
  try {
    const {
      user_id,
      fullname,
      email,
      country_code,
      phone,
      subject = null,
      message = null,
      device_diagnostics_info = {},
    } = req.body || {};

    const errors = [];

    // =========================================================
    // VALIDATION
    // =========================================================

    if (!country_code || !String(country_code).trim()) {
      errors.push("country_code is required");
    }

    if (!phone || !String(phone).trim()) {
      errors.push("phone is required");
    }

    if (errors.length) {
      return res.status(422).json({
        success: false,
        errors,
      });
    }

    // =========================================================
    // USER ID
    // =========================================================
    // Token is NOT required.
    //
    // Logged-in frontend:
    //   send user_id
    //
    // Guest frontend:
    //   don't send user_id / send null
    //
    // Therefore:
    //   logged-in -> actual user ID
    //   guest     -> null
    // =========================================================

    let resolvedUserId = null;

    if (
      user_id !== undefined &&
      user_id !== null &&
      String(user_id).trim() !== ""
    ) {
      const parsedUserId = Number(user_id);

      if (Number.isInteger(parsedUserId) && parsedUserId > 0) {
        resolvedUserId = parsedUserId;
      }
    }

    console.log("Contact User ID:", resolvedUserId);

    // =========================================================
    // CREATE CONTACT
    // =========================================================

    const contact = await prisma.amigoContactUs.create({
      data: {
        userId: resolvedUserId,

        fullname: fullname ? String(fullname).trim() : "",

        email: email ? String(email).trim() : "",

        country_code: String(country_code).trim(),

        phone: String(phone).trim(),

        subject: subject ? String(subject).trim() : null,

        message: message ? String(message).trim() : null,

        // Uncomment only if this field exists in Prisma
        // device_diagnostics_info: device_diagnostics_info,
      },
    });

    // =========================================================
    // USER ACTIVITY
    // =========================================================

    if (resolvedUserId) {
      try {
        await createUserActivity({
          activityType: "contact_us_created",
          userId: resolvedUserId,
          source: device_diagnostics_info,
        });
      } catch (activityErr) {
        console.error("Contact us activity failed:", activityErr.message);
      }
    }

    // =========================================================
    // ADMIN NOTIFICATION
    // =========================================================

    try {
      await sendNotification({
        message_type: "template",
        purpose: "admin_contact",

        values: {
          NAME: contact.fullname || "",
          CUSTOMER_ID: String(contact.userId || ""),
          COUNTRY_CODE: contact.country_code || "",
          MOBILE_NUMBER: contact.phone || "",
          EMAIL: contact.email || "",
          SUBJECT: contact.subject || "",
          MESSAGE: contact.message || "",
        },

        userId: null,
        applicationType: "digigold_admin_panel",
        source: device_diagnostics_info,
        sendAdminNotification: true,
        adminOnly: true,
      });
    } catch (notifyErr) {
      console.error("Contact us notification failed:", notifyErr.message);
    }

    // =========================================================
    // SUCCESS
    // =========================================================

    return res.status(201).json({
      success: true,
      message: "Contact request submitted successfully.",
      data: contact,
    });
  } catch (err) {
    console.error("CONTACT US CREATE ERROR:", err);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: err.message,
    });
  }
});

router.post("/contact-us/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      sortField = "",
      sortOrder = "",
      fromDate = null,
      toDate = null,
    } = req.body || {};

    const pageNumber = Math.max(Number(page) || 1, 1);

    const limitNumber = Math.min(Math.max(Number(limit) || 10, 1), 100);

    const skip = (pageNumber - 1) * limitNumber;

    // ─────────────────────────────────────────
    // Search
    // ─────────────────────────────────────────

    const where = {};

    const searchValue = String(search || "").trim();

    if (searchValue) {
      where.OR = [
        {
          fullname: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          email: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          phone: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          subject: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          message: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          userId: Number.isNaN(Number(searchValue))
            ? undefined
            : Number(searchValue),
        },
      ].filter(Boolean);
    }

    // ─────────────────────────────────────────
    // Date Filter
    // ─────────────────────────────────────────

    if (fromDate || toDate) {
      where.createdAt = {};

      if (fromDate) {
        const from = new Date(`${fromDate}T00:00:00`);

        where.createdAt.gte = from;
      }

      if (toDate) {
        const to = new Date(`${toDate}T23:59:59.999`);

        where.createdAt.lte = to;
      }
    }

    // ─────────────────────────────────────────
    // Sorting
    // ─────────────────────────────────────────

    const allowedSortFields = {
      userId: "userId",
      fullname: "fullname",
      phone: "phone",
      email: "email",
      subject: "subject",
      createdAt: "createdAt",
    };

    const orderByField = allowedSortFields[sortField] || "createdAt";

    const orderByDirection = sortOrder === "asc" ? "asc" : "desc";

    // ─────────────────────────────────────────
    // Fetch
    // ─────────────────────────────────────────

    const [contacts, totalCount] = await prisma.$transaction([
      prisma.amigoContactUs.findMany({
        where,
        orderBy: {
          [orderByField]: orderByDirection,
        },
        skip,
        take: limitNumber,
      }),

      prisma.amigoContactUs.count({
        where,
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: contacts,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        totalCount,
        totalPages: Math.ceil(totalCount / limitNumber),
      },
    });
  } catch (err) {
    console.error("CONTACT US LIST ERROR:", err);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: err.message,
    });
  }
});

router.post("/subscriber-create", async (req, res) => {
  try {
    const { subscripMail } = req.body;

    // Validate email
    if (!subscripMail || !String(subscripMail).trim()) {
      return res.status(400).json({
        success: false,
        response: 0,
        message: "Email is required",
      });
    }

    const email = String(subscripMail).trim().toLowerCase();

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        response: 0,
        message: "Please enter a valid email address",
      });
    }

    // Check whether email already exists
    const existingSubscriber = await prisma.amigoSubscribersList.findFirst({
      where: {
        subscripMail: email,
      },
    });

    // Already exists - don't insert
    if (existingSubscriber) {
      return res.status(200).json({
        success: false,
        response: 0,
        message: "This email is already subscribed",
      });
    }

    // New/original email - insert
    const subscriber = await prisma.amigoSubscribersList.create({
      data: {
        subscripMail: email,
        dateAdded: new Date(),
        isResponse: true,
      },
    });

    await sendNotification({
      message_type: "template",
      email: subscripMail,
      purpose: "email_subscription",
      applicationType: "customer_website",
    })

    // await sendNotification({
    //   message_type: "template",
    //   email: subscripMail,
    //   purpose: "email_subscription",
    //   applicationType: "customer_website",
    //   adminOnly: true
    // })

    return res.status(201).json({
      success: true,
      response: 1,
      message: "Subscribed successfully",
      data: subscriber,
    });
  } catch (error) {
    console.error("Subscriber create error:", error);

    return res.status(500).json({
      success: false,
      response: 0,
      message: "Something went wrong while subscribing",
      error: error.message,
    });
  }
});

router.post("/subscribers/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      sortField = "",
      sortOrder = "",
      fromDate = null,
      toDate = null,
    } = req.body || {};

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.min(Math.max(Number(limit) || 10, 1), 100);
    const skip = (pageNumber - 1) * limitNumber;

    // ─────────────────────────────────────────
    // Search by subscriber email
    // ─────────────────────────────────────────

    const where = {};
    const searchValue = String(search || "").trim();

    if (searchValue) {
      where.subscripMail = {
        contains: searchValue,
        mode: "insensitive",
      };
    }

    // ─────────────────────────────────────────
    // Date Filter (IST calendar dates)
    // ─────────────────────────────────────────

    const getISTDateStart = (dateValue) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateValue))) {
        throw new Error("Invalid date format. Use YYYY-MM-DD.");
      }

      const date = new Date(`${dateValue}T00:00:00+05:30`);

      if (
        Number.isNaN(date.getTime()) ||
        date.toLocaleDateString("en-CA", {
          timeZone: "Asia/Kolkata",
        }) !== dateValue
      ) {
        throw new Error(`Invalid date: ${dateValue}`);
      }

      return date;
    };

    if (fromDate || toDate) {
      where.dateAdded = {};

      if (fromDate) {
        where.dateAdded.gte = getISTDateStart(fromDate);
      }

      if (toDate) {
        const toDateStart = getISTDateStart(toDate);
        where.dateAdded.lt = new Date(
          toDateStart.getTime() + 24 * 60 * 60 * 1000,
        );
      }

      if (fromDate && toDate) {
        if (getISTDateStart(fromDate) > getISTDateStart(toDate)) {
          return res.status(400).json({
            success: false,
            message: "From date cannot be later than to date.",
          });
        }
      }
    }

    // ─────────────────────────────────────────
    // Sorting
    // ─────────────────────────────────────────

    const allowedSortFields = {
      id: "id",
      subscripMail: "subscripMail",
      dateAdded: "dateAdded",
      isResponse: "isResponse",
    };

    const orderByField = allowedSortFields[sortField] || "dateAdded";
    const orderByDirection = sortOrder === "asc" ? "asc" : "desc";

    // ─────────────────────────────────────────
    // Fetch
    // ─────────────────────────────────────────

    const [subscribers, totalCount] = await prisma.$transaction([
      prisma.amigoSubscribersList.findMany({
        where,
        orderBy: {
          [orderByField]: orderByDirection,
        },
        skip,
        take: limitNumber,
      }),

      prisma.amigoSubscribersList.count({
        where,
      }),
    ]);

    // Format DateTime values as IST for response
    const formattedSubscribers = subscribers.map((subscriber) => ({
      ...subscriber,
      dateAdded: subscriber.dateAdded
        ? subscriber.dateAdded.toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
          })
        : null,
    }));

    return res.status(200).json({
      success: true,
      data: formattedSubscribers,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        totalCount,
        totalPages: Math.ceil(totalCount / limitNumber),
      },
    });
  } catch (err) {
    console.error("SUBSCRIBERS LIST ERROR:", err);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: err.message,
    });
  }
});

module.exports = router;
