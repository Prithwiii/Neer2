# Neer2

Neer2 is a React and Express application for managing residential community services. The client uses Vite and the server uses Node.js, Express, MongoDB, Socket.IO, and optional LiveKit services.

## Environment requirements

- Node.js 20.19 or newer (or Node.js 22.13 or newer)
- npm
- MongoDB running locally or a MongoDB Atlas connection string
- Optional: LiveKit API credentials for intercom features

## Setup

### 1. Clone and install dependencies

```sh
git clone https://github.com/Prithwiii/Neer2.git
cd Neer2
npm --prefix server ci
npm --prefix client ci
```

### 2. Configure the server

Create `server/.env`:

```dotenv
MONGO_URI=mongodb://127.0.0.1:27017/neer2
PORT=5000
CLIENT_URL=http://localhost:5173
NODE_ENV=development

# Generate this value with the command in the section below.
RSA_KEYRING_ROOT_KEYS=

# Generate this value with the command in the section below.
CHAT_HMAC_KEY=

# Password used when creating the initial administrator account.
ADMIN_PASS_NEER=

# Optional LiveKit configuration for intercom features.
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
LIVEKIT_URL=
```

Generate the RSA root keyring:

```sh
cd server
npm run rsa:generate-root
```

Copy the printed `RSA_KEYRING_ROOT_KEYS=...` value into `server/.env`. Then generate the chat HMAC key:

```sh
node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64'))"
```

Set `CHAT_HMAC_KEY` and `ADMIN_PASS_NEER` in `server/.env`, ensuring they are not committed.

### 3. Initialize database keyrings

From `server`:

```sh
npm run rsa:setup
npm run ecc:setup
npm run user-data:setup
```

These commands create the encrypted keyrings required by the server. `RSA_KEYRING_ROOT_KEYS` must remain available on every server start.

### 4. Seed initial data

```sh
npm run seed:all
```

This adds the community resources, contact directory, garages, building layout, and initial administrator account.

## Run locally

Start the backend:

```sh
cd server
npm run dev
```

The API and Socket.IO server run at `http://localhost:5000`.

In a second terminal, start the frontend:

```sh
cd client
npm run dev
```

Open `http://localhost:5173`. The client uses `VITE_API_URL` if set; otherwise it connects to `http://localhost:5000`.

To use a different API URL for the frontend, create `client/.env`:

```dotenv
VITE_API_URL=http://localhost:5000
```

## Tests

Run the server test suite from `server`:

```sh
npm test
```

Build the client from `client`:

```sh
npm run build
npm run lint
```
