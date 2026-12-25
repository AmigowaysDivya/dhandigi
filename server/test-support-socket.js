const { io } = require("socket.io-client");

const socket = io("http://127.0.0.1:5055", {
  transports: ["polling", "websocket"],
  auth: {
    token: "YOUR_CUSTOMER_JWT",
    apiKey: "YOUR_API_KEY",
  },
  reconnection: false,
  timeout: 10000,
});

socket.on("connect", () => {
  console.log("✅ Connected:", socket.id);

  socket.emit("support:join", { conversationId: 1 }, (response) => {
    console.log("Join response:", response);
  });
});

socket.on("connect_error", (error) => {
  console.log("❌ Connection error:", error.message);
  console.log("Details:", error.description || error.context || "");
});

socket.on("support:message", (message) => {
  console.log("📩 Received message:", message);
});
