import fs from 'fs';
import path from 'path';
import { MongoClient, Db } from 'mongodb';
import { ENV } from './env.ts';

export type Doc = Record<string, any>;

export interface CollectionLike {
  find(filter?: Doc): {
    sort(spec: Record<string, 1 | -1>): any;
    skip(n: number): any;
    limit(n: number): any;
    toArray(): Promise<Doc[]>;
  };
  findOne(filter: Doc): Promise<Doc | null>;
  insertOne(doc: Doc): Promise<{ insertedId: string }>;
  insertMany(docs: Doc[]): Promise<{ insertedCount: number }>;
  updateOne(filter: Doc, update: Doc, options?: { upsert?: boolean }): Promise<{ matchedCount: number; modifiedCount: number; upsertedId?: string }>;
  updateMany(filter: Doc, update: Doc): Promise<{ matchedCount: number; modifiedCount: number }>;
  findOneAndUpdate(
    filter: Doc,
    update: Doc,
    options?: { upsert?: boolean; returnDocument?: 'before' | 'after' }
  ): Promise<Doc | null>;
  deleteOne(filter: Doc): Promise<{ deletedCount: number }>;
  deleteMany(filter: Doc): Promise<{ deletedCount: number }>;
  countDocuments(filter?: Doc): Promise<number>;
  createIndex(spec: Record<string, 1 | -1>, options?: { unique?: boolean; expireAfterSeconds?: number; name?: string }): Promise<string>;
}

export interface BusGoDatabase {
  mode: 'mongodb-atlas' | 'local-mongo-compatible';
  users: CollectionLike;
  admins: CollectionLike;
  buses: CollectionLike;
  routes: CollectionLike;
  schedules: CollectionLike;
  seats: CollectionLike;
  seatReservations: CollectionLike;
  bookings: CollectionLike;
  passengers: CollectionLike;
  payments: CollectionLike;
  coupons: CollectionLike;
  offers: CollectionLike;
  reviews: CollectionLike;
  notifications: CollectionLike;
  otps: CollectionLike;
  withMutex<T>(key: string, fn: () => Promise<T>): Promise<T>;
}

// Per-key async mutex ensuring atomic serialization for concurrent seat locks
const mutexChains = new Map<string, Promise<any>>();

async function runWithMutex<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = mutexChains.get(key) || Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => next);
  mutexChains.set(key, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (mutexChains.get(key) === chained) {
      mutexChains.delete(key);
    }
  }
}

function getNested(obj: Doc, dottedKey: string): any {
  const parts = dottedKey.split('.');
  let cur: any = obj;
  for (const p of parts) {
    if (cur == null) return undefined;
    cur = cur[p];
  }
  return cur;
}

function setNested(obj: Doc, dottedKey: string, value: any): void {
  const parts = dottedKey.split('.');
  let cur: any = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== 'object') cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

function toComparable(val: any): any {
  if (val instanceof Date) return val.getTime();
  return val;
}

function matchCondition(actual: any, condition: any): boolean {
  if (condition instanceof RegExp) {
    return typeof actual === 'string' && condition.test(actual);
  }
  if (condition && typeof condition === 'object' && !(condition instanceof Date) && !Array.isArray(condition)) {
    const keys = Object.keys(condition);
    if (keys.some((k) => k.startsWith('$'))) {
      for (const op of keys) {
        const expected = condition[op];
        if (op === '$eq' && toComparable(actual) !== toComparable(expected)) return false;
        if (op === '$ne' && toComparable(actual) === toComparable(expected)) return false;
        if (op === '$gt' && !(actual != null && toComparable(actual) > toComparable(expected))) return false;
        if (op === '$gte' && !(actual != null && toComparable(actual) >= toComparable(expected))) return false;
        if (op === '$lt' && !(actual != null && toComparable(actual) < toComparable(expected))) return false;
        if (op === '$lte' && !(actual != null && toComparable(actual) <= toComparable(expected))) return false;
        if (op === '$in') {
          if (!Array.isArray(expected)) return false;
          if (Array.isArray(actual)) {
            if (!actual.some((a) => expected.includes(a))) return false;
          } else if (!expected.includes(actual)) return false;
        }
        if (op === '$nin') {
          if (Array.isArray(expected) && expected.includes(actual)) return false;
        }
        if (op === '$regex') {
          const flags = typeof condition.$options === 'string' ? condition.$options : '';
          const re = expected instanceof RegExp ? expected : new RegExp(String(expected), flags);
          if (typeof actual !== 'string' || !re.test(actual)) return false;
        }
        if (op === '$exists') {
          const exists = actual !== undefined;
          if (Boolean(expected) !== exists) return false;
        }
      }
      return true;
    }
  }
  if (Array.isArray(actual) && !Array.isArray(condition)) {
    return actual.includes(condition);
  }
  return toComparable(actual) === toComparable(condition);
}

