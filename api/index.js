// Entrypoint serverless para Vercel: exporta la app Express como handler.
// En local/desarrollo se sigue usando src/listen.js (listen clasico).
const { createApp } = require('../src/create-app');

module.exports = createApp();
