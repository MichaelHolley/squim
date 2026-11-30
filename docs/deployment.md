# Deploying squim

## GitHub OAuth app

1. On GitHub, click your profile picture, then **Settings → Developer settings → OAuth apps → New OAuth App** (**Register a new application** if it's your first).
2. Fill in the form, using your domain:

   | Field                      | Value                                                |
   | -------------------------- | ---------------------------------------------------- |
   | Application name           | `squim`                                              |
   | Homepage URL               | `https://squim.example.com`                          |
   | Authorization callback URL | `https://squim.example.com/api/auth/callback/github` |

3. Leave **Enable Device Flow** unchecked and turn **Allow wildcard matching** off if you see it.
4. Click **Register application** and copy the **Client ID** into `GITHUB_CLIENT_ID`.
5. Click **Generate a new client secret** and copy it into `GITHUB_CLIENT_SECRET`. It's shown only once.

## compose.yml

```yaml
name: squim

services:
  squim:
    image: mpholley/squim:latest
    restart: unless-stopped
    environment:
      ORIGIN: https://${SQUIM_DOMAIN:?}
      BETTER_AUTH_SECRET: ${BETTER_AUTH_SECRET:?}
      GITHUB_CLIENT_ID: ${GITHUB_CLIENT_ID:?}
      GITHUB_CLIENT_SECRET: ${GITHUB_CLIENT_SECRET:?}
    volumes:
      - squim-data:/data
    networks:
      - proxy
    labels:
      - com.centurylinklabs.watchtower.enable=true
      - traefik.enable=true
      - traefik.http.routers.squim.rule=Host(`${SQUIM_DOMAIN}`)
      - traefik.http.routers.squim.entrypoints=websecure
      - traefik.http.services.squim.loadbalancer.server.port=3000

networks:
  proxy:
    external: true

volumes:
  squim-data:
```
