const { pushNotification } = require("./otpService2"); 

(async () => {
    const r = await pushNotification({
        userId: 4,
        purpose: "digigold_price_drop",
        values: { USERNAME: "Ananda", PRICE: "14,937", MESSAGE: "Lowest price in last 60 days!" },
        data: { type: "price_drop" },
        applicationType: "customer_application",
    });
    console.log(r);
    process.exit(0);
})();