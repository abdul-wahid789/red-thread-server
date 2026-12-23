import "dotenv/config";
import app from "./app.ts";
import { connectDB } from "./config/db.ts";

const PORT = Number(process.env.PORT ?? 5000);

async function startServer() {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
