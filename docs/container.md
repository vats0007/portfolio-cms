# Container setup and verification

Run from the game-portfolio repository root. The Dockerfile builds with Node 24 and runs Next as an unprivileged user with Sharp, FFprobe and fonts for sharing cards. The build context excludes local environment files and dependencies. Docker builds require network access for packages and Google Fonts.

| Variable | Build | Runtime |
| --- | --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | Required | Same URL |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Required | Same publishable key |
| ADMIN_ORIGIN | Omit | Exact external HTTPS origin of the admin site, including a nonstandard port if used |
| SITE_URL | Omit until launch | Same as the build |
| PORT | Omit | Host-provided port, default 3000 |

For local testing leave ADMIN_ORIGIN unset. For staging set it to the actual staging HTTPS address without a path. Leave SITE_URL unset to keep indexing disabled. Restrict access to staging separately. For launch set SITE_URL to the final HTTPS origin and rebuild. Never use a service role key in this configuration.

## Local container check

Export the two public Supabase values in your shell. The following commands build a local image with indexing disabled and bind the web server to loopback.

```sh
docker build --build-arg NEXT_PUBLIC_SUPABASE_URL --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY -t portfolio:check .
docker run --rm -p 127.0.0.1:3000:3000 -e NEXT_PUBLIC_SUPABASE_URL -e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY portfolio:check
```

1. Check /robots.txt for Disallow: / and /share/site for a readable image.
2. Visit /admin in a private window. Verify the sign-in redirect and sign in using a test account.
3. In Media Library, upload a disposable PNG, edit its description and remove it. Verify the private preview and confirm that signing out blocks access.
4. Repeat on the actual HTTPS staging domain with the configured ADMIN_ORIGIN. Preserve the browser Origin and Content-Length at the proxy. Test sign-in, sign-out, maximum-size uploads, video seeking and PDF delivery. Check the service memory and timeout limits during transfers.

A 403 with “Invalid request origin” means the browser origin failed the media write check. Check the exact scheme, host and port against ADMIN_ORIGIN and restart the service after configuration changes. Server-side admin authorization still runs after the origin check. Do not bypass either check.
