const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const metalRatesRoute = require("./metalRatesRoute");
const { calculatePrice } = require("../lib/priceCalculator");
const { requireWebUserAuth } = require("../middleware/webAuth");

const PURITY_INPUT_MAP = {
  hk: "18K",
  "916": "22K",
};

function normalizePurity(rawValue, fallback = "22K") {
  const raw = cleanString(rawValue).toLowerCase();
  if (!raw) return fallback;
  return PURITY_INPUT_MAP[raw] || cleanString(rawValue);
}

const getMetalRates = metalRatesRoute.getMetalRates;
function cleanString(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function toNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function getCartIdentity(body) {
  const rawUserId = body.userId;
  const tmpCartId = cleanString(body.tmpCartId);
  let userId = null;
  if (
    rawUserId !== undefined &&
    rawUserId !== null &&
    rawUserId !== ""
  ) {
    const parsedUserId = Number(rawUserId);

    if (Number.isInteger(parsedUserId) && parsedUserId > 0) {
      userId = parsedUserId;
    }
  }
  return {
    userId,
    tmpCartId: tmpCartId || null,
  };
}

function hasCartAccess(cartItem, requestUserId, requestTmpCartId) {
  if (requestUserId && cartItem.userId === requestUserId) {
    return true;
  }

  if (requestTmpCartId && cartItem.tmpCartId === requestTmpCartId) {
    return true;
  }

  return false;
}

async function getLiveCartPriceFromRow(row) {
  const weight = toNumber(row.weight);
  const metalType = cleanString(row.metalType || "gold");
  const purity = normalizePurity(row.purity, "22K");
  const makingCharges = toNumber(row.makingCharges);
  const makingChargeType = cleanString(row.makingChargeType || "flat");
  const normalizedRates = await getMetalRates();

  const priceData = calculatePrice({
    weight,
    metalType,
    purity,
    makingCharges,
    makingChargeType,
    gstPercent: Number(process.env.GST_PERCENT || 3),
    normalizedRates,
  });

  if (priceData.error) {
    return {
      error: priceData.error,
      price: Number(row.price || 0),
      indtotal: Number(row.indtotal || 0),
      total: Number(row.total || 0),
    };
  }

  const unitPrice = Number(priceData.total);
  const quantity = Number(row.quantity || 1);
  const indtotal = unitPrice * quantity;
  const total =
    indtotal -
    Number(row.discountAmount || 0) +
    Number(row.productShippingCost || 0) +
    Number(row.productTaxCost || 0);

  return {
    error: null,
    price: unitPrice,
    indtotal,
    total,
  };
}


router.post("/cart-add", async (req, res) => {
  try {
    const { userId, tmpCartId } = getCartIdentity(req.body);
    console.log("UserId:",userId)
    console.log("tmpCartId",tmpCartId)

    if (!userId && !tmpCartId) {
      return res.status(400).json({
        success: false,
        message: "User ID or Guest Cart ID is required",
      });
    }

    const productId = cleanString(req.body.productId);
    const productName = cleanString(req.body.productName);

    if (!productId || !productName) {
      return res.status(400).json({
        success: false,
        message: "Product ID and product name are required",
      });
    }

    const quantity = Number(req.body.quantity ?? 1);

    if (!Number.isFinite(quantity) || quantity <= 0) {
      return res.status(400).json({
        success: false,
        message: "Quantity must be greater than 0",
      });
    }

    // Basic product details from frontend
    const weight = Number(req.body.weight);
    const metalType = cleanString(req.body.metalType || "gold");
    const purity = cleanString(req.body.purity || "22K");
    const makingCharges = Number(req.body.makingCharges ?? 0);
    const makingChargeType = cleanString(
      req.body.makingChargeType || "flat"
    );

    const attributeValues = cleanString(req.body.attributeValues);
    const discountAmount = Number(req.body.discountAmount ?? 0);
    const shippingCost = Number(req.body.shippingCost ?? 0);
    const productShippingCost = Number(
      req.body.productShippingCost ?? 0
    );
    const tax = Number(req.body.tax ?? 0);
    const productTaxCost = Number(req.body.productTaxCost ?? 0);

    // IMPORTANT: Use frontend prices directly.
    const unitPrice = Number(req.body.price ?? 0);
    const indtotal = Number(
      req.body.indtotal ?? unitPrice * quantity
    );

    // finalPrice takes priority when supplied.
    const total = Number(
      req.body.finalPrice ??
      req.body.total ??
      (
        indtotal -
        discountAmount +
        productShippingCost +
        productTaxCost
      )
    );

    if (
      !Number.isFinite(unitPrice) ||
      !Number.isFinite(indtotal) ||
      !Number.isFinite(total)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid price values",
      });
    }

    console.log("[CART ADD PAYLOAD PRICES]", {
      price: unitPrice,
      indtotal,
      finalPrice: req.body.finalPrice,
      total,
      quantity,
      weight,
      purity,
    });

    const cartWhere = userId
      ? { userId, productId, weight, attributeValues }
      : { tmpCartId, productId, weight, attributeValues };

    const existingItem = await prisma.amigoShoppingCarts.findFirst({
      where: cartWhere,
    });

    if (existingItem) {
      // Keep the incoming frontend price. Do not recalculate.
      const updatedItem = await prisma.amigoShoppingCarts.update({
        where: { id: existingItem.id },
        data: {
          productName,
          sellId: cleanString(req.body.sellId),
          metalType,
          purity,
          makingCharges,
          makingChargeType,
          price: unitPrice,
          quantity,
          discountAmount,
          indtotal,
          total,
          isCouponUsed: cleanString(req.body.isCouponUsed) || "0",
          couponID: Number(req.body.couponID ?? 0),
          couponCode: cleanString(req.body.couponCode),
          coupontype: cleanString(req.body.coupontype),
          cateId: cleanString(req.body.cateId),
          shippingCost,
          productShippingCost,
          tax,
          productTaxCost,
          itemType: cleanString(req.body.itemType) || "product",
          modified: new Date(),
        },
      });
      console.log("updatedItem:",updatedItem)
      return res.status(200).json({
        success: true,
        message: "Cart item updated with frontend prices",
        data: updatedItem,
      });
    }

    const cartItem = await prisma.amigoShoppingCarts.create({
      data: {
        userId: userId || null,
        tmpCartId: tmpCartId || null,
        sellId: cleanString(req.body.sellId),
        productId,
        productName,
        weight,
        metalType,
        purity,
        makingCharges,
        makingChargeType,
        price: unitPrice,
        quantity,
        discountAmount,
        indtotal,
        total,
        isCouponUsed: cleanString(req.body.isCouponUsed) || "0",
        couponID: Number(req.body.couponID ?? 0),
        couponCode: cleanString(req.body.couponCode),
        coupontype: cleanString(req.body.coupontype),
        cateId: cleanString(req.body.cateId),
        shippingCost,
        productShippingCost,
        tax,
        productTaxCost,
        attributeValues,
        itemType: cleanString(req.body.itemType) || "product",
        created: new Date(),
        modified: new Date(),
      },
    });
    console.log("cartItem:",cartItem)
    return res.status(201).json({
      success: true,
      message: "Item added to cart using frontend prices",
      data: cartItem,
    });
  } catch (error) {
    console.error("[CART ADD ERROR]", error);

    return res.status(500).json({
      success: false,
      message: "Unable to add item to cart",
      error:
        process.env.NODE_ENV !== "production"
          ? error.message
          : undefined,
    });
  }
});


