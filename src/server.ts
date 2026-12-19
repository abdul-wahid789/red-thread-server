import express, { type Express, type Request, type Response } from 'express';
const PORT: number = 5000
const app: Express = express();

app.get('/', (req: Request, res: Response) => {
  res.send('Hello World!');
});

app.listen(PORT, () => {
  console.log("Server running on port", PORT)
});