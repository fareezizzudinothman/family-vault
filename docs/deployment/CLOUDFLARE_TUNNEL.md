# Cloudflare Tunnel

Lets the family use the app outside the home without opening a port in the router. **Not rehearsed**: it needs your Cloudflare account. The part between the tunnel and the app was tested with a pretended tunnel.

## Know this first

- Cloudflare decrypts the traffic and encrypts it again. Technically it could read passwords and documents while they pass. If you do not want that, use a VPN to your home, such as WireGuard or Tailscale, instead of the tunnel.
- Cloudflare's free plan accepts at most 100 MB per upload. Larger videos fail from outside. At home, let the address point directly to the server in your own DNS; then they go through Nginx without this limit.

## Set up

1. In the Cloudflare dashboard, open Zero Trust, then the tunnels, and make a tunnel of the type `cloudflared`. Install it on the server as the page says. The token is a password: do not put it in Git.
2. Add a public hostname, such as `vault.example.com`, with one of these services:
   - Through Nginx: `https://localhost:443`. Under TLS, set the Origin Server Name to `vault.example.com`.
   - Without Nginx: `http://localhost:3100`.
3. In both cases `TRUST_PROXY_HOPS` stays `1`.

If you use a configuration file instead of the dashboard:

```yaml
tunnel: <id>
credentials-file: /etc/cloudflared/<id>.json
ingress:
  - hostname: vault.example.com
    service: https://localhost:443
    originRequest:
      originServerName: vault.example.com
  - service: http_status:404
```

## Settings for this address in Cloudflare

- **Caching:** Browser Cache TTL "Respect Existing Headers". Otherwise phones learn about new versions late.
- **Cache rule:** Bypass cache for this hostname. Private answers already say that they must not be kept; this is a second lock.
- **Off:** Rocket Loader, Email Address Obfuscation and Web Analytics' automatic script. They change pages, and the app blocks foreign scripts.
- **SSL/TLS:** Always Use HTTPS on.

## A second door

With Cloudflare Access, visitors must first confirm an email address before they even see the login page. This is recommended, because it hides the app from everyone else. Two effects:

- The installed app must confirm again when that login ends. Choose a long session, such as one month.
- Some phones cannot read the app's name and symbol while installing. If that happens, add a rule in Access that lets `/manifest.json`, `/icons/*` and `/sw.js` through. These are public anyway.

## Check

Log in from mobile data, then look at Accounts, Activity: the address must be that of your phone's network. If it says `127.0.0.1`, all visitors share one limit for wrong passwords; see [Nginx](NGINX.md).