router.post("/cart/update/:id", async (req, res) => {
  try {
    const { userId, tmpCartId } = getCartIdentity(req.body);
    const cartId = Number(req.params.id);

    if (!userId && !tmpCartId) {
      return res.status(400).json({
        success: false,
        message: "User ID or Guest Cart ID is required",
      });
    }

    if (!Number.isInteger(cartId) || cartId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid Cart ID is required",
      });
    }

    const cartItem = await prisma.amigoShoppingCarts.findUnique({
      where: { id: cartId },
    });

    if (!cartItem) {
      return res.status(404).json({
        success: false,
        message: "Cart item not found",
      });
    }

    if (!hasCartAccess(cartItem, userId, tmpCartId)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update this item",
      });
    }

    const updateData = {
      modified: new Date(),
    };

    if (req.body.quantity !== undefined) {
      const quantity = Number(req.body.quantity);

      if (!Number.isFinite(quantity) || quantity <= 0) {
        return res.status(400).json({
          success: false,
          message: "Quantity must be greater than 0",
        });
      }

      updateData.quantity = quantity;
    }

    if (req.body.price !== undefined) {
      updateData.price = toNumber(req.body.price);
    }

    if (req.body.total !== undefined) {
      updateData.total = toNumber(req.body.total);
    }

    if (req.body.indtotal !== undefined) {
      updateData.indtotal = toNumber(req.body.indtotal);
    }

    if (req.body.weight !== undefined) {
      updateData.weight = toNumber(req.body.weight);
    }

    if (req.body.metalType !== undefined) {
      updateData.metalType = cleanString(req.body.metalType);
    }

    if (req.body.purity !== undefined) {
      updateData.purity = normalizePurity(req.body.purity, "22K");
    }

    if (req.body.makingCharges !== undefined) {
      updateData.makingCharges = toNumber(req.body.makingCharges);
    }

    if (req.body.makingChargeType !== undefined) {
      updateData.makingChargeType = cleanString(req.body.makingChargeType);
    }

    const updatedItem = await prisma.amigoShoppingCarts.update({
      where: { id: cartId },
      data: updateData,
    });

    return res.status(200).json({
      success: true,
      message: "Cart item updated",
      data: updatedItem,
    });
  } catch (error) {
    console.error("[CART UPDATE ERROR]", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update cart item",
      error:
        process.env.NODE_ENV !== "production" ? error.message : undefined,
    });
  }
});

