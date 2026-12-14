import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 4000;
createApp().listen(PORT, '127.0.0.1', (error) => {
  if (error) throw error;
  console.log(`CampusSync server on http://localhost:${PORT}`);
}).on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${PORT} is already in use` : error.message);
  process.exit(1);
});
