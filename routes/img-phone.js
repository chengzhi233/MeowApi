// routes/img-phone.js
const fs = require("fs");
const path = require("path");

module.exports = async (req, res, url) => {
  try {
    const imgDir = path.join(__dirname, "..", "public", "img-phone");
    const files = fs.readdirSync(imgDir);
    const images = files.filter((file) => /\.(png|jpg)$/i.test(file));
    if (images.length === 0) {
      res.statusCode = 404;
      res.end("No images found.");
      return;
    }
    const randomImage = images[Math.floor(Math.random() * images.length)];
    res.writeHead(302, {
      Location: `/img-phone/${randomImage}`,
    });
    res.end();
  } catch (err) {
    res.statusCode = 500;
    res.end("Server error: " + err.message);
  }
};