// ======================================================
// POST /cart/remove/:id
// ======================================================
router.post("/cart/remove/:id", async (req, res) => {
  try {
    const { userId, tmpCartId } = getCartIdentity(req.body);
    const cartId = Number(req.params.id);

    if (!userId && !tmpCartId) {
      return res.status(400).json({
        success: false,
        message: "User ID or Guest Cart ID is required",
      });
    }

    if (!Number.isInteger(cartId) || cartId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid Cart ID is required",
      });
    }

    const cartItem = await prisma.amigoShoppingCarts.findUnique({
      where: { id: cartId },
    });

    if (!cartItem) {
      return res.status(404).json({
        success: false,
        message: "Cart item not found",
      });
    }

    if (!hasCartAccess(cartItem, userId, tmpCartId)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to remove this item",
      });
    }

    await prisma.amigoShoppingCarts.delete({
      where: { id: cartId },
    });

    return res.status(200).json({
      success: true,
      message: "Item removed from cart",
    });
  } catch (error) {
    console.error("[CART REMOVE ERROR]", error);

    return res.status(500).json({
      success: false,
      message: "Unable to remove item from cart",
    });
  }
});

// ======================================================
// POST /cart-list
// ======================================================
router.post("/cart-list", async (req, res) => {
  try {
    const { userId, tmpCartId } = getCartIdentity(req.body);
    console.log("User Id:",userId)
    console.log("tmpCardId:",tmpCartId)
    // Validate cart identity
    if (!userId && !tmpCartId) {
      return res.status(200).json({
        success: true,
        message: "Cart retrieved",
        data: [],
      });
    }

    // Fetch saved cart records
    const cartItems = await prisma.amigoShoppingCarts.findMany({
      where: userId ? { userId } : { tmpCartId },
      orderBy: { created: "desc" },
    });
    console.log("cartItems:",cartItems)
    // Return database values directly.
    // Do not call getLiveCartPriceFromRow().
    // Do not overwrite stored prices with live metal rates.
    const hydratedItems = cartItems.map((item) => ({
      ...item,

      price: item.price,
      indtotal: item.indtotal,
      total: item.total,
      productTaxCost: item.productTaxCost,

      priceError: false,
    }));
    console.log("hydratedItem:",hydratedItems)
    return res.status(200).json({
      success: true,
      message: "Cart retrieved",
      data: hydratedItems,
    });
  } catch (error) {
    console.error("[CART GET ERROR]", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve cart",
      error:
        process.env.NODE_ENV !== "production"
          ? error.message
          : undefined,
    });
  }
});

