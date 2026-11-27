import { env } from 'node:process'
import { MongoClient } from 'mongodb'

if (!env.MONGODB_URI) {
  throw new Error('Missing MONGODB_URI environment variable.')
}

const client = new MongoClient(env.MONGODB_URI)
export const dataCollection = client.db('qrcode-trace-db').collection('data-collection')

/** Connect to MongoDB and verify connectivity with a ping command. */
export async function connectDb() {
  await client.connect()
  await client.db('admin').command({ ping: 1 })
  console.log('Successfully connected to MongoDB!')
}
