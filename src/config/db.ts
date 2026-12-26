import { MongoClient, type Db } from "mongodb";

const uri =
  process.env.MONGODB_URI ??
  `mongodb://${process.env.MONGO_DB_USERNAME}:${process.env.MONGO_DB_PASSWORD}@ac-dqhvld3-shard-00-00.bt9b9yg.mongodb.net:27017,ac-dqhvld3-shard-00-01.bt9b9yg.mongodb.net:27017,ac-dqhvld3-shard-00-02.bt9b9yg.mongodb.net:27017/?ssl=true&replicaSet=atlas-14bbbk-shard-0&authSource=admin`;

const client = new MongoClient(uri);
let dbInstance: Db | null = null;
let connectPromise: Promise<Db> | null = null;

export async function connectDB(): Promise<Db> {
  if (dbInstance) return dbInstance;
  if (!connectPromise) {
    connectPromise = client
      .connect()
      .then(() => {
        dbInstance = client.db("red-thread");
        return dbInstance;
      })
      .catch((err) => {
        connectPromise = null;
        throw err;
      });
  }
  return connectPromise;
}

export function getDb(): Db {
  if (!dbInstance) {
    throw new Error("Database not initialized. Call connectDB() first.");
  }
  return dbInstance;
}