// ======================================================
// POST /cart/merge
// ======================================================
router.post("/cart/merge", async (req, res) => {
  try {
    const userId = req.body.id;
    const tmpCartId = cleanString(req.body.tmpCartId);

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    }

    if (!tmpCartId) {
      return res.status(400).json({
        success: false,
        message: "Guest Cart ID is required",
      });
    }

    const guestRows = await prisma.amigoShoppingCarts.findMany({
      where: { tmpCartId },
    });

    let mergedCount = 0;

    await prisma.$transaction(async (tx) => {
      for (const guestRow of guestRows) {
        const existingUserRow = await tx.amigoShoppingCarts.findFirst({
          where: {
            userId,
            productId: guestRow.productId,
            attributeValues: guestRow.attributeValues,
          },
        });

        if (existingUserRow) {
          const mergedPricing = calculatePrice({
            weight: toNumber(existingUserRow.weight || guestRow.weight),
            metalType: cleanString(existingUserRow.metalType || guestRow.metalType),
            purity: cleanString(existingUserRow.purity || guestRow.purity),
            makingCharges: toNumber(
              existingUserRow.makingCharges || guestRow.makingCharges
            ),
            makingChargeType: cleanString(
              existingUserRow.makingChargeType || guestRow.makingChargeType || "flat"
            ),
            gstPercent: Number(process.env.GST_PERCENT || 3),
            normalizedRates: await getMetalRates(),
          });

          if (mergedPricing.error) {
            throw new Error(mergedPricing.error);
          }

          const newQuantity = Number(existingUserRow.quantity) + Number(guestRow.quantity);
          const newPrice = Number(mergedPricing.total);
          const newIndtotal = newPrice * newQuantity;
          const newTotal =
            newIndtotal -
            Number(existingUserRow.discountAmount || guestRow.discountAmount) +
            Number(existingUserRow.productShippingCost || guestRow.productShippingCost) +
            Number(existingUserRow.productTaxCost || guestRow.productTaxCost);

          await tx.amigoShoppingCarts.update({
            where: { id: existingUserRow.id },
            data: {
              price: newPrice,
              quantity: newQuantity,
              indtotal: newIndtotal,
              total: newTotal,
              modified: new Date(),
            },
          });

          await tx.amigoShoppingCarts.delete({
            where: { id: guestRow.id },
          });
        } else {
          await tx.amigoShoppingCarts.update({
            where: { id: guestRow.id },
            data: {
              userId,
              tmpCartId: null,
              modified: new Date(),
            },
          });
        }

        mergedCount += 1;
      }
    });

    return res.status(200).json({
      success: true,
      message: "Cart merged",
      data: { mergedCount },
    });
  } catch (error) {
    console.error("[CART MERGE ERROR]", error);

    return res.status(500).json({
      success: false,
      message: "Unable to merge cart",
      error:
        process.env.NODE_ENV !== "production" ? error.message : undefined,
    });
  }
});

// ======================================================
// POST /cart/clear
// ======================================================
router.post("/cart/clear", async (req, res) => {
  try {
    const { userId, tmpCartId } = getCartIdentity(req.body);

    if (!userId && !tmpCartId) {
      return res.status(400).json({
        success: false,
        message: "User ID or Guest Cart ID is required",
      });
    }

    const deleteResult = await prisma.amigoShoppingCarts.deleteMany({
      where: userId ? { userId } : { tmpCartId },
    });

    return res.status(200).json({
      success: true,
      message: "Cart cleared",
      data: { deletedCount: deleteResult.count },
    });
  } catch (error) {
    console.error("[CART CLEAR ERROR]", error);

    return res.status(500).json({
      success: false,
      message: "Unable to clear cart",
    });
  }
});

module.exports = router;