const prisma = require("../prisma");
const nodemailer = require("nodemailer");
const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getMessaging } = require("firebase-admin/messaging");

// -----------------------------
// OTP Configuration
// -----------------------------

const OTP_LENGTH = 4;
const OTP_EXPIRY_MINUTES = 5;

// =====================================================
// NORMALIZE MOBILE
// =====================================================
const MOBILE_MIN_LEN = 6;
const MOBILE_MAX_LEN = 16;

function normalizeMobile(mobile) {
  if (!mobile) return null;
  return String(mobile).replace(/\D/g, "");
}

const isValidMobileLen = (m) =>
  Boolean(m) && m.length >= MOBILE_MIN_LEN && m.length <= MOBILE_MAX_LEN;

// -----------------------------
// Generate OTP
// -----------------------------

function generateOtp() {
  const min = Math.pow(10, OTP_LENGTH - 1);
  const max = Math.pow(10, OTP_LENGTH) - 1;

  return String(
    Math.floor(min + Math.random() * (max - min + 1))
  );
}

// -----------------------------
// Check notification channels
// -----------------------------

async function notificationRestriction() {
  try {
    const notificationStatus = process.env.NOTIFICATION_KEY;

    console.log(
      "notification status:",
      notificationStatus ? "API key available" : "API key missing"
    );

    const response = await fetch(
      "https://dhanbill.dhandigigold.com/api/?url=notification/channel-status",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          apiKey: notificationStatus,
        }),
      }
    );

    if (!response.ok) {
      throw new Error(
        `Notification API failed: ${response.status}`
      );
    }

    const result = await response.json();

    console.log("notification result:", result);

    return result;
  } catch (err) {
    console.error(
      "Notification restriction error:",
      err.message
    );

    return {
      success: false,
      data: {
        whatsapp: false,
        email: false,
        sms: false,
        webPush: false,
        mobilePush: false,
      },
    };
  }
}

// -----------------------------
// Generate Short Lived Token
// -----------------------------

async function generateShortLivedToken({
  accessToken,
  appId,
  appSecret,
}) {
  if (!accessToken || !appId || !appSecret) {
    throw new Error(
      "Access token, App ID and App Secret are required"
    );
  }

  const params = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: accessToken,
  });

  const url =
    `https://graph.facebook.com/v20.0/oauth/access_token?${params.toString()}`;

  try {
    const response = await fetch(url, {
      method: "GET",
    });

    const data = await response.json();

    console.log("Long-lived token response:", data);

    if (!response.ok) {
      throw new Error(
        data?.error?.message ||
        "Failed to generate long-lived access token"
      );
    }

    return data;
  } catch (error) {
    console.error(
      "Long-lived token generation failed:",
      error.message
    );

    throw error;
  }
}

// -----------------------------
// Save OTP in database
// -----------------------------

async function issueOtp({
  userId = null,
  phone_number,
  purpose,
}) {
  const otp = generateOtp();

  const expiresAt = new Date(
    Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000
  );

  await prisma.amigoAppOtp.updateMany({
    where: {
      mobile: phone_number,
      purpose,
      isUsed: false,
    },
    data: {
      isUsed: true,
    },
  });

  const otpRecord = await prisma.amigoAppOtp.create({
    data: {
      userId,
      mobile: phone_number,
      otp,
      purpose,
      expiresAt,
    },
  });

  console.log(
    `[OTP] ${phone_number} -> ${otp} (${purpose})`
  );

  return {
    id: otpRecord.id,
    otp,
    expiresAt
  }
}

// -----------------------------
// Send SMS
// -----------------------------

