# Production image, copy all the files and run next
FROM node:22-alpine
WORKDIR /app

ENV NODE_ENV production

# Install a pinned PM2 runtime before removing package managers from the final
# image. pm2-runtime remains PID 1 and forwards container signals to workers.
RUN npm install --global pm2@7.0.4 \
    && apk upgrade --no-cache \
    && rm -rf /usr/local/lib/node_modules/npm \
      /usr/local/lib/node_modules/corepack \
      /opt/yarn-v1.22.22 \
      /usr/local/bin/npm \
      /usr/local/bin/npx \
      /usr/local/bin/yarn \
      /usr/local/bin/yarnpkg


COPY ./public ./public

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY  .next/standalone ./
COPY .next/static ./.next/static
COPY ecosystem.config.cjs ./ecosystem.config.cjs
COPY scripts/generate-runtime-env.cjs ./scripts/generate-runtime-env.cjs

EXPOSE 8087

ENV PORT 8087

# generate-runtime-env.cjs chạy đúng 1 lần (PID 1 của container), TRƯỚC khi pm2-runtime fork
# nhiều worker — tránh N worker cùng ghi 1 file. Xem docs/guidelines/nextjs-runtime-env-guide.md.
CMD ["sh", "-c", "node scripts/generate-runtime-env.cjs && pm2-runtime ecosystem.config.cjs"]
