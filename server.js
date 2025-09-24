// server.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

let loadedRoutes = {};
let apiMeta = [];

function loadRoutes(dirPath, baseRoute = '') {
  const routes = {};
  const routePaths = [];

  const items = fs.readdirSync(dirPath);

  for (const item of items) {
    const fullPath = path.join(dirPath, item);
    const stats = fs.statSync(fullPath);

    if (stats.isDirectory()) {
      const sub = loadRoutes(fullPath, `${baseRoute}/${item}`);
      Object.assign(routes, sub.routes);
      routePaths.push(...sub.paths);
    } else if (stats.isFile() && item.endsWith('.js')) {
      let routePath = `${baseRoute}/${item.replace(/\.js$/, '')}`;
      if (routePath === '/index') routePath = baseRoute || '/';
      routes[routePath] = require(fullPath);
      routePaths.push(routePath);
      console.log(`已加载路由: ${routePath}`);
    }
  }

  return { routes, paths: routePaths };
}
function syncApiMeta(routePaths) {
  const metaPath = path.join(__dirname, 'api.yml');
  let doc = { apis: [] };

  if (fs.existsSync(metaPath)) {
    try {
      doc = yaml.load(fs.readFileSync(metaPath, 'utf8')) || { apis: [] };
      if (!Array.isArray(doc.apis)) doc.apis = [];
    } catch (err) {
      console.error('读取 api.yml 出错，将重置:', err.message);
      doc = { apis: [] };
    }
  } else {
    console.warn('找不到 api.yml，已自动创建');
  }
  const existingPaths = new Set(doc.apis.map(a => a.path));
  let updated = false;
  for (const p of routePaths) {
    if (!existingPaths.has(p)) {
      console.log(`检测到新 API: ${p}，已添加到 api.yml`);
      doc.apis.push({
        path: p,
        description: 'TODO: 补充接口描述',
        params: [],
        example: ''
      });
      updated = true;
    }
  }
  for (const api of doc.apis) {
    if (!routePaths.includes(api.path)) {
      console.warn(`文档中存在未实现的 API: ${api.path}`);
    }
  }
  if (updated) {
    try {
      fs.writeFileSync(metaPath, yaml.dump(doc, { lineWidth: -1 }), 'utf8');
      console.log(`已更新 api.yml`);
    } catch (err) {
      console.error(`写入 api.yml 出错:`, err.message);
    }
  }

  apiMeta = doc.apis;
}
function renderApiIndex() {
  const templatePath = path.join(__dirname, 'views', 'index.html');
  let html = fs.readFileSync(templatePath, 'utf-8');

  const rows = apiMeta.map(api =>
    `<tr>
      <td><a href="${api.path}">${api.path}</a></td>
      <td>${api.description || ''}</td>
      <td>
        ${(api.params || []).map(p => `
          <div class="param-card">
            <div class="param-title">
              ${p.name || ''}
              ${p.required ? '<span class="required">必填</span>' : ''}
              ${p.default !== undefined && p.default !== '' ? `<span class="default">默认: ${p.default}</span>` : ''}
            </div>
            <div class="param-type">类型: ${p.type || 'string'}</div>
            <div class="param-desc">${p.description || ''}</div>
          </div>
        `).join('')}
      </td>
      <td><code>${api.example || ''}</code></td>
    </tr>`
  ).join('');

  return html.replace('{{API_TABLE}}', rows);
}
function createServer(config = {}) {
  const routesDir = path.join(__dirname, 'routes');
  const { routes, paths } = loadRoutes(routesDir);
  loadedRoutes = routes;
  // 同步文档
  syncApiMeta(paths);
  return http.createServer(async (req, res) => {
    // CORS
    if (config.enableCors !== false) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    const url = new URL(req.url, `http://${req.headers.host}`);
    // === 静态资源处理 ===
    const staticDir = path.join(__dirname, 'public'); // 建议把静态文件放这里
    const safePath = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.(\/|\\|$))+/, '');
    const filePath = path.join(staticDir, safePath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const mimeTypes = {
        '.css': 'text/css',
        '.js': 'application/javascript',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.html': 'text/html; charset=utf-8'
      };
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    // 首页
    if (url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderApiIndex());
      return;
    }
    // 匹配 API
    const routeHandler = loadedRoutes[url.pathname];
    if (routeHandler) {
      try {
        await routeHandler(req, res, url);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    } else {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: '404 Not Found' }));
    }
  });
}

module.exports = { createServer };
