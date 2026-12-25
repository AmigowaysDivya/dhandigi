const express = require("express");
const router = express.Router();

router.post("/blog-settings/employees", async (req, res) => {
  try {
    const response = await fetch(
      "https://dhanbill.dhandigigold.com/api/?url=kas-employee-lists",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      },
    );

    const data = await response.json();
    console.log(data);

    return res.json({
      status: true,
      message: "Employees fetched successfully",
      data: data,
    });
  } catch (error) {
    console.error(
      "Employee list API error:",
      error.response?.data || error.message,
    );

    return res.status(502).json({
      status: false,
      message: "Unable to fetch employees from the employee service",
    });
  }
});

module.exports = router;
