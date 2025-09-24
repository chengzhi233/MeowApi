// routes/minecraft/ping.js
const { pingMinecraft } = require('../../services/mcPing');

module.exports = async (req, res, url) => {
  const host = url.searchParams.get('host');
  const port = parseInt(url.searchParams.get('port') || '25565', 10);
  const protocol = parseInt(url.searchParams.get('protocol') || '763', 10);

  if (!host) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: '缺少 host 参数' }));
    return;
  }

  try {
    const result = await pingMinecraft(host, port, protocol);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      host,
      port,
      protocol,
      ...result
    }, null, 2));
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: err.message }, null, 2));
  }
};
