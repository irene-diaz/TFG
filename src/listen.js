const config = require('./config');
const { createApp } = require('./create-app');

const app = createApp();

app.listen(config.port, () => {
  console.log(`MiplanFitness escuchando en http://localhost:${config.port}`);
});
