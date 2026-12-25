const prisma = require("../prisma"); // Change to your actual shared Prisma import path

const getSequelConfig = async () => {
  const settings = await prisma.amigoShippingGatewaySettings.findFirst({
    orderBy: { id: "asc" },
  });

  if (!settings) {
    throw new Error("Sequel shipping settings not configured.");
  }

  if (!settings.sequelApiKey) {
    throw new Error("Sequel API token is missing.");
  }

  // Configure these URLs after confirming the actual
  // sandbox and production endpoints supplied by Sequel.
  const baseUrl = settings.sandbox
    ? process.env.SEQUEL_SANDBOX_BASE_URL
    : process.env.SEQUEL_PRODUCTION_BASE_URL;

  if (!baseUrl) {
    throw new Error("Sequel API base URL is not configured.");
  }

  return {
    token: settings.sequelApiKey,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    sandbox: settings.sandbox,
  };
};

const sequelRequest = async (endpoint, payload = {}) => {
  const config = await getSequelConfig();

  console.log("SEQUEL REQUEST URL:", `${config.baseUrl}${endpoint}`);

  console.log("SEQUEL REQUEST PAYLOAD:", {
    ...payload,
    token: "[HIDDEN]",
  });

  const response = await fetch(`${config.baseUrl}${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      token: config.token,
      ...payload,
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      result?.message || `Sequel API failed with HTTP ${response.status}`,
    );
  }

  console.log("SEQUEL HTTP STATUS:", response.status);
  console.log("SEQUEL RESPONSE:", result);

  return result;
};

module.exports = {
  getSequelConfig,
  sequelRequest,
};
