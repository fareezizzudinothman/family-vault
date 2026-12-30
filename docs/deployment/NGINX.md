# Nginx

Example: [family-vault.nginx.conf](family-vault.nginx.conf). It is a separate file for one address, so other sites on the same Nginx stay as they are. It was tested with a real Nginx, except for the certificate, which was a made-up one.

1. Copy the file to the server, for example to `/etc/nginx/conf.d/family-vault.conf`.
2. Change the lines marked with `CHANGE`: the address and the certificate.
3. `sudo nginx -t`. Continue only if it says the test is successful.
4. `sudo systemctl reload nginx`.

Nginx must run on the same server as the app, because the app listens on `127.0.0.1`. `http2 on` needs Nginx 1.25 or newer; in older versions write `listen 443 ssl http2;` instead.

## If Nginx runs in a container

Then `127.0.0.1` means the container itself. Give the Nginx container `network_mode: host`, or keep your Nginx as it is and set `HOST` in `.env` to an address of the server that only Nginx can reach.

## What the file takes care of

- **Real addresses.** Limits on password guessing count per IP address. Nginx passes on exactly one address and ignores what visitors claim. This belongs to `TRUST_PROXY_HOPS=1`.
- **Cloudflare.** The address that the tunnel reports is believed only when it comes from this server. If the tunnel runs on another computer, change `set_real_ip_from` to its address.
- **Private files** go straight through and are not kept on the disk of Nginx.
- **Logs** leave out what people search for.
- **Large videos** up to 2 GB. If you raise the limit in Settings above that, raise `client_max_body_size` too.
- **Compression** only for public code, not for private answers.

Do not add `Content-Security-Policy` or other security headers: the app sends them, and two different ones can block pages. Do not turn on `proxy_cache`.
