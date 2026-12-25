// const express = require("express");

// const router = express.Router();
// const prisma = require("../prisma");

// // ======================================================
// // HELPERS 
// // ======================================================

// function cleanString(value) {
//   if (value === undefined || value === null) {
//     return "";
//   }
//   return String(value).trim();
// }

// /**
//  * Middleware to require login for wishlist routes.
//  * Wishlist requires an authenticated userId; guests cannot use wishlist.
//  */
// function requireWishlistLogin(req, res, next) {
//   if (!req.session.userId) {
//     return res.status(401).json({
//       success: false,
//       message: "Please login to use wishlist",
//     });
//   }
//   next();
// }

// // ======================================================
// // POST /wishlist/add
// // Add item to wishlist (requires login)
// // ======================================================

// router.post("/add", requireWishlistLogin, async (req, res) => {
//   try {
//     const userId = req.session.userId;
//     const pId = req.body.pId ? Number(req.body.pId) : null;
//     const shopId = req.body.shopId ? Number(req.body.shopId) : null;
//     const favorite = cleanString(req.body.favorite);

//     // Validation
//     if (!pId) {
//       return res.status(400).json({
//         success: false,
//         message: "Product ID (pId) is required",
//       });
//     }

//     // Check if already favorited
//     const existing = await prisma.amigoFavorite.findFirst({
//       where: {
//         userId,
//         pId,
//       },
//     });

//     if (existing) {
//       return res.status(409).json({
//         success: false,
//         message: "This product is already in your wishlist",
//       });
//     }

//     // Create favorite entry
//     const favoriteEntry = await prisma.amigoFavorite.create({
//       data: {
//         userId,
//         pId,
//         shopId,
//         favorite: favorite || "1",
//         time: new Date(),
//       },
//     });

//     return res.status(201).json({
//       success: true,
//       message: "Item added to wishlist",
//       data: favoriteEntry,
//     });
//   } catch (error) {
//     console.error("WISHLIST ADD ERROR:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Unable to add item to wishlist",
//     });
//   }
// });

// // ======================================================
// // POST /wishlist/remove/:id
// // Remove item from wishlist (requires login)
// // ======================================================

// router.post("/remove/:id", requireWishlistLogin, async (req, res) => {
//   try {
//     const userId = req.session.userId;
//     const favoriteId = Number(req.params.id);

//     if (!favoriteId) {
//       return res.status(400).json({
//         success: false,
//         message: "Wishlist item ID is required",
//       });
//     }

//     // Fetch the wishlist item to verify ownership
//     const favorite = await prisma.amigoFavorite.findUnique({
//       where: { id: favoriteId },
//     });

//     if (!favorite) {
//       return res.status(404).json({
//         success: false,
//         message: "Wishlist item not found",
//       });
//     }

//     // Verify ownership
//     if (favorite.userId !== userId) {
//       return res.status(403).json({
//         success: false,
//         message: "You do not have permission to remove this item",
//       });
//     }

//     await prisma.amigoFavorite.delete({
//       where: { id: favoriteId },
//     });

//     return res.status(200).json({
//       success: true,
//       message: "Item removed from wishlist",
//     });
//   } catch (error) {
//     console.error("WISHLIST REMOVE ERROR:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Unable to remove item from wishlist",
//     });
//   }
// });

// // ======================================================
// // POST /wishlist
// // Get all wishlist items for current user (requires login)
// // ======================================================

// router.post("/", requireWishlistLogin, async (req, res) => {
//   try {
//     const userId = req.session.userId;

//     const favoriteItems = await prisma.amigoFavorite.findMany({
//       where: { userId },
//       orderBy: { time: "desc" },
//     });

//     return res.status(200).json({
//       success: true,
//       message: "Wishlist retrieved",
//       data: favoriteItems,
//     });
//   } catch (error) {
//     console.error("WISHLIST GET ERROR:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Unable to retrieve wishlist",
//     });
//   }
// });

// // ======================================================
// // POST /wishlist/check/:pId
// // Check if a product is in wishlist (requires login)
// // ======================================================

// router.post("/check/:pId", requireWishlistLogin, async (req, res) => {
//   try {
//     const userId = req.session.userId;
//     const pId = Number(req.params.pId);

//     if (!pId) {
//       return res.status(400).json({
//         success: false,
//         message: "Product ID (pId) is required",
//       });
//     }

