import { Long, MongoClient, type Db, type Document, type UpdateFilter } from "mongodb";
import { ApiError } from "@/lib/utils/rfc9457Builder";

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

const eventDetailsValidator: Document = {
  $jsonSchema: {
    bsonType: "object",
    required: ["eventId", "performers", "technicalRider", "version"],
    properties: {
      eventId: { bsonType: "long" },
      description: { bsonType: "string" },
      performers: { bsonType: "array" },
      technicalRider: { bsonType: "object" },
      riders: { bsonType: "object" },
      version: { bsonType: "long", minimum: 1 },
    },
  },
};

const reviewValidator: Document = {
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
};

export async function getMongoDb(): Promise<Db> {
  const client = await getClientPromise();
  const db = client.db(process.env.MONGODB_DATABASE || "ticketing");
  globalForMongo.mongoCollectionsPromise ??= ensureMongoCollections(db);
  await globalForMongo.mongoCollectionsPromise;
  return db;
}

export async function ensureEventDetails(eventId: Long): Promise<void> {
  const collection = (await getMongoDb()).collection("event_details");
  try {
    await collection.updateOne(
      { eventId },
      {
        $setOnInsert: {
          eventId,
          performers: [],
          technicalRider: {},
          riders: {},
          version: Long.fromInt(1),
        },
      },
      { upsert: true },
    );
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
  }
}

export async function updateEventDetails(
  eventId: Long,
  update: UpdateFilter<Document>,
  expectedVersion?: number | Long,
): Promise<number> {
  await ensureEventDetails(eventId);
  const collection = (await getMongoDb()).collection("event_details");
  const current = await collection.findOne({ eventId }, { projection: { version: 1 } });
  if (!current || (typeof current.version !== "number" && !(current.version instanceof Long))) {
    throw new Error("The event detail document has no valid OCC version.");
  }

  const currentVersion =
    current.version instanceof Long ? current.version : Long.fromNumber(current.version);
  const matchVersion =
    expectedVersion === undefined
      ? currentVersion
      : expectedVersion instanceof Long
        ? expectedVersion
        : Long.fromNumber(expectedVersion);
  const versionedUpdate: UpdateFilter<Document> = {
    ...update,
    $inc: { version: Long.fromInt(1) },
  };
  const result = await collection.updateOne({ eventId, version: matchVersion }, versionedUpdate);
  if (result.matchedCount !== 1) {
    throw new ApiError(
      409,
      "Concurrent event detail update",
      "The event details changed during this request. Reload and try again.",
    );
  }
  return matchVersion.toNumber() + 1;
}

async function ensureMongoCollections(db: Db): Promise<void> {
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const names = new Set(collections.map((collection) => collection.name));

  if (!names.has("event_details")) {
    await db.createCollection("event_details", { validator: eventDetailsValidator });
  } else {
    const eventDetails = db.collection("event_details");
    await eventDetails.updateMany({ performers: { $exists: false } }, { $set: { performers: [] } });
    await eventDetails.updateMany(
      { technicalRider: { $exists: false } },
      { $set: { technicalRider: {} } },
    );
    await eventDetails.updateMany({ riders: { $exists: false } }, { $set: { riders: {} } });
    await eventDetails.updateMany(
      { version: { $exists: false } },
      { $set: { version: Long.fromInt(1) } },
    );
    await db.command({
      collMod: "event_details",
      validator: eventDetailsValidator,
      validationLevel: "strict",
      validationAction: "error",
    });
  }

  if (!names.has("reviews")) {
    await db.createCollection("reviews", { validator: reviewValidator });
  } else {
    await db.command({
      collMod: "reviews",
      validator: reviewValidator,
      validationLevel: "strict",
      validationAction: "error",
    });
  }

  await Promise.all([
    db.collection("event_details").createIndex({ eventId: 1 }, { unique: true }),
    db.collection("reviews").createIndex({ eventId: 1, userId: 1 }, { unique: true }),
    db.collection("reviews").createIndex({ eventId: 1, createdAt: -1 }),
  ]);
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}
