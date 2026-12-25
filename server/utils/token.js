const jwt = require("jsonwebtoken");


const signToken = (user) =>
  jwt.sign(
    {
      id: user.id,
      name: user.name,
      email: user.email,
      mobile: user.mobileNumber || "",
      role: user.role.name,
    },
    process.env.JWT_SECRET,
    { expiresIn: "7d" },
  );

module.exports = { signToken };