async function sendSMS({ mobileNumber, otp }) {

  if (!mobileNumber || !otp) {
    throw new Error(
      "Mobile number and OTP are required"
    );
  }

  const smsCredential =
    await prisma.amigoSmsGatewaySettings.findFirst();

  console.log("SMS Credential: ", smsCredential);

  if (!smsCredential) {
    throw new Error("SMS gateway settings not found");
  }

  const {
    smsSenderUserName,
    smsSenderPassword,
    smsSenderId,
    dltTemplateId,
    apiUrl,
  } = smsCredential;

  if (!smsSenderUserName || !smsSenderId) {
    throw new Error(
      "SMS gateway credentials are incomplete"
    );
  }

  const smsMessage = `Dear Customer, ${otp} is the OTP for your account registration. Don't share it with anyone. powered by Amigoways.`

  const params = new URLSearchParams({
    user: smsSenderUserName,
    password: smsSenderPassword,
    senderid: smsSenderId,
    channel: "Trans",
    DCS: "0",
    flashsms: "0",
    number: `91${mobileNumber}`,
    text: smsMessage,
    route: "4",
    dlttemplateid: dltTemplateId,
  });

  const url = `${apiUrl}?${params.toString()}`;

  try {
    const response = await fetch(url, {
      method: "GET",
    });

    const data = await response.json();

    console.log("SMS API response:", data);

    if (data.ErrorCode === "000") {
      console.log(
        `SMS sent successfully to ${mobileNumber}`
      );

      return {
        success: true,
        message: data.ErrorMessage || "SMS sent successfully",
        jobId: data.JobId,
        messageData: data.MessageData,
      };
    }

    // =========================
    // SMS FAILED
    // =========================
    throw new Error(
      `SMS API Error: ${data.ErrorMessage || "Unknown SMS API error"
      }`
    );
  } catch (err) {
    console.error(
      "Failed to send SMS:",
      err.message
    );

    throw err;
  }
}

// -----------------------------
// Send Whatsapp OTP
// -----------------------------

