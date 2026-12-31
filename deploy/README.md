# Deploy

This page covers the VPS stack. The temporary Vercel + Render setup is in [vercel-render.md](vercel-render.md).

## Server setup (once, shared with sports-community)

1. Install Docker (`curl -fsSL https://get.docker.com | sh`), create a deploy user in the `docker` group, turn off SSH password login.
2. Open ports 80 and 443. On Oracle Cloud open them in the Security List and also in the server's iptables.
3. Add 2 GB of swap:

```sh
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

4. Create the networks:

```sh
docker network create --subnet 172.30.10.0/24 ap-edge
docker network create sc-edge
```

5. Start the shared proxy: copy `proxy/` to `~/proxy`, create `~/proxy/.env` from `.env.example`, run `docker compose up -d` there.
   After editing the Caddyfile or `.env`, run `docker compose up -d --force-recreate`.

## App setup (once)

1. DNS: point the three domains at the server.
2. On the server, in `~/autoparts`, create `.env` and `api.env` from the `.example` files here.
3. GitHub, Environment `production`:
   - Secrets: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS` (output of `ssh-keyscan <host>`, checked against the server).
   - Variables: `NEXT_PUBLIC_API_URL` (ends with `/api/v1`), `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_WEB_URL`, `NEXT_PUBLIC_ADMIN_URL`.
   - Optional variable `BUILD_RUNNER`: images are built for ARM unless it is `ubuntu-latest`.

## Release

Merge into `main`, then run Actions > Deploy > Run workflow.

## Migrations

Never automatic. Back up first, run after the image is pulled, from `~/autoparts`:

```sh
docker compose run --rm api sh -c 'goose -dir /migrations postgres "$DATABASE_URL" status'
docker compose run --rm api sh -c 'goose -dir /migrations postgres "$DATABASE_URL" up'
```

On the first release the API needs the schema, so run these before trusting the site.

## Rollback

Set `IMAGE_TAG` in `.env` to an earlier commit SHA, log in to ghcr.io if the package is private, then `docker compose up -d`.
Do not run `goose down` in production; restore the backup instead.
