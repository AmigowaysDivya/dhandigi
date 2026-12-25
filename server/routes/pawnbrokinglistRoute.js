const express = require("express");
const prisma = require("../prisma.js");

const router = express.Router();

// ============================================================
// PAWN BROKING LIST
// ============================================================

router.post("/pawn-broking-list", async (req, res) => {
  try {
    const { user_id, userId } = req.body || {};

    const id = Number(user_id || userId);

    // ----------------------------------------------------------
    // VALIDATION
    // ----------------------------------------------------------
    if (!id) {
      return res.status(400).json({
        text: "Failed",
        message: "user_id is required",
        data: {},
      });
    }

    // ----------------------------------------------------------
    // CHECK USER
    // ----------------------------------------------------------
    const user = await prisma.amigoUsers.findUnique({
      where: {
        id,
      },
    });

    if (!user) {
      return res.status(401).json({
        text: "Failed",
        message: "Invalid credentials",
        data: {},
      });
    }

    // ----------------------------------------------------------
    // GET PAWN LOANS
    // ----------------------------------------------------------
    const pawnBrokings =
      await prisma.amigoPawnBrokingLoans.findMany({
        where: {
          userId: id,
        },
        orderBy: {
          id: "desc",
        },
      });

    // ----------------------------------------------------------
    // DATE FORMAT
    // ----------------------------------------------------------
    const formatDate = (date) => {
      if (!date) return "";

      const parsedDate = new Date(date);

      if (Number.isNaN(parsedDate.getTime())) {
        return date;
      }

      return parsedDate.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    };

    // ----------------------------------------------------------
    // UC FIRST
    // ----------------------------------------------------------
    const ucfirst = (value) => {
      if (!value) return "";

      const stringValue = String(value);

      return (
        stringValue.charAt(0).toUpperCase() +
        stringValue.slice(1)
      );
    };

    // ----------------------------------------------------------
    // CREATE LIST
    // ----------------------------------------------------------
    const list = pawnBrokings.map((value) => {
      const loanAmount = Number(value.loanAmount || 0);

      const interestRate = Number(
        value.interestRate || 0
      );

      const maturityAmount = Number(
        value.maturityAmount || 0
      );

      // Same calculation as PHP:
      // loan_amount * (interest_rate / 100)
      const calculatedInterestAmount =
        loanAmount * (interestRate / 100);

      // Currently no payment table/model was provided.
      const paidAmount = 0;

      const toPay =
        maturityAmount - paidAmount;

      return {
        id: value.id,

        pawn_order_no: value.pawnOrderNo,

        loan_amount: value.loanAmount,

        maturity_amount: value.maturityAmount,

        weight: String(value.weight || "0"),

        interest_amount:
          value.interestAmount ??
          String(calculatedInterestAmount),

        interest_rate: value.interestRate,

        interest: value.interestRate,

        loan_date: formatDate(value.loanDate),

        maturity_date: formatDate(value.maturityDate),

        status: ucfirst(value.status),

        paid_amount: String(paidAmount),

        type: `${value.type || ""} ${value.metal || ""}`.trim(),

        to_pay: String(toPay),
      };
    });

    // ----------------------------------------------------------
    // RESPONSE
    // ----------------------------------------------------------
    return res.status(200).json({
      text: "Success",
      message: "Fetched successfully",
      data: {
        list_data: list,
      },
    });
  } catch (error) {
    console.error("pawn-broking-list error:", error);

    return res.status(500).json({
      text: "Failed",
      message: "Something went wrong",
      error: error.message,
      data: {},
    });
  }
});

module.exports = router;