import { createServerApp } from './app';

const port = Number(process.env.PORT) || 8080;
const app = createServerApp();

app.listen(port, '0.0.0.0', () => {
  console.log(`MediBridge server listening on http://0.0.0.0:${port}`);
});
