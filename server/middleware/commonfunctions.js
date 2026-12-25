const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const fs = require("fs");
const path = require("path");
const os = require("os");

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

const getImageExistsOrnot = async (type, image) => {
  const hostname = os.hostname();

  const frontUrl =
    hostname === "DESKTOP-JNRSVT5"
      ? "http://localhost:5000/api"
      : "https://dhandigi.dhandigigold.com/api";

  let relativeUrlPath = "";
  let absoluteDirPath = "";

  if (type === "projectdocuments") {
    relativeUrlPath = "assets/images/projectdocuments/";
    absoluteDirPath = path.resolve(
      __dirname,
      "../assets/images/projectdocuments/",
    );
  } else if (type === "webslider") {
    relativeUrlPath = "assets/images/webslider/";
    absoluteDirPath = path.resolve(__dirname, "../assets/images/webslider/");
  } else if (type === "users") {
    // NEW
    relativeUrlPath = "assets/img/users/";
    absoluteDirPath = path.resolve(__dirname, "../assets/img/users/");
  } else {
    relativeUrlPath = "assets/images/";
    absoluteDirPath = path.resolve(__dirname, "../assets/images/");
  }

  const fullImagePath = path.join(absoluteDirPath, image || "");

  const imageExists = image && fs.existsSync(fullImagePath);

  if (imageExists) {
    return frontUrl + relativeUrlPath + image;
  } else {
    return imageExists
      ? `${frontUrl}/${relativeUrlPath}${image}` 
      : `${frontUrl}/images/logo.png`;
  }
};

module.exports = {
  getImageExistsOrnot,
};
