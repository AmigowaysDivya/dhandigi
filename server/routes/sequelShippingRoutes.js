const prisma = require("../prisma");
const express = require("express");
const router = express.Router();

const { sequelRequest } = require("../utils/sequelService");
const { requireAdminAuth } = require("../middleware/adminAuth");

// Check Sequel delivery serviceability
router.post(
  "/admin/sequel/check-serviceability",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { pin_code } = req.body;

      if (!pin_code) {
        return res.status(400).json({
          success: false,
          message: "Delivery pincode is required.",
        });
      }

      const pincode = String(pin_code).trim();

      if (!/^\d{6}$/.test(pincode)) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid 6-digit pincode.",
        });
      }

      const result = await sequelRequest("/api/checkServiceability", {
        pin_code: pincode,
      });

      if (String(result?.status) !== "true") {
        return res.status(200).json({
          success: false,
          message: result?.message || "Delivery is not serviceable.",
          data: result?.data || null,
          sequel_response: result,
        });
      }

      return res.status(200).json({
        success: true,
        message: result?.message || "Pincode is serviceable.",
        data: result?.data || {},
      });
    } catch (error) {
      console.error("Sequel serviceability error:", error);

      return res.status(500).json({
        success: false,
        message: error.message || "Unable to check serviceability.",
      });
    }
  },
);

// Helpers
const parseAddress = (value) => {
  if (!value) return {};

  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;

    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
};

const toPositiveNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

