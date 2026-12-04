FROM node:22-slim
WORKDIR /app
COPY server ./server
COPY src/tax.js ./src/tax.js
ENV NODE_ENV=production PORT=8787 BB_DB=/data/beautybusiness.db
VOLUME /data
EXPOSE 8787
USER node
CMD ["node","server/server.js"]
# First run prints a one-time administrator password in the container log (or set BB_ADMIN_EMAIL / BB_ADMIN_PASSWORD). Put a TLS-terminating proxy (Caddy, nginx, a cloud load balancer) in front.
