# Blacksmith - Bugs & Fixes Log

This document records the critical issues tracked and squashed during the environment initialization phase (Docker & TypeScript).

## 1. Google Drive Node Execution Locking
- **Issue**: Attempting to run `npm install` gracefully on the host OS continually locked up because the project root is located inside a Google Drive synced directory (`g:\Meu Drive\...`). Sync processes lock `node_modules` file handles, breaking Node's installation flow.
- **Resolution**: Moved the compilation boundary permanently into the Docker ecosystem (`docker build`). Docker uses isolated Linux volume namespaces preventing Google Drive from locking dependencies. Created a `.dockerignore` file to block corrupted host files from infiltrating the build step.

## 2. Dockerfile Production Dependency Omission
- **Issue**: Previous `Dockerfile` setups executed `npm ci --only=production` directly prior to `npm run build`. This effectively barred Next.js and Typescript (part of `devDependencies`) from installing, breaking the compiler with missing modules.
- **Resolution**: Modified the `Dockerfile` to run `npm ci` with the full dependency tree prior to the Next build layer. 

## 3. Next.js Edge Runtime Crash with Prisma & bcrypt
- **Issue**: `src/middleware.ts` was importing the main NextAuth configuration block (`auth`) from `src/lib/auth.ts`. Because Next.js server middleware is executed exclusively within the V8 Edge Runtime, the environment crashed when the dependency tree encountered `bcryptjs` and `PrismaClient` (since they require pure Node API layers unviable in Edge).
- **Resolution**: Reconstructed `src/middleware.ts` logic. It now extracts session state bypassing the Prisma dependency using NextAuth's Edge-compatible proxy `getToken({ req })` to retrieve `role` variables natively without breaking compilation.

## 4. Alpine Linux OpenSSL Mismatch
- **Issue**: Prisma's client failed with an exception `libssl.so.1.1: No such file or directory` within the Node 20 container image. 
- **Resolution**: Prisma requires functional OpenSSL integrations. I added `openssl` to the base `apk add --no-cache` list in `Dockerfile`.