router.post(
  "/admin/sequel/create-shipment",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        order_id,
        fromStoreCode,
        pickUpDate,
        pickUpTime,
        no_of_packages,
        gross_weight,
        boxes,
        remark,
        invoice,
      } = req.body;

      // 1. Validate required admin inputs
      if (!order_id) {
        return res.status(400).json({
          success: false,
          message: "order_id is required.",
        });
      }

      if (!fromStoreCode) {
        return res.status(400).json({
          success: false,
          message: "Sequel pickup store code is required.",
        });
      }

      const packageCount = Number(no_of_packages);

      if (!Number.isInteger(packageCount) || packageCount < 1) {
        return res.status(400).json({
          success: false,
          message: "no_of_packages must be a positive integer.",
        });
      }

      const grossWeight = toPositiveNumber(gross_weight);

      if (!grossWeight) {
        return res.status(400).json({
          success: false,
          message: "Valid gross_weight in grams is required.",
        });
      }

      if (!Array.isArray(boxes) || boxes.length !== packageCount) {
        return res.status(400).json({
          success: false,
          message: "Boxes count must match no_of_packages.",
        });
      }

      if (pickUpDate && !["Today", "Tomorrow"].includes(pickUpDate)) {
        return res.status(400).json({
          success: false,
          message: "pickUpDate must be Today or Tomorrow.",
        });
      }

      // 2. Fetch paid Buy Gold order
      const order = await prisma.amigoOrders.findFirst({
        where: {
          OR: [
            { id: Number(order_id) || 0 },
            { orderNumber: String(order_id) },
          ],
          orderType: "buy_gold",
          paymentStatus: 1,
        },
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Paid Buy Gold order not found.",
        });
      }

      // 3. Prevent duplicate shipment creation
      if (order.trackingId) {
        return res.status(409).json({
          success: false,
          message: "Shipment already exists for this order.",
          data: {
            order_id: order.id,
            docket_number: order.trackingId,
          },
        });
      }

      // 4. Fetch order items
      const items = await prisma.amigoOrderItems.findMany({
        where: {
          orderId: String(order.id),
        },
      });

      if (!items.length) {
        return res.status(400).json({
          success: false,
          message: "No order items found.",
        });
      }

      // 5. Calculate net precious-metal weight
      // Exclude redeem-weight items, matching your details API.
      let netWeight = 0;

      for (const item of items) {
        const productId = String(item.productId || "");

        const isRedeem =
          productId === "0" ||
          productId.startsWith("redeem") ||
          item.data === "redeem_weight";

        if (isRedeem) continue;

        const goldWeight = Number(item.gold || 0);
        const quantity = Number(item.quantity || 1);

        if (
          !Number.isFinite(goldWeight) ||
          !Number.isFinite(quantity) ||
          goldWeight < 0 ||
          quantity <= 0
        ) {
          return res.status(400).json({
            success: false,
            message: `Invalid gold weight or quantity for order item ${item.id}.`,
          });
        }

        netWeight += goldWeight * quantity;
      }

      netWeight = Number(netWeight.toFixed(3));

      if (netWeight < 1 || netWeight > 9999) {
        return res.status(400).json({
          success: false,
          message: "Net weight must be between 1 and 9999 grams.",
          data: { net_weight: String(netWeight) },
        });
      }

      // 6. Map metal type to Sequel shipment type
      const metalType = String(order.metalType || "")
        .trim()
        .toUpperCase();

      let shipmentType;
      let serviceType;

      if (metalType.includes("GOLD")) {
        shipmentType = "D&J";
        serviceType = "valuable";
      } else if (metalType.includes("SILVER")) {
        shipmentType = "D&J";
        serviceType = "vulnerable";
      } else {
        return res.status(400).json({
          success: false,
          message: `Unsupported metal type: ${metalType}`,
        });
      }

      // 7. Fetch customer
      const user = await prisma.amigoUsers.findFirst({
        where: { id: order.userId },
        select: {
          id: true,
          fullName: true,
          phoneNumber: true,
          email: true,
        },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "Customer not found.",
        });
      }

      console.log("RAW SHIPPING ADDRESS:", order.shippingAddress);
      console.log("PARSED SHIPPING ADDRESS:", parseAddress(order.shippingAddress));

      // 8. Parse and map saved shipping address
      const rawShippingAddress = order.shippingAddress || "";

      const shippingAddress = parseAddress(rawShippingAddress);

      const consigneeName =
        shippingAddress.name ||
        shippingAddress.fullName ||
        user.fullName ||
        "";

      const receiverPhone =
        shippingAddress.phone ||
        shippingAddress.mobile ||
        user.phoneNumber ||
        "";

      // Extract pincode from JSON property or plain-text address
      const rawAddress =
        typeof rawShippingAddress === "string"
          ? rawShippingAddress.trim()
          : "";

      const pincodeFromText = rawAddress.match(/(?:^|\D)(\d{6})\s*$/);

      const pincode = String(
        shippingAddress.pincode ||
        shippingAddress.postalCode ||
        pincodeFromText?.[1] ||
        ""
      ).trim();

      // Remove pincode from address line if it is included in plain text
      const addressLine1 =
        rawAddress && Object.keys(shippingAddress).length === 0
          ? rawAddress.replace(/[\s,-]*\d{6}\s*$/, "").trim()
          : shippingAddress.address ||
            shippingAddress.address1 ||
            "";

      const addressLine2 = shippingAddress.address2 || "";

      console.log("Consignee Name:", consigneeName);
      console.log("Receiver Phone:", receiverPhone);
      console.log("Address Line 1:", addressLine1);
      console.log("Pincode:", pincode);

      if (
        !consigneeName ||
        !receiverPhone ||
        !addressLine1 ||
        !/^\d{6}$/.test(pincode)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Customer shipping address is incomplete. Name, phone, address and valid pincode are required.",
          data: {
            consignee_name: consigneeName,
            auth_receiver_phone: receiverPhone,
            address_line1: addressLine1,
            pinCode: pincode,
          },
        });
      }

      if (addressLine1.length > 50 || addressLine2.length > 50) {
        return res.status(400).json({
          success: false,
          message: "Address lines must not exceed 50 characters.",
        });
      }

      // 9. Map order amount
      const netValue = Number(order.sumtotal || 0);

      if (!Number.isFinite(netValue) || netValue <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid order grand total.",
        });
      }

      // 10. Validate boxes
      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];

        if (
          !box.box_number ||
          !box.lock_number ||
          !toPositiveNumber(box.length) ||
          !toPositiveNumber(box.breadth) ||
          !toPositiveNumber(box.height) ||
          !toPositiveNumber(box.gross_weight)
        ) {
          return res.status(400).json({
            success: false,
            message: `Invalid box details at position ${i + 1}.`,
          });
        }
      }

      // 11. Build Sequel request
      const sequelPayload = {
        location: "domestic",
        shipmentType,
        serviceType,
        fromStoreCode: String(fromStoreCode).trim(),

        toAddress: {
          consignee_name: consigneeName,
          address_line1: addressLine1,
          address_line2: addressLine2,
          pinCode: pincode,
          auth_receiver_name: consigneeName,
          auth_receiver_phone: String(receiverPhone),
        },

        net_weight: String(netWeight),
        gross_weight: String(grossWeight),
        net_value: netValue.toFixed(2),
        no_of_packages: String(packageCount),

        boxes: boxes.map((box) => ({
          box_number: String(box.box_number),
          lock_number: String(box.lock_number),
          length: String(box.length),
          breadth: String(box.breadth),
          height: String(box.height),
          gross_weight: String(box.gross_weight),
        })),
      };

      if (pickUpDate) {
        sequelPayload.pickUpDate = pickUpDate;
      }

      if (pickUpTime) {
        sequelPayload.pickUpTime = pickUpTime;
      }

      if (remark) {
        sequelPayload.remark = String(remark);
      }

      if (Array.isArray(invoice) && invoice.length) {
        sequelPayload.invoice = invoice.map(String);
      }

      // 12. Call Sequel Create Shipment API
      const sequelResponse = await sequelRequest(
        "/api/shipment/create",
        sequelPayload,
      );

      if (String(sequelResponse?.status) !== "true") {
        return res.status(400).json({
          success: false,
          message:
            sequelResponse?.message || "Sequel shipment creation failed.",
          sequel_response: sequelResponse,
        });
      }

      const shipmentData = sequelResponse.data || {};
      const docketNumber = String(shipmentData.docketNumber || "").trim();

      if (!docketNumber) {
        return res.status(502).json({
          success: false,
          message:
            "Sequel returned success but did not provide a docket number. Please verify with Sequel before retrying.",
          sequel_response: sequelResponse,
        });
      }

      // 13. Save successful shipment response
      await prisma.amigoOrders.update({
        where: { id: order.id },
        data: {
          trackingId: docketNumber,
          shipmentDetails: JSON.stringify({
            provider: "SEQUEL",
            brn: shipmentData.brn || "",
            docketNumber,
            estimatedDelivery: shipmentData.estimated_delivery || "",
            docketPrint: shipmentData.docket_print || "",
            request: sequelPayload,
            response: sequelResponse,
            createdAt: new Date().toISOString(),
          }),
        },
      });

      return res.status(200).json({
        success: true,
        message: "Sequel shipment created successfully.",
        data: {
          order_id: order.id,
          order_number: order.orderNumber || "",
          docket_number: docketNumber,
          brn: shipmentData.brn || "",
          estimated_delivery: shipmentData.estimated_delivery || "",
          docket_print: shipmentData.docket_print || "",
          net_weight: String(netWeight),
          net_value: netValue.toFixed(2),
          sequel_response: sequelResponse,
        },
      });
    } catch (error) {
      console.error("Sequel create shipment error:", error);

      return res.status(500).json({
        success: false,
        message: error.message || "Unable to create Sequel shipment.",
      });
    }
  },
);