//     const favorite = await prisma.amigoFavorite.findFirst({
//       where: {
//         userId,
//         pId,
//       },
//     });

//     return res.status(200).json({
//       success: true,
//       message: "Wishlist check completed",
//       data: {
//         isFavorite: !!favorite,
//         favorite: favorite || null,
//       },
//     });
//   } catch (error) {
//     console.error("WISHLIST CHECK ERROR:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Unable to check wishlist",
//     });
//   }
// });

// // ======================================================
// // EXPORTS
// // ======================================================

// module.exports = router;



const express = require("express");

const router = express.Router();
const prisma = require("../prisma");

// ======================================================
// HELPERS
// ======================================================

function cleanString(value) {
  if (value === undefined || value === null) {
    return "";
  }
  return String(value).trim();
}

function toNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function getWishlistIdentity(body) {
  const userId = cleanString(body.userId);
  const tmpWishlistId = cleanString(body.tmpWishlistId);

  return {
    userId: userId || null,
    tmpWishlistId: tmpWishlistId || null,
  };
}

function hasWishlistAccess(favoriteItem, requestUserId, requestTmpWishlistId) {
  if (requestUserId && favoriteItem.userId === requestUserId) {
    return true;
  }

  if (
    requestTmpWishlistId &&
    favoriteItem.tmpWishlistId === requestTmpWishlistId
  ) {
    return true;
  }

  return false;
}

// ======================================================
// POST /wishlist/toggle
// Add if not present, remove if present (guest or logged-in)
// ======================================================

router.post("/wishlist/toggle", async (req, res) => {
  try {
    const { userId, tmpWishlistId } = getWishlistIdentity(req.body);

    if (!userId && !tmpWishlistId) {
      return res.status(400).json({
        success: false,
        message: "User ID or Guest Wishlist ID is required",
      });
    }

    const pId = cleanString(req.body.pId);

    if (!pId) {
      return res.status(400).json({
        success: false,
        message: "Product ID (pId) is required",
      });
    }

    const shopId =
      req.body.shopId !== undefined && req.body.shopId !== null
        ? Number(req.body.shopId)
        : null;

    const productName = cleanString(req.body.productName);
    const price = toNumber(req.body.price);
    const image = cleanString(req.body.image);
    const favorite = cleanString(req.body.favorite) || "1";

    const identityWhere = userId ? { userId } : { tmpWishlistId };

    console.log(
      "[WISHLIST TOGGLE] userId:",
      userId,
      "tmpWishlistId:",
      tmpWishlistId,
      "pId:",
      pId
    );

    const existing = await prisma.amigoWishlist.findFirst({
      where: {
        ...identityWhere,
        pId,
      },
    });

    if (existing) {
      await prisma.amigoWishlist.delete({
        where: { id: existing.id },
      });

      return res.status(200).json({
        success: true,
        message: "Item removed from wishlist",
        data: { isFavorite: false, pId },
      });
    }

    const favoriteEntry = await prisma.amigoWishlist.create({
      data: {
        userId: userId || null,
        tmpWishlistId: tmpWishlistId || null,
        pId,
        shopId,
        productName: productName || null,
        price: price || null,
        image: image || null,
        favorite,
        time: new Date(),
      },
    });

    return res.status(201).json({
      success: true,
      message: "Item added to wishlist",
      data: { isFavorite: true, item: favoriteEntry },
    });
  } catch (error) {
    console.error("[WISHLIST TOGGLE ERROR]", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update wishlist",
      error:
        process.env.NODE_ENV !== "production" ? error.message : undefined,
    });
  }
});

// ======================================================
// POST /wishlist/remove/:id
// ======================================================

router.post("/wishlist/remove/:id", async (req, res) => {
  try {
    const { userId, tmpWishlistId } = getWishlistIdentity(req.body);
    const favoriteId = Number(req.params.id);

    if (!userId && !tmpWishlistId) {
      return res.status(400).json({
        success: false,
        message: "User ID or Guest Wishlist ID is required",
      });
    }

    if (!Number.isInteger(favoriteId) || favoriteId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid wishlist item ID is required",
      });
    }

    const favorite = await prisma.amigoWishlist.findUnique({
      where: { id: favoriteId },
    });

    if (!favorite) {
      return res.status(404).json({
        success: false,
        message: "Wishlist item not found",
      });
    }

    if (!hasWishlistAccess(favorite, userId, tmpWishlistId)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to remove this item",
      });
    }

    await prisma.amigoWishlist.delete({
      where: { id: favoriteId },
    });

    return res.status(200).json({
      success: true,
      message: "Item removed from wishlist",
    });
  } catch (error) {
    console.error("[WISHLIST REMOVE ERROR]", error);

    return res.status(500).json({
      success: false,
      message: "Unable to remove item from wishlist",
    });
  }
});

