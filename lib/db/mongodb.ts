import { MongoClient, type Db } from "mongodb";

const globalForMongo = globalThis as typeof globalThis & {
  mongoClientPromise?: Promise<MongoClient>;
  mongoCollectionsPromise?: Promise<void>;
};

function getClientPromise(): Promise<MongoClient> {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required to connect to MongoDB.");
  }
  globalForMongo.mongoClientPromise ??= new MongoClient(process.env.MONGODB_URI).connect();
  return globalForMongo.mongoClientPromise;
}

export async function getMongoDb(): Promise<Db> {
  const client = await getClientPromise();
  const db = client.db(process.env.MONGODB_DATABASE || "ticketing");
  globalForMongo.mongoCollectionsPromise ??= ensureMongoCollections(db);
  await globalForMongo.mongoCollectionsPromise;
  return db;
}

async function ensureMongoCollections(db: Db): Promise<void> {
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const names = new Set(collections.map((collection) => collection.name));

  if (!names.has("event_details")) {
    await db.createCollection("event_details", {
      validator: {
        $jsonSchema: {
          bsonType: "object",
          required: ["eventId", "performers", "technicalRider"],
          properties: {
            eventId: { bsonType: "long" },
            description: { bsonType: "string" },
            performers: { bsonType: "array" },
            technicalRider: { bsonType: "object" },
          },
        },
      },
    });
  }

  if (!names.has("reviews")) {
    await db.createCollection("reviews", {
      validator: {
        $jsonSchema: {
          bsonType: "object",
          required: ["eventId", "userId", "rating", "comment"],
          properties: {
            eventId: { bsonType: "long" },
            userId: { bsonType: "long" },
            rating: { bsonType: "int", minimum: 1, maximum: 5 },
            comment: { bsonType: "string" },
          },
        },
      },
    });
  }

  await Promise.all([
    db.collection("reviews").createIndex({ eventId: 1, userId: 1 }, { unique: true }),
    db.collection("reviews").createIndex({ eventId: 1, createdAt: -1 }),
  ]);
}