router.post(
  "/admin/sequel/track-shipment",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { order_id } = req.body;

      // 1. Validate order ID
      if (!order_id) {
        return res.status(400).json({
          success: false,
          message: "order_id is required.",
        });
      }

      // 2. Fetch order
      const order = await prisma.amigoOrders.findFirst({
        where: {
          OR: [
            { id: Number(order_id) || 0 },
            { orderNumber: String(order_id) },
          ],
          orderType: "buy_gold",
          paymentStatus: 1,
        },
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Paid Buy Gold order not found.",
        });
      }

      // 3. Get Sequel docket number
      const docketNumber = String(order.trackingId || "").trim();

      if (!docketNumber) {
        return res.status(400).json({
          success: false,
          message: "No Sequel tracking number found for this order.",
        });
      }

      if (!/^\d{10}$/.test(docketNumber)) {
        return res.status(400).json({
          success: false,
          message: "Invalid Sequel docket number.",
          data: {
            docket_number: docketNumber,
          },
        });
      }

      // 4. Call Sequel tracking API
      const sequelResponse = await sequelRequest("/api/track", {
        docket: docketNumber,
      });

      if (String(sequelResponse?.status) !== "true") {
        return res.status(400).json({
          success: false,
          message: sequelResponse?.message || "Unable to track shipment.",
          sequel_response: sequelResponse,
        });
      }

      const trackingData = sequelResponse.data || {};

      // 5. Convert tracking status into readable text
      const statusMap = {
        SCREATED: "Shipment Created",
        SCHECKIN: "Picked up by Sequel",
        SLINREC: "Arrived at Origin Hub",
        SLINORIN: "Departed Origin Hub",
        SLINDEST: "Arrived at Destination Hub",
        SDELASN: "Out for Delivery",
        SDELVD: "Delivered",
        SCANCELLED: "Cancelled",
      };

      const rawStatus = String(
        trackingData.shipment_status || "",
      ).toUpperCase();

      const readableStatus = statusMap[rawStatus] || rawStatus || "Unknown";

      // 6. Preserve existing shipment details
      let existingDetails = {};

      try {
        existingDetails =
          typeof order.shipmentDetails === "string"
            ? JSON.parse(order.shipmentDetails || "{}")
            : order.shipmentDetails || {};
      } catch {
        existingDetails = {};
      }

      if (
        !existingDetails ||
        typeof existingDetails !== "object" ||
        Array.isArray(existingDetails)
      ) {
        existingDetails = {};
      }

      // 7. Save latest tracking response
      const updatedShipmentDetails = {
        ...existingDetails,
        tracking: {
          lastTrackedAt: new Date().toISOString(),
          shipmentStatus: rawStatus,
          shipmentStatusLabel: readableStatus,
          trackingHistory: trackingData.tracking || [],
          response: sequelResponse,
        },
      };

      await prisma.amigoOrders.update({
        where: {
          id: order.id,
        },
        data: {
          shipmentDetails: JSON.stringify(updatedShipmentDetails),
        },
      });

      // 8. Return tracking details
      return res.status(200).json({
        success: true,
        message: "Shipment tracking details fetched successfully.",
        data: {
          order_id: order.id,
          order_number: order.orderNumber || "",
          docket_number: trackingData.docket_no || docketNumber,
          br_number: trackingData.br_number || "",
          shipment_status: rawStatus,
          shipment_status_label: readableStatus,
          estimated_delivery: trackingData.estimated_delivery || "",
          sender_name: trackingData.senders_name || "",
          receiver_name: trackingData.consignee_name || "",
          tracking: trackingData.tracking || [],
          sequel_response: sequelResponse,
        },
      });
    } catch (error) {
      console.error("Sequel tracking error:", error);

      return res.status(500).json({
        success: false,
        message: error.message || "Unable to fetch shipment tracking de tails.",
      });
    }
  },
);