// ======================================================
// POST /wishlist
// (mounted under app.use("/wishlist", router) — this is the list route)
// ======================================================

router.post("/wishlist/", async (req, res) => {
  try {
    const { userId, tmpWishlistId } = getWishlistIdentity(req.body);

    if (!userId && !tmpWishlistId) {
      return res.status(200).json({
        success: true,
        message: "Wishlist retrieved",
        data: [],
      });
    }

    const favoriteItems = await prisma.amigoWishlist.findMany({
      where: userId ? { userId } : { tmpWishlistId },
      orderBy: { time: "desc" },
    });

    return res.status(200).json({
      success: true,
      message: "Wishlist retrieved",
      data: favoriteItems,
    });
  } catch (error) {
    console.error("[WISHLIST GET ERROR]", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve wishlist",
      error:
        process.env.NODE_ENV !== "production" ? error.message : undefined,
    });
  }
});

// ======================================================
// POST /wishlist/check
// Check if a product is in the wishlist (guest or logged-in)
// ======================================================

router.post("/wishlist/check", async (req, res) => {
  try {
    const { userId, tmpWishlistId } = getWishlistIdentity(req.body);
    const pId = cleanString(req.body.pId);

    if (!pId) {
      return res.status(400).json({
        success: false,
        message: "Product ID (pId) is required",
      });
    }

    if (!userId && !tmpWishlistId) {
      return res.status(200).json({
        success: true,
        message: "Wishlist check completed",
        data: { isFavorite: false, favorite: null },
      });
    }

    const identityWhere = userId ? { userId } : { tmpWishlistId };

    const favorite = await prisma.amigoWishlist.findFirst({
      where: {
        ...identityWhere,
        pId,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Wishlist check completed",
      data: {
        isFavorite: !!favorite,
        favorite: favorite || null,
      },
    });
  } catch (error) {
    console.error("[WISHLIST CHECK ERROR]", error);

    return res.status(500).json({
      success: false,
      message: "Unable to check wishlist",
    });
  }
});

// ======================================================
// POST /wishlist/merge
// Merge guest wishlist (tmpWishlistId) into logged-in user's wishlist
// ======================================================

router.post("/wishlist/merge", async (req, res) => {
  try {
    const userId = cleanString(req.body.userId);
    const tmpWishlistId = cleanString(req.body.tmpWishlistId);

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    }

    if (!tmpWishlistId) {
      return res.status(400).json({
        success: false,
        message: "Guest Wishlist ID is required",
      });
    }

    let mergedCount = 0;

    await prisma.$transaction(
      async (tx) => {
        const guestRows = await tx.amigoWishlist.findMany({
          where: { tmpWishlistId },
        });

        for (const guestRow of guestRows) {
          const existingUserRow = await tx.amigoWishlist.findFirst({
            where: {
              userId,
              pId: guestRow.pId,
            },
          });

          if (existingUserRow) {
            // Already favorited by this user — drop the guest duplicate.
            await tx.amigoWishlist.delete({
              where: { id: guestRow.id },
            });
          } else {
            await tx.amigoWishlist.update({
              where: { id: guestRow.id },
              data: {
                userId,
                tmpWishlistId: null,
              },
            });
          }

          mergedCount += 1;
        }
      },
      { timeout: 15000 }
    );

    return res.status(200).json({
      success: true,
      message: "Wishlist merged",
      data: { mergedCount },
    });
  } catch (error) {
    console.error("[WISHLIST MERGE ERROR]", error);

    return res.status(500).json({
      success: false,
      message: "Unable to merge wishlist",
      error:
        process.env.NODE_ENV !== "production" ? error.message : undefined,
    });
  }
});

// ======================================================
// EXPORTS
// ======================================================

module.exports = router;