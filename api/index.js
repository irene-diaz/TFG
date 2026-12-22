// Entrypoint serverless para Vercel: exporta la app Express como handler.
// En local/desarrollo se sigue usando src/server.js (listen clasico).
const { createApp } = require('../src/app');

module.exports = createApp();