async function sendWhatsApp({ mobileNumber, otp }) {
  if (!mobileNumber || !otp) {
    throw new Error("Mobile number and OTP are required");
  }

  // Fetch WhatsApp gateway details from DB
  const whatsappCredential =
    await prisma.amigoWhatsappSettings.findFirst();

  console.log("WhatsApp Credential:", whatsappCredential);

  if (!whatsappCredential) {
    throw new Error(
      "WhatsApp gateway settings not found"
    );
  }

  const {
    fbAccessToken,
    whatsappPhonenumberId,
    whatsappBusinessAccountId,
    whatsappAppId,
    appSecret,
    businessPortfolioId
  } = whatsappCredential;

  if (!fbAccessToken || !whatsappPhonenumberId || !whatsappBusinessAccountId || !whatsappAppId || !appSecret || !businessPortfolioId) {
    throw new Error(
      "WhatsApp gateway credentials are incomplete"
    );
  }

  const result = await generateShortLivedToken({
    accessToken: fbAccessToken,
    appId: whatsappAppId,
    appSecret,
  });

  const url =
    `https://graph.facebook.com/v20.0/${whatsappPhonenumberId}/messages`;

  const message = {
    messaging_product: "whatsapp",
    to: `91${mobileNumber}`,
    type: "template",
    template: {
      name: "user_otp",
      language: {
        code: "en",
      },
      components: [
        {
          type: "body",
          parameters: [
            {
              type: "text",
              text: String(otp),
            },
          ],
        },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [
            {
              type: "text",
              text: String(otp),
            },
          ],
        },
      ],
    },
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${result.access_token}`,
      },
      body: JSON.stringify(message),
    });

    const data = await response.json();

    console.log("WhatsApp API response:", data);

    if (!response.ok) {
      throw new Error(
        data?.error?.message ||
        "WhatsApp message failed"
      );
    }

    return {
      success: true,
      message: "WhatsApp OTP sent successfully",
      data,
    };
  } catch (err) {
    console.error(
      "Failed to send WhatsApp:",
      err.message
    );

    throw err;
  }
}

// -----------------------------
// Send Email OTP
// -----------------------------

async function getMailTransporter() {
  const settings = await prisma.amigoEmailSettings.findFirst({
    orderBy: {
      id: "desc",
    },
  });

  if (!settings) {
    throw new Error("Email settings not found");
  }

  const transporter = nodemailer.createTransport({
    host: settings.smtpHost,
    port: Number(settings.smtpPort),
    secure: Number(settings.smtpPort) === 465,

    auth: {
      user: settings.smtpUname,
      pass: settings.smtpPassword,
    },
  });

  return {
    transporter,
    fromName: settings.fromName,
    fromEmail: settings.fromEmail,
  };
}

async function sendEmail({ email }) {
  try {

    if (!email?.trim()) {
      return {
        success: false,
        statusCode: 400,
        message: "Email is required.",
      };
    }

    const cleanEmail =
      email.trim().toLowerCase();

    const otp = generateOtp();

    const expiresAt = new Date(
      Date.now() +
      OTP_EXPIRY_MINUTES *
      60 *
      1000
    );

    await prisma.amigoAppOtp.create({
      data: {
        mobile: cleanEmail,
        otp,
        expiresAt,
      },
    });

    const {
      transporter,
      fromName,
      fromEmail,
    } = await getMailTransporter();

    const result = await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: email,
      subject: "Email Verification OTP",
      text: `Your OTP is ${otp}. Please do not share this OTP with anyone.`,
    });

    console.log("Email sent successfully:", result.messageId);

    return {
      success: true,
      statusCode: 200,
      message: "Email sent successfully.",
      messageId: result.messageId,
    };

  } catch (error) {
    console.error("Email Error:", error);

    return {
      success: false,
      statusCode: 500,
      message: "Failed to send email.",
      error: error.message,
    };
  }
}

// -----------------------------
// Main send OTP function
// -----------------------------

async function sendOTP({
  type,
  phone_number,
}) {
  try {

    if (!type) {
      return {
        success: false,
        statusCode: 400,
        message: "OTP type is required.",
      };
    }


    const cleanMobile = normalizeMobile(phone_number);

    if (
      !cleanMobile ||
      cleanMobile.length !== 10
    ) {
      return {
        success: false,
        statusCode: 400,
        message:
          "Valid 10-digit mobile number is required.",
      };
    }

    // ---------------------------------------------------
    // 3. Clean purpose/type
    // ---------------------------------------------------

    const purpose = String(type)
      .trim()
      .toUpperCase();

    // ---------------------------------------------------
    // 4. Get available notification channels
    // ---------------------------------------------------

    const notificationStatus =
      await notificationRestriction();

    if (!notificationStatus?.success) {
      return {
        success: false,
        statusCode: 503,
        message:
          "Unable to determine OTP delivery method.",
      };
    }

    const channels = notificationStatus.data || {};

    console.log("Channels:", channels);

    // ---------------------------------------------------
    // 5. Check if at least one channel is available
    // ---------------------------------------------------

    const smsEnabled = Boolean(channels.sms);
    const whatsappEnabled = Boolean(channels.whatsapp);

    if (!smsEnabled && !whatsappEnabled) {
      return {
        success: false,
        statusCode: 503,
        message:
          "No OTP delivery method is currently available.",
      };
    }

    // ---------------------------------------------------
    // 6. Generate and save OTP
    // ---------------------------------------------------

    const otpData = await issueOtp({
      userId: null,
      phone_number: cleanMobile,
      purpose,
    });

    const deliveryMethods = [];
    const deliveryErrors = [];

    // ---------------------------------------------------
    // 7. Send SMS
    // ---------------------------------------------------

    if (smsEnabled) {
      try {
        await sendSMS({
          mobileNumber: cleanMobile,
          otp: otpData.otp,
        });

        deliveryMethods.push("sms");

        console.log(
          `SMS OTP sent to ${cleanMobile}`
        );
      } catch (smsError) {
        console.error(
          "SMS OTP failed:",
          smsError.message
        );

        deliveryErrors.push({
          method: "sms",
          error: smsError.message,
        });
      }
    }

    // ---------------------------------------------------
    // 8. Send WhatsApp
    // ---------------------------------------------------

    if (whatsappEnabled) {
      try {
        await sendWhatsApp({
          mobileNumber: cleanMobile,
          otp: otpData.otp,
        });

        deliveryMethods.push("whatsapp");

        console.log(
          `WhatsApp OTP sent to ${cleanMobile}`
        );
      } catch (whatsappError) {
        console.error(
          "WhatsApp OTP failed:",
          whatsappError.message
        );

        deliveryErrors.push({
          method: "whatsapp",
          error: whatsappError.message,
        });
      }
    }

    // ---------------------------------------------------
    // 9. Check if at least one delivery succeeded
    // ---------------------------------------------------

    if (deliveryMethods.length === 0) {
      await prisma.amigoAppOtp.update({
        where: {
          id: otpData.id,
        },
        data: {
          isUsed: true,
        },
      });

      return {
        success: false,
        statusCode: 502,
        message: "Failed to send OTP.",
      };
    }

    // ---------------------------------------------------
    // 10. Return success
    // ---------------------------------------------------

    return {
      success: true,
      statusCode: 200,
      message: "OTP sent successfully.",
      mobile: cleanMobile,
      type: purpose,
      otp: otpData.otp,
      deliveryMethod: deliveryMethods,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      deliveryErrors:
        deliveryErrors.length > 0
          ? deliveryErrors
          : undefined,
    };
  } catch (error) {
    console.error(
      "sendOTP error:",
      error
    );

    return {
      success: false,
      statusCode: 500,
      message: "Failed to send OTP.",
    };
  }
}

async function pushNotification({ user_id = "1" }) {
  try {
    const users = await prisma.amigoUsers.findUnique({
      where: { id: Number(user_id) },
      select: { fcmToken: true }
    });

    if (!users?.fcmToken) {
      return {
        success: true,
        statusCode: 404,
        message: "FCM Token not found"
      }
    }

    const fcmToken = users.fcmToken;

    const firebaseSettings = await prisma.amigoFirebaseSettings.findFirst({
      orderBy: {
        id: "desc"
      }
    });

    if (!firebaseSettings) {
      return {
        success: false,
        statusCode: 404,
        message: "Firebase configuration not found"
      }
    }

    const serviceAccount = firebaseSettings.firebaseJson;

    const firebaseApp = getApps
      ().length === 0 ? initializeApp({
        credential: cert(serviceAccount),
      }) : getApps()[0];

    const messaging = getMessaging(firebaseApp);

    // const message = {
    //   token: fcmToken,
    //   notification: {
    //     title,
    //     body
    //   },
    //   data: Object.fromEntries(
    //     Object.entries(data).map(([key, value]) => [
    //       key,
    //       String(value)
    //     ])
    //   ),
    // };

    const message = {
      token: fcmToken,

      notification: {
        title: "Test Notification",
        body: "Hello from Amigoways 🚀",
      },

      data: {
        type: "TEST",
      },
    };

    const response = await messaging.send(message);

    console.log("FCM notification sent: ", response);

    return {
      success: true,
      statusCode: 200,
      message: "Push notification sent successfully.",
      messageId: response,
    };

  } catch (error) {
    console.error("Push Notification Error: ", error);
    return {
      success: false,
      statusCode: 500,
      message: "Failed to send push notification.",
      error: error.message
    }
  }
}

async function sendNotification({ message_type, otp_type, userId }) {

  async function normalizeMobile(mobile) {
    if (!mobile) return null;

    return String(mobile)
      .replace(/\D/g, "")
      .slice(-10);
  }

  async function generateOtp() {
    const min = Math.pow(10, OTP_LENGTH - 1);
    const max = Math.pow(10, OTP_LENGTH) - 1;

    return String(
      Math.floor(min + Math.random() * (max - min + 1))
    );
  }

  async function notificationRestriction() {
    try {
      const notificationStatus = process.env.NOTIFICATION_KEY;

      console.log(
        "notification status:",
        notificationStatus ? "API key available" : "API key missing"
      );

      const response = await fetch(
        "https://dhanbill.dhandigigold.com/api/?url=notification/channel-status",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            apiKey: notificationStatus,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(
          `Notification API failed: ${response.status}`
        );
      }

      const result = await response.json();

      console.log("notification result:", result);

      return result;
    } catch (err) {
      console.error(
        "Notification restriction error:",
        err.message
      );

      return {
        success: false,
        data: {
          whatsapp: false,
          email: false,
          sms: false,
          webPush: false,
          mobilePush: false,
        },
      };
    }
  }

  async function issueOtp({
    userId = null,
    phone_number,
    email,
    purpose,
  }) {
    const otp = generateOtp();

    const expiresAt = new Date(
      Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000
    );

    await prisma.amigoAppOtp.updateMany({
      where: {
        mobile: phone_number,
        purpose,
        isUsed: false,
      },
      data: {
        isUsed: true,
      },
    });

    const otpRecord = await prisma.amigoAppOtp.create({
      data: {
        userId,
        mobile: phone_number,
        otp,
        purpose,
        expiresAt,
      },
    });

    console.log(
      `[OTP] ${phone_number} -> ${otp} (${purpose})`
    );

    return {
      id: otpRecord.id,
      otp,
      expiresAt
    }
  }

  async function sendSMS({ mobileNumber, otp }) {

    if (!mobileNumber || !otp) {
      throw new Error(
        "Mobile number and OTP are required"
      );
    }

    const smsCredential =
      await prisma.amigoSmsGatewaySettings.findFirst();

    console.log("SMS Credential: ", smsCredential);

    if (!smsCredential) {
      throw new Error("SMS gateway settings not found");
    }

    const {
      smsSenderUserName,
      smsSenderPassword,
      smsSenderId,
      dltTemplateId,
      apiUrl,
    } = smsCredential;

    if (!smsSenderUserName || !smsSenderId) {
      throw new Error(
        "SMS gateway credentials are incomplete"
      );
    }

    const smsMessage = `Dear Customer, ${otp} is the OTP for your account registration. Don't share it with anyone. powered by Amigoways.`

    const params = new URLSearchParams({
      user: smsSenderUserName,
      password: smsSenderPassword,
      senderid: smsSenderId,
      channel: "Trans",
      DCS: "0",
      flashsms: "0",
      number: `91${mobileNumber}`,
      text: smsMessage,
      route: "4",
      dlttemplateid: dltTemplateId,
    });

    const url = `${apiUrl}?${params.toString()}`;

    try {
      const response = await fetch(url, {
        method: "GET",
      });

      const data = await response.json();

      console.log("SMS API response:", data);

      if (data.ErrorCode === "000") {
        console.log(
          `SMS sent successfully to ${mobileNumber}`
        );

        return {
          success: true,
          message: data.ErrorMessage || "SMS sent successfully",
          jobId: data.JobId,
          messageData: data.MessageData,
        };
      }

      // =========================
      // SMS FAILED
      // =========================
      throw new Error(
        `SMS API Error: ${data.ErrorMessage || "Unknown SMS API error"
        }`
      );
    } catch (err) {
      console.error(
        "Failed to send SMS:",
        err.message
      );

      throw err;
    }
  }

  async function sendWhatsApp({ mobileNumber, otp }) {
    if (!mobileNumber || !otp) {
      throw new Error("Mobile number and OTP are required");
    }

    // Fetch WhatsApp gateway details from DB
    const whatsappCredential =
      await prisma.amigoWhatsappSettings.findFirst();

    console.log("WhatsApp Credential:", whatsappCredential);

    if (!whatsappCredential) {
      throw new Error(
        "WhatsApp gateway settings not found"
      );
    }

    const {
      fbAccessToken,
      whatsappPhonenumberId,
      whatsappBusinessAccountId,
      whatsappAppId,
      appSecret,
      businessPortfolioId
    } = whatsappCredential;

    if (!fbAccessToken || !whatsappPhonenumberId || !whatsappBusinessAccountId || !whatsappAppId || !appSecret || !businessPortfolioId) {
      throw new Error(
        "WhatsApp gateway credentials are incomplete"
      );
    }

    const result = await generateShortLivedToken({
      accessToken: fbAccessToken,
      appId: whatsappAppId,
      appSecret,
    });

    const url =
      `https://graph.facebook.com/v20.0/${whatsappPhonenumberId}/messages`;

    const message = {
      messaging_product: "whatsapp",
      to: `91${mobileNumber}`,
      type: "template",
      template: {
        name: "user_otp",
        language: {
          code: "en",
        },
        components: [
          {
            type: "body",
            parameters: [
              {
                type: "text",
                text: String(otp),
              },
            ],
          },
          {
            type: "button",
            sub_type: "url",
            index: "0",
            parameters: [
              {
                type: "text",
                text: String(otp),
              },
            ],
          },
        ],
      },
    };

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${result.access_token}`,
        },
        body: JSON.stringify(message),
      });

      const data = await response.json();

      console.log("WhatsApp API response:", data);

      if (!response.ok) {
        throw new Error(
          data?.error?.message ||
          "WhatsApp message failed"
        );
      }

      return {
        success: true,
        message: "WhatsApp OTP sent successfully",
        data,
      };
    } catch (err) {
      console.error(
        "Failed to send WhatsApp:",
        err.message
      );

      throw err;
    }
  }

  async function getMailTransporter() {
    const settings = await prisma.amigoEmailSettings.findFirst({
      orderBy: {
        id: "desc",
      },
    });

    if (!settings) {
      throw new Error("Email settings not found");
    }

    const transporter = nodemailer.createTransport({
      host: settings.smtpHost,
      port: Number(settings.smtpPort),
      secure: Number(settings.smtpPort) === 465,

      auth: {
        user: settings.smtpUname,
        pass: settings.smtpPassword,
      },
    });

    return {
      transporter,
      fromName: settings.fromName,
      fromEmail: settings.fromEmail,
    };
  }

  async function sendEmail({ email }) {
    try {

      if (!email?.trim()) {
        return {
          success: false,
          statusCode: 400,
          message: "Email is required.",
        };
      }

      const cleanEmail =
        email.trim().toLowerCase();

      const otp = generateOtp();

      const expiresAt = new Date(
        Date.now() +
        OTP_EXPIRY_MINUTES *
        60 *
        1000
      );

      await prisma.amigoAppOtp.create({
        data: {
          mobile: cleanEmail,
          otp,
          expiresAt,
        },
      });

      const {
        transporter,
        fromName,
        fromEmail,
      } = await getMailTransporter();

      const result = await transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to: email,
        subject: "Email Verification OTP",
        text: `Your OTP is ${otp}. Please do not share this OTP with anyone.`,
      });

      console.log("Email sent successfully:", result.messageId);

      return {
        success: true,
        statusCode: 200,
        message: "Email sent successfully.",
        messageId: result.messageId,
      };

    } catch (error) {
      console.error("Email Error:", error);

      return {
        success: false,
        statusCode: 500,
        message: "Failed to send email.",
        error: error.message,
      };
    }
  }

  async function sendOTP({
    type,
    userId,
  }) {
    try {
      // ---------------------------------------------------
      // 1. Validate type
      // ---------------------------------------------------

      if (!type) {
        return {
          success: false,
          statusCode: 400,
          message: "OTP type is required.",
        };
      }

      const user = await prisma.amigoUsers.findUnique({
        where: { id: userId },
        select: { email: true, phone_number: true }
      });

      const email = user?.email || null;
      const phone_number = user?.phone_number || null;

      // ---------------------------------------------------
      // 2. Normalize mobile
      // ---------------------------------------------------

      const cleanMobile = normalizeMobile(phone_number);

      if (
        !cleanMobile ||
        cleanMobile.length !== 10
      ) {
        return {
          success: false,
          statusCode: 400,
          message:
            "Valid 10-digit mobile number is required.",
        };
      }

      // ---------------------------------------------------
      // 3. Clean purpose/type
      // ---------------------------------------------------

      const purpose = String(type)
        .trim()
        .toUpperCase();

      // ---------------------------------------------------
      // 4. Get available notification channels
      // ---------------------------------------------------

      const notificationStatus =
        await notificationRestriction();

      if (!notificationStatus?.success) {
        return {
          success: false,
          statusCode: 503,
          message:
            "Unable to determine OTP delivery method.",
        };
      }

      const channels = notificationStatus.data || {};

      console.log("Channels:", channels);

      // ---------------------------------------------------
      // 5. Check if at least one channel is available
      // ---------------------------------------------------

      const smsEnabled = Boolean(channels.sms);
      const whatsappEnabled = Boolean(channels.whatsapp);
      const emailEnabled = Boolean(channels.email);

      if (!smsEnabled && !whatsappEnabled && !emailEnabled) {
        return {
          success: false,
          statusCode: 503,
          message:
            "No OTP delivery method is currently available.",
        };
      }

      // ---------------------------------------------------
      // 6. Generate and save OTP
      // ---------------------------------------------------

      const otpData = await issueOtp({
        userId: null,
        phone_number: cleanMobile,
        email,
        purpose,
      });

      const deliveryMethods = [];
      const deliveryErrors = [];

      // ---------------------------------------------------
      // 7. Send SMS
      // ---------------------------------------------------

      if (smsEnabled) {
        try {
          await sendSMS({
            mobileNumber: cleanMobile,
            otp: otpData.otp,
          });

          deliveryMethods.push("sms");

          console.log(
            `SMS OTP sent to ${cleanMobile}`
          );
        } catch (smsError) {
          console.error(
            "SMS OTP failed:",
            smsError.message
          );

          deliveryErrors.push({
            method: "sms",
            error: smsError.message,
          });
        }
      }

      // ---------------------------------------------------
      // 8. Send WhatsApp
      // ---------------------------------------------------

      if (whatsappEnabled) {
        try {
          await sendWhatsApp({
            mobileNumber: cleanMobile,
            otp: otpData.otp,
          });

          deliveryMethods.push("whatsapp");

          console.log(
            `WhatsApp OTP sent to ${cleanMobile}`
          );
        } catch (whatsappError) {
          console.error(
            "WhatsApp OTP failed:",
            whatsappError.message
          );

          deliveryErrors.push({
            method: "whatsapp",
            error: whatsappError.message,
          });
        }
      }

      // ---------------------------------------------------
      // 8. Send Email
      // ---------------------------------------------------

      if (emailEnabled) {
        try {
          await sendEmail({
            email,
            otp: otpData.otp,
          });

          deliveryMethods.push("email");

          console.log(
            `Email OTP sent to ${email}`
          );
        } catch (emailError) {
          console.error(
            "Email OTP failed:",
            emailError.message
          );

          deliveryErrors.push({
            method: "email",
            error: emailError.message
          })
        }
      }

      // ---------------------------------------------------
      // 9. Check if at least one delivery succeeded
      // ---------------------------------------------------

      if (deliveryMethods.length === 0) {
        await prisma.amigoAppOtp.update({
          where: {
            id: otpData.id,
          },
          data: {
            isUsed: true,
          },
        });

        return {
          success: false,
          statusCode: 502,
          message: "Failed to send OTP.",
        };
      }

      // ---------------------------------------------------
      // 10. Return success
      // ---------------------------------------------------

      return {
        success: true,
        statusCode: 200,
        message: "OTP sent successfully.",
        mobile: cleanMobile,
        type: purpose,
        otp: otpData.otp,
        deliveryMethod: deliveryMethods,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
        deliveryErrors:
          deliveryErrors.length > 0
            ? deliveryErrors
            : undefined,
      };
    } catch (error) {
      console.error(
        "sendOTP error:",
        error
      );

      return {
        success: false,
        statusCode: 500,
        message: "Failed to send OTP.",
      };
    }
  }

  async function generateShortLivedToken({
    accessToken,
    appId,
    appSecret,
  }) {
    if (!accessToken || !appId || !appSecret) {
      throw new Error(
        "Access token, App ID and App Secret are required"
      );
    }

    const params = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: accessToken,
    });

    const url =
      `https://graph.facebook.com/v20.0/oauth/access_token?${params.toString()}`;

    try {
      const response = await fetch(url, {
        method: "GET",
      });

      const data = await response.json();

      console.log("Long-lived token response:", data);

      if (!response.ok) {
        throw new Error(
          data?.error?.message ||
          "Failed to generate long-lived access token"
        );
      }

      return data;
    } catch (error) {
      console.error(
        "Long-lived token generation failed:",
        error.message
      );

      throw error;
    }
  }

  async function pushNotification({ user_id = "1" }) {
    try {
      const users = await prisma.amigoUsers.findUnique({
        where: { id: Number(user_id) },
        select: { fcmToken: true }
      });

      if (!users?.fcmToken) {
        return {
          success: true,
          statusCode: 404,
          message: "FCM Token not found"
        }
      }

      const fcmToken = users.fcmToken;

      const firebaseSettings = await prisma.amigoFirebaseSettings.findFirst({
        orderBy: {
          id: "desc"
        }
      });

      if (!firebaseSettings) {
        return {
          success: false,
          statusCode: 404,
          message: "Firebase configuration not found"
        }
      }

      const serviceAccount = firebaseSettings.firebaseJson;

      const firebaseApp = getApps
        ().length === 0 ? initializeApp({
          credential: cert(serviceAccount),
        }) : getApps()[0];

      const messaging = getMessaging(firebaseApp);

      // const message = {
      //   token: fcmToken,
      //   notification: {
      //     title,
      //     body
      //   },
      //   data: Object.fromEntries(
      //     Object.entries(data).map(([key, value]) => [
      //       key,
      //       String(value)
      //     ])
      //   ),
      // };

      const message = {
        token: fcmToken,

        notification: {
          title: "Test Notification",
          body: "Hello from Amigoways 🚀",
        },

        data: {
          type: "TEST",
        },
      };

      const response = await messaging.send(message);

      console.log("FCM notification sent: ", response);

      return {
        success: true,
        statusCode: 200,
        message: "Push notification sent successfully.",
        messageId: response,
      };

    } catch (error) {
      console.error("Push Notification Error: ", error);
      return {
        success: false,
        statusCode: 500,
        message: "Failed to send push notification.",
        error: error.message
      }
    }
  }

  try {
    if(message_type == "otp") {
      await sendOTP({ type: otp_type, userId });
    }
  } catch(err) {
    console.error("Send Notification Error: ", err.message);
  }
}

// -----------------------------
// Exports
// -----------------------------

module.exports = {
  sendOTP,
  issueOtp,
  generateOtp,
  notificationRestriction,
  sendSMS,
  sendEmail,
  normalizeMobile,
  pushNotification
};