function matchesFilter(doc: Doc, filter: Doc = {}): boolean {
  for (const [key, value] of Object.entries(filter)) {
    if (key === '$or') {
      if (!Array.isArray(value) || !value.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (key === '$and') {
      if (!Array.isArray(value) || !value.every((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    const actual = getNested(doc, key);
    if (!matchCondition(actual, value)) return false;
  }
  return true;
}

function applyUpdate(doc: Doc, update: Doc, isInsert = false): void {
  const hasOperator = Object.keys(update).some((k) => k.startsWith('$'));
  if (!hasOperator) {
    for (const [k, v] of Object.entries(update)) {
      doc[k] = structuredClone(v);
    }
    return;
  }
  if (update.$set) {
    for (const [k, v] of Object.entries(update.$set)) {
      setNested(doc, k, structuredClone(v));
    }
  }
  if (isInsert && update.$setOnInsert) {
    for (const [k, v] of Object.entries(update.$setOnInsert)) {
      if (getNested(doc, k) === undefined) {
        setNested(doc, k, structuredClone(v));
      }
    }
  }
  if (update.$inc) {
    for (const [k, v] of Object.entries(update.$inc)) {
      const cur = Number(getNested(doc, k) || 0);
      setNested(doc, k, cur + Number(v));
    }
  }
  if (update.$unset) {
    for (const k of Object.keys(update.$unset)) {
      delete doc[k];
    }
  }
  if (update.$push) {
    for (const [k, v] of Object.entries(update.$push)) {
      const arr = Array.isArray(getNested(doc, k)) ? [...getNested(doc, k)] : [];
      if (v && typeof v === 'object' && '$each' in v && Array.isArray((v as any).$each)) {
        arr.push(...structuredClone((v as any).$each));
      } else {
        arr.push(structuredClone(v));
      }
      setNested(doc, k, arr);
    }
  }
  if (update.$pull) {
    for (const [k, v] of Object.entries(update.$pull)) {
      const arr = Array.isArray(getNested(doc, k)) ? getNested(doc, k) : [];
      const next = arr.filter((item: any) => {
        if (v && typeof v === 'object') {
          return !matchesFilter(item, v as Doc);
        }
        return item !== v;
      });
      setNested(doc, k, next);
    }
  }
}

function reviveDates(value: any): any {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    return new Date(value);
  }
  if (Array.isArray(value)) return value.map(reviveDates);
  if (value && typeof value === 'object') {
    const out: Doc = {};
    for (const [k, v] of Object.entries(value)) out[k] = reviveDates(v);
    return out;
  }
  return value;
}

class LocalMongoStore {
  private filePath: string;
  private collections: Record<string, Doc[]> = {};
  private uniqueIndexes: Record<string, string[][]> = {};
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.load();
  }

  private load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const [k, arr] of Object.entries(parsed)) {
            if (Array.isArray(arr)) this.collections[k] = arr.map(reviveDates);
          }
        }
      }
    } catch {
      this.collections = {};
    }
  }

  scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        const dir = path.dirname(this.filePath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const tmp = `${this.filePath}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.collections), 'utf8');
        fs.renameSync(tmp, this.filePath);
      } catch {
        // non-fatal in preview
      }
    }, 60);
  }

  getCollection(name: string): CollectionLike {
    const self = this;
    if (!self.collections[name]) self.collections[name] = [];
    if (!self.uniqueIndexes[name]) self.uniqueIndexes[name] = [];

    const checkUnique = (candidate: Doc, skipId?: string) => {
      const idxs = self.uniqueIndexes[name];
      const rows = self.collections[name];
      for (const fields of idxs) {
        const candidateValues = fields.map((f) => getNested(candidate, f));
        if (candidateValues.some((v) => v === undefined || v === null)) continue;
        for (const existing of rows) {
          if (skipId && existing._id === skipId) continue;
          const matches = fields.every((f, idx) => toComparable(getNested(existing, f)) === toComparable(candidateValues[idx]));
          if (matches) {
            const err: any = new Error(`E11000 duplicate key error on ${name} (${fields.join(', ')})`);
            err.code = 11000;
            throw err;
          }
        }
      }
    };

    const collection: CollectionLike = {
      find(filter: Doc = {}) {
        let sortSpec: Record<string, 1 | -1> | null = null;
        let skipCount = 0;
        let limitCount = 0;

        const cursor = {
          sort(spec: Record<string, 1 | -1>) {
            sortSpec = spec;
            return cursor;
          },
          skip(n: number) {
            skipCount = Math.max(0, n);
            return cursor;
          },
          limit(n: number) {
            limitCount = Math.max(0, n);
            return cursor;
          },
          async toArray() {
            let result = (self.collections[name] || []).filter((d: Doc) => matchesFilter(d, filter));
            if (sortSpec) {
              const entries = Object.entries(sortSpec);
              result.sort((a: Doc, b: Doc) => {
                for (const [k, dir] of entries) {
                  const av = toComparable(getNested(a, k));
                  const bv = toComparable(getNested(b, k));
                  if (av === bv) continue;
                  if (av == null) return 1;
                  if (bv == null) return -1;
                  return av < bv ? -dir : dir;
                }
                return 0;
              });
            }
            if (skipCount > 0) result = result.slice(skipCount);
            if (limitCount > 0) result = result.slice(0, limitCount);
            return result.map((d: Doc) => structuredClone(d));
          },
        };
        return cursor;
      },
      async findOne(filter: Doc) {
        const hit = (self.collections[name] || []).find((d: Doc) => matchesFilter(d, filter));
        return hit ? structuredClone(hit) : null;
      },
      async insertOne(doc: Doc) {
        return runWithMutex(`col:${name}`, async () => {
          const cloned = structuredClone(doc);
          if (!cloned._id) cloned._id = `${name}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
          checkUnique(cloned);
          self.collections[name].push(cloned);
          self.scheduleSave();
          return { insertedId: String(cloned._id) };
        });
      },
      async insertMany(docs: Doc[]) {
        return runWithMutex(`col:${name}`, async () => {
          let count = 0;
          for (const doc of docs) {
            const cloned = structuredClone(doc);
            if (!cloned._id) cloned._id = `${name}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
            checkUnique(cloned);
            self.collections[name].push(cloned);
            count++;
          }
          self.scheduleSave();
          return { insertedCount: count };
        });
      },
      async updateOne(filter: Doc, update: Doc, options = {}) {
        return runWithMutex(`col:${name}`, async () => {
          const rows = self.collections[name];
          const idx = rows.findIndex((d: Doc) => matchesFilter(d, filter));
          if (idx === -1) {
            if (options.upsert) {
              const newDoc: Doc = {};
              for (const [k, v] of Object.entries(filter)) {
                if (!k.startsWith('$') && (typeof v !== 'object' || v instanceof Date || v === null)) {
                  setNested(newDoc, k, structuredClone(v));
                }
              }
              applyUpdate(newDoc, update, true);
              if (!newDoc._id) newDoc._id = `${name}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
              checkUnique(newDoc);
              rows.push(newDoc);
              self.scheduleSave();
              return { matchedCount: 0, modifiedCount: 0, upsertedId: String(newDoc._id) };
            }
            return { matchedCount: 0, modifiedCount: 0 };
          }
          const copy = structuredClone(rows[idx]);
          applyUpdate(copy, update, false);
          checkUnique(copy, copy._id);
          rows[idx] = copy;
          self.scheduleSave();
          return { matchedCount: 1, modifiedCount: 1 };
        });
      },
      async updateMany(filter: Doc, update: Doc) {
        return runWithMutex(`col:${name}`, async () => {
          const rows = self.collections[name];
          let count = 0;
          for (let i = 0; i < rows.length; i++) {
            if (matchesFilter(rows[i], filter)) {
              const copy = structuredClone(rows[i]);
              applyUpdate(copy, update, false);
              rows[i] = copy;
              count++;
            }
          }
          if (count > 0) self.scheduleSave();
          return { matchedCount: count, modifiedCount: count };
        });
      },
      async findOneAndUpdate(filter: Doc, update: Doc, options = {}) {
        return runWithMutex(`col:${name}`, async () => {
          const rows = self.collections[name];
          const idx = rows.findIndex((d: Doc) => matchesFilter(d, filter));
          if (idx === -1) {
            if (options.upsert) {
              const newDoc: Doc = {};
              for (const [k, v] of Object.entries(filter)) {
                if (!k.startsWith('$') && (typeof v !== 'object' || v instanceof Date || v === null)) {
                  setNested(newDoc, k, structuredClone(v));
                }
              }
              applyUpdate(newDoc, update, true);
              if (!newDoc._id) newDoc._id = `${name}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
              checkUnique(newDoc);
              rows.push(newDoc);
              self.scheduleSave();
              return options.returnDocument === 'before' ? null : structuredClone(newDoc);
            }
            return null;
          }
          const before = structuredClone(rows[idx]);
          const after = structuredClone(rows[idx]);
          applyUpdate(after, update, false);
          checkUnique(after, after._id);
          rows[idx] = after;
          self.scheduleSave();
          return options.returnDocument === 'before' ? before : structuredClone(after);
        });
      },
      async deleteOne(filter: Doc) {
        return runWithMutex(`col:${name}`, async () => {
          const rows = self.collections[name];
          const idx = rows.findIndex((d: Doc) => matchesFilter(d, filter));
          if (idx === -1) return { deletedCount: 0 };
          rows.splice(idx, 1);
          self.scheduleSave();
          return { deletedCount: 1 };
        });
      },
      async deleteMany(filter: Doc) {
        return runWithMutex(`col:${name}`, async () => {
          const rows = self.collections[name];
          const beforeLen = rows.length;
          self.collections[name] = rows.filter((d: Doc) => !matchesFilter(d, filter));
          const deleted = beforeLen - self.collections[name].length;
          if (deleted > 0) self.scheduleSave();
          return { deletedCount: deleted };
        });
      },
      async countDocuments(filter: Doc = {}) {
        return (self.collections[name] || []).filter((d: Doc) => matchesFilter(d, filter)).length;
      },
      async createIndex(spec: Record<string, 1 | -1>, options = {}) {
        const fields = Object.keys(spec);
        if (options.unique) {
          const sig = fields.join('|');
          if (!self.uniqueIndexes[name].some((i: string[]) => i.join('|') === sig)) {
            self.uniqueIndexes[name].push(fields);
          }
        }
        return options.name || fields.join('_');
      },
    };

    return collection;
  }
}

let dbInstance: BusGoDatabase | null = null;
let mongoClient: MongoClient | null = null;

function wrapMongoDb(db: Db): BusGoDatabase {
  const wrap = (name: string) => db.collection(name) as unknown as CollectionLike;
  return {
    mode: 'mongodb-atlas',
    users: wrap('users'),
    admins: wrap('admins'),
    buses: wrap('buses'),
    routes: wrap('routes'),
    schedules: wrap('schedules'),
    seats: wrap('seats'),
    seatReservations: wrap('seatReservations'),
    bookings: wrap('bookings'),
    passengers: wrap('passengers'),
    payments: wrap('payments'),
    coupons: wrap('coupons'),
    offers: wrap('offers'),
    reviews: wrap('reviews'),
    notifications: wrap('notifications'),
    otps: wrap('otps'),
    withMutex: runWithMutex,
  };
}

function wrapLocalStore(): BusGoDatabase {
  const storePath = path.resolve(process.cwd(), '.data', 'busgo-mongo.json');
  const store = new LocalMongoStore(storePath);
  return {
    mode: 'local-mongo-compatible',
    users: store.getCollection('users'),
    admins: store.getCollection('admins'),
    buses: store.getCollection('buses'),
    routes: store.getCollection('routes'),
    schedules: store.getCollection('schedules'),
    seats: store.getCollection('seats'),
    seatReservations: store.getCollection('seatReservations'),
    bookings: store.getCollection('bookings'),
    passengers: store.getCollection('passengers'),
    payments: store.getCollection('payments'),
    coupons: store.getCollection('coupons'),
    offers: store.getCollection('offers'),
    reviews: store.getCollection('reviews'),
    notifications: store.getCollection('notifications'),
    otps: store.getCollection('otps'),
    withMutex: runWithMutex,
  };
}

async function ensureIndexes(database: BusGoDatabase) {
  await Promise.all([
    database.users.createIndex({ email: 1 }, { unique: true, name: 'uniq_user_email' }),
    database.admins.createIndex({ email: 1 }, { unique: true, name: 'uniq_admin_email' }),
    database.buses.createIndex({ registrationNumber: 1 }, { unique: true, name: 'uniq_bus_reg' }),
    database.seats.createIndex({ scheduleId: 1, seatNumber: 1 }, { unique: true, name: 'uniq_schedule_seat' }),
    database.seatReservations.createIndex({ scheduleId: 1, seatNumber: 1 }, { unique: true, name: 'uniq_reservation_seat' }),
    database.seatReservations.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'ttl_reservation_expiry' }),
    database.bookings.createIndex({ bookingCode: 1 }, { unique: true, name: 'uniq_booking_code' }),
    database.coupons.createIndex({ code: 1 }, { unique: true, name: 'uniq_coupon_code' }),
    database.payments.createIndex({ orderId: 1 }, { unique: true, name: 'uniq_payment_order' }),
  ]);
}

export async function connectDatabase(): Promise<BusGoDatabase> {
  if (dbInstance) return dbInstance;

  if (ENV.MONGODB_URI) {
    try {
      mongoClient = new MongoClient(ENV.MONGODB_URI, {
        serverSelectionTimeoutMS: 6000,
      });
      await mongoClient.connect();
      const db = mongoClient.db(ENV.MONGODB_DB_NAME);
      dbInstance = wrapMongoDb(db);
      await ensureIndexes(dbInstance);
      console.log(`[BusGo DB] Connected to MongoDB (${ENV.MONGODB_DB_NAME})`);
      return dbInstance;
    } catch (err) {
      console.warn('[BusGo DB] Failed to connect to MONGODB_URI, falling back to local atomic Mongo-compatible store:', (err as Error).message);
    }
  } else {
    console.log('[BusGo DB] MONGODB_URI not set. Using local atomic Mongo-compatible store for preview (set MONGODB_URI for MongoDB Atlas).');
  }

  dbInstance = wrapLocalStore();
  await ensureIndexes(dbInstance);
  return dbInstance;
}

export function getDb(): BusGoDatabase {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call connectDatabase() first.');
  }
  return dbInstance;
}
