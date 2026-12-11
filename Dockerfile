FROM node:22.22.1-bookworm-slim AS app
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY app ./app
COPY docker ./docker
COPY supabase/migrations ./supabase/migrations
COPY next.config.ts proxy.ts tsconfig.json ./
RUN npm run build
ENV NODE_ENV=production
CMD ["npm", "run", "start", "--", "--hostname", "0.0.0.0"]

FROM public.ecr.aws/supabase/postgrest:v16.6 AS rest
COPY --from=busybox:1.37.0-musl /bin/busybox /bin/busybox
COPY docker/start-rest.sh /compose/start-rest.sh
ENTRYPOINT ["/bin/busybox", "sh", "/compose/start-rest.sh"]
