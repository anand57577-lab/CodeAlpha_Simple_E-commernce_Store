const path = require("path");

const frontendPath = path.resolve(__dirname, "../../../frontend");
const uploadDirectory = path.resolve(
  process.env.UPLOAD_DIR || path.join(frontendPath, "uploads")
);

module.exports = { frontendPath, uploadDirectory };
