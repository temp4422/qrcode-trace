import http from 'node:http'
import { env } from 'node:process'
import { connectDb } from './db.js'
import { handleRequest } from './controllers/apiRouter.js'

if (!env.MONGODB_URI || !env.HOSTNAME || !env.PORT) {
  throw new Error('Missing environment variable.')
}

connectDb().catch((err) => console.error('MongoDB connection error:', err))

const server = http.createServer(handleRequest)
const hostname = env.HOSTNAME || '0.0.0.0'
const port = Number(env.PORT) || 3000

server.listen(port, hostname, () => {
  console.log(`Server running at http://${hostname}:${port}/`)
})
