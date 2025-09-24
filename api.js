const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { createServer } = require('./server');

// 读取 config.yml
let config = {};
const configPath = path.join(__dirname, 'config.yml');
if (fs.existsSync(configPath)) {
  try {
    config = yaml.load(fs.readFileSync(configPath, 'utf8'));
    console.log(`已加载配置文件: config.yml`);
  } catch (e) {
    console.error(`读取 config.yml 出错:`, e.message);
    process.exit(1);
  }
} else {
  console.warn(`未找到 config.yml，使用默认配置`);
}

const PORT = config.port || process.env.PORT || 3000;

createServer(config).listen(PORT, () => {
  console.log(`API 服务已启动: http://localhost:${PORT}`);
});
