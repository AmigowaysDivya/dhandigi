const prisma = require("../prisma");

const normalizeGatewayName = (gatewayName = "") => {
  const name = gatewayName.toLowerCase().replace(/[^a-z0-9]/g, "");

  if (name.includes("phonepe")) return "phonepe";
  if (name.includes("ccavenue")) return "ccavenue";
  if (name.includes("razorpay")) return "razorpay";

  return name;
};

const getTestAccountPaymentPermissions = async (userId) => {
  const testAccount = await prisma.amigoTestAccount.findUnique({
    where: { userId: Number(userId) },
    select: {
      isActive: true,
      paymentGatewayPermissions: true,
    },
  });

  // No test account: use the existing normal-account flow.
  if (!testAccount) {
    return {
      isTestAccount: false,
      isActive: true,
      permissions: null,
    };
  }

  return {
    isTestAccount: true,
    isActive: testAccount.isActive,
    permissions: testAccount.paymentGatewayPermissions || {},
  };
};

const isTestGatewayAllowed = ({
  permissions,
  module = "digigold",
  orderType = "standard",
  gatewayName,
}) => {
  const gateway = normalizeGatewayName(gatewayName);

  if (!["phonepe", "ccavenue", "razorpay"].includes(gateway)) {
    return false;
  }

  const modulePermissions = permissions?.[module];

  // Digigold has separate Standard and SIP permissions.
  const gatewayPermissions =
    module === "digigold" ? modulePermissions?.[orderType] : modulePermissions;

  return gatewayPermissions?.[gateway] === true;
};

module.exports = {
  getTestAccountPaymentPermissions,
  isTestGatewayAllowed,
};
