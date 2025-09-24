// routes/img-phone.js
const fs = require("fs");
const path = require("path");

module.exports = async (req, res, url) => {
  try {
    // 指向 public/img 目录
    const imgDir = path.join(__dirname, "..", "public", "img-phone");

    // 读取目录
    const files = fs.readdirSync(imgDir);

    // 筛选 png/jpg 文件
    const images = files.filter((file) => /\.(png|jpg)$/i.test(file));

    // 没有图片 → 404
    if (images.length === 0) {
      res.statusCode = 404;
      res.end("No images found.");
      return;
    }

    // 随机一张
    const randomImage = images[Math.floor(Math.random() * images.length)];

    // 重定向到静态资源路径
    res.writeHead(302, {
      Location: `/img-phone/${randomImage}`,
    });
    res.end();
  } catch (err) {
    res.statusCode = 500;
    res.end("Server error: " + err.message);
  }
};