router.post(
  "/admin/sequel/cancel-shipment",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { order_id, cancelReason } = req.body;

      // 1. Validate input
      if (!order_id) {
        return res.status(400).json({
          success: false,
          message: "Order ID is required.",
        });
      }

      if (!cancelReason || !String(cancelReason).trim()) {
        return res.status(400).json({
          success: false,
          message: "Cancellation reason is required.",
        });
      }

      // 2. Find the order
      const order = await prisma.amigoOrders.findFirst({
        where: {
          OR: [
            { id: Number(order_id) || -1 },
            { orderNumber: String(order_id) },
          ],
          orderType: "buy_gold",
          paymentStatus: 1,
        },
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Paid buy order not found.",
        });
      }

      // 3. Get Sequel docket number
      const docketNumber = String(order.trackingId || "").trim();

      if (!/^\d{10}$/.test(docketNumber)) {
        return res.status(400).json({
          success: false,
          message: "Valid Sequel docket number not found for this order.",
        });
      }

      // 4. Call Sequel Cancel API
      const sequelResponse = await sequelRequest("/api/cancel", {
        docket: docketNumber,
        cancelReason: String(cancelReason).trim(),
      });

      console.log("SEQUEL CANCEL RESPONSE:", sequelResponse);

      // 5. Check Sequel response
      if (String(sequelResponse?.status) !== "true") {
        return res.status(400).json({
          success: false,
          message: sequelResponse?.message || "Unable to cancel shipment.",
          sequel_response: sequelResponse,
        });
      }

      // 6. Preserve existing shipment details
      let existingDetails = {};

      try {
        existingDetails =
          typeof order.shipmentDetails === "string"
            ? JSON.parse(order.shipmentDetails || "{}")
            : order.shipmentDetails || {};
      } catch (error) {
        existingDetails = {};
      }

      // 7. Save cancellation details
      const updatedShipmentDetails = {
        ...existingDetails,
        cancellation: {
          cancelled: true,
          cancelReason: String(cancelReason).trim(),
          cancelledAt: new Date().toISOString(),
          response: sequelResponse,
        },
      };

      await prisma.amigoOrders.update({
        where: { id: order.id },
        data: {
          shipmentDetails: JSON.stringify(updatedShipmentDetails),
        },
      });

      // 8. Return success
      return res.status(200).json({
        success: true,
        message: sequelResponse.message || "Shipment cancelled successfully.",
        data: {
          order_id: order.id,
          order_number: order.orderNumber,
          docket_number: docketNumber,
          cancellation: updatedShipmentDetails.cancellation,
        },
        sequel_response: sequelResponse,
      });
    } catch (error) {
      console.error("SEQUEL CANCEL SHIPMENT ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to cancel shipment.",
        error: error.message,
      });
    }
  },
);

module.exports = router;
