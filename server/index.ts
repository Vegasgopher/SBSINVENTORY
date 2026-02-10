import express from 'express';
import cors from 'cors';
import routes from './routes.js';

const app = express();
const PORT = Number(process.env.API_PORT) || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.use('/api', routes);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`SBS Inventory API running on http://localhost:${PORT}`);
});
