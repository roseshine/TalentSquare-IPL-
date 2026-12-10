'use strict';

const { MongoClient } = require('mongodb');

const defaultUri = 'mongodb://127.0.0.1:27017/?replicaSet=talentSquare';
const collections = {
  accounts_user: [{ email_key: 1 }, { username: 1 }],
  accounts_participantprofile: [{ user_id: 1 }],
  accounts_organizerprofile: [{ user_id: 1 }],
  accounts_recruiterprofile: [{ user_id: 1 }],
  accounts_profileimage: [{ user_id: 1, kind: 1 }],
  notifications: [],
  auth_group: [{ name: 1 }],
  auth_permission: [{ content_type_id: 1, codename: 1 }],
  django_content_type: [{ app_label: 1, model: 1 }],
  accounts_user_user_permissions: [{ user_id: 1, permission_id: 1 }],
  accounts_user_groups: [{ user_id: 1, group_id: 1 }],
  auth_group_permissions: [{ group_id: 1, permission_id: 1 }],
  competitions_competition: [],
  competitions_competitionbookmark: [{ participant_id: 1, competition_id: 1 }],
  competitions_competitionregistration: [{ participant_id: 1, competition_id: 1 }],
  competitions_externalparticipation: [{ participant_id: 1, competition_id: 1 }],
  jobfairs_jobfair: [],
  jobfairs_jobfairattendanceregistration: [{ participant_id: 1, job_fair_id: 1 }],
  jobfairs_jobfairbookmark: [{ participant_id: 1, job_fair_id: 1 }],
  jobfairs_jobfairreview: []
};
const expiringCollections = ['node_sessions', 'node_password_resets'];

function document(name, values) {
  if (name === 'accounts_user' && typeof values.email === 'string') {
    return { ...values, email_key: values.email.toLowerCase() };
  }
  return values;
}

function literalSearch(text, exact = false) {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(exact ? '^' + escaped + '$' : escaped, 'i');
}

async function openDatabase({
  uri = process.env.TALENT_SQUARE_MONGO_URI || defaultUri,
  name = process.env.TALENT_SQUARE_MONGO_DB || 'talent_square'
} = {}) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000, promoteBuffers: true });
  try {
    await client.connect();
    const database = client.db(name);
    const hello = await database.command({ hello: 1 });
    if (!hello.setName && hello.msg !== 'isdbgrid') {
      throw new Error('Talent Square requires a MongoDB replica set or sharded cluster.');
    }
    const counters = database.collection('counters');
    for (const [collection, uniqueKeys] of Object.entries(collections)) {
      const records = database.collection(collection);
      await records.createIndex({ id: 1 }, { unique: true });
      for (const keys of uniqueKeys) await records.createIndex(keys, { unique: true });
      await counters.updateOne({ _id: collection }, { $setOnInsert: { value: 0 } }, { upsert: true });
    }
    for (const collection of expiringCollections) {
      const records = database.collection(collection);
      await records.createIndex({ token_hash: 1 }, { unique: true });
      await records.createIndex({ user_id: 1 });
      await records.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });
    }
    const notifications = database.collection('notifications');
    await notifications.createIndex({ user_id: 1, id: -1 });
    await notifications.createIndex({ user_id: 1, read_at: 1 });

    function operations(session) {
      const options = { session };
      const records = collection => database.collection(collection);
      async function reserveIds(collection, count) {
        const counter = await counters.findOneAndUpdate({ _id: collection }, { $inc: { value: count } },
          { ...options, returnDocument: 'after' });
        return counter.value - count + 1;
      }
      return {
        get: (collection, filter, projection = {}) => records(collection).findOne(filter, {
          ...options, projection: { ...projection, _id: 0 }
        }),
        all: (collection, filter = {}, query = {}) => records(collection).find(filter, {
          ...query, ...options, projection: { ...query.projection, _id: 0 }
        }).toArray(),
        aggregate: (collection, pipeline) => records(collection).aggregate(pipeline, options).toArray(),
        count: (collection, filter = {}) => records(collection).countDocuments(filter, options),
        distinct: (collection, field, filter = {}) => records(collection).distinct(field, filter, options),
        async insert(collection, values) {
          if (expiringCollections.includes(collection)) {
            await records(collection).insertOne(values, options);
            return;
          }
          const id = await reserveIds(collection, 1);
          await records(collection).insertOne({ ...document(collection, values), id }, options);
          return id;
        },
        async insertMany(collection, rows) {
          if (!rows.length) return;
          const firstId = await reserveIds(collection, rows.length);
          await records(collection).insertMany(rows.map((row, index) => ({ ...document(collection, row), id: firstId + index })), options);
        },
        update: (collection, id, values) => records(collection).updateOne({ id: Number(id) },
          { $set: document(collection, values) }, options),
        updateOne: (collection, filter, values) => records(collection).updateOne(filter,
          { $set: document(collection, values) }, options),
        updateMany: (collection, filter, values) => records(collection).updateMany(filter,
          { $set: document(collection, values) }, options),
        remove: (collection, filter) => records(collection).deleteMany(filter, options)
      };
    }

    return {
      ...operations(),
      transaction: operation => client.withSession(session =>
        session.withTransaction(() => operation(operations(session)), { readConcern: { level: 'snapshot' } })),
      ping: () => database.command({ ping: 1 }),
      close: () => client.close()
    };
  } catch (error) {
    await client.close();
    throw error;
  }
}

module.exports = { openDatabase, literalSearch, defaultUri };
