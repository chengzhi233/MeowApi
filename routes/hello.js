// routes/hello.js
module.exports = async (req, res, url) => {
  const name = url.searchParams.get('name') || 'World';
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ message: `Hello, ${name}!` }, null, 2));
};
