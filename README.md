# Portfolio CMS

> **AI disclosure** — OpenAI Codex generated substantial portions of the code, tests, and documentation for Portfolio CMS under human direction.

Build your own portfolio with a built-in editor for game projects, artwork, videos and your résumé. Set it up once, then update the site from your browser. Each installation runs one portfolio with its own Supabase project.

**What visitors see** — Home, Projects, About and Contact pages, plus a case study for each published game. Each case study can include your role, contributions, development process, technical decisions and galleries.

**What you manage** — A private dashboard at `/admin` lets you preview drafts, publish work, reorder sections, choose mobile and desktop crops, embed YouTube videos and update search previews.

## 1. Get the project

Install [Node.js 24](https://nodejs.org/en/download), [FFmpeg](https://ffmpeg.org/download.html) including FFprobe, and create a [Supabase account](https://supabase.com/dashboard). No hosting account is needed for local use.

Download the repository ZIP and extract it, or clone your own copy. Open a terminal in the folder containing `package.json` and run:

```sh
node --version
ffmpeg -version
ffprobe -version
npm ci
```

Copy [`.env.example`](.env.example) to a new file named `.env.local` in this folder. On macOS or Linux, run `cp .env.example .env.local`. In PowerShell, run `Copy-Item .env.example .env.local`.

## 2. Connect your own Supabase project

1. Create a **new, empty** Supabase project with the Data API enabled. Keep the default API schemas. Do not expose `portfolio_private`.
2. Under **Authentication → Users**, create your administrator with an email and password. Confirm the account and copy its User UID. You will sign in with this email and password.
3. Find the project URL and publishable key in the project connection settings. Fill in these three lines in `.env.local` with your own values.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_ADMIN_UID=YOUR_USER_UID
```

Leave the other fields empty for localhost. Never put a password or a service role key in this file. Keep `.env.local` and `.setup/` out of Git.

## 3. Create three private buckets

Under **Storage**, create each bucket with public access **off**. Enable the size and allowed MIME type restrictions exactly as shown. The project-wide limit must allow at least 25 MiB.

| Bucket name | Maximum file size | Allowed MIME types |
| --- | --- | --- |
| `portfolio-images` | 10 MiB (10485760 bytes) | `image/jpeg`, `image/png`, `image/webp` |
| `portfolio-motion` | 25 MiB (26214400 bytes) | `image/gif`, `video/mp4` |
| `portfolio-documents` | 5 MiB (5242880 bytes) | `application/pdf` |

## 4. Install the database once

```sh
npm run setup
```

This generates `.setup/install.sql` on your computer using the administrator UID. It combines all 17 setup steps. **It does not connect to your database.**

1. Open `.setup/install.sql` in your editor and copy the entire file.
2. In your new Supabase project, open **SQL Editor → New query**, paste the file and run it as the database owner.
3. After it succeeds, run [the permission check](supabase/tests/003_public_permissions.sql) in a new query. Success without an exception means the checked grants and row security settings passed.

The installer is for a fresh database only. Do not apply the individual migration templates or rerun the installer after success. If a bucket check fails, correct its settings and retry the entire file in a new query. Regenerate the file if you corrected the UID.

## 5. Start and personalize the site

```sh
npm run dev
```

Open [your portfolio](http://localhost:3000) and [sign in to the dashboard](http://localhost:3000/admin). A fresh installation has no published games.

| In the dashboard | First task |
| --- | --- |
| Site Settings | Enter your name, job title, skills and contact details. Save and publish. |
| Media Library | Upload a cover and describe the image. |
| Projects | Create a draft, add a description and cover, save, then preview. Publish and mark it featured. |
| Section Editor | Choose Home, show Hero and Selected Work, add your introduction and save. Edit the other pages here too. |
| Overview | Review missing content and check the public site in a signed-out browser. |

The first featured project supplies the hero artwork. Enabled homepage sections with no content show a short message. Hide them until you are ready. Page saves publish immediately. Projects can stay in draft.

**How it works** — Next.js and React render the site. Supabase Auth checks who signed in, and database policies control which content each visitor can read. The media route checks visibility before serving files from private buckets. A published image can be downloaded in full, even when cropped. Local and hosted copies using the same Supabase project share content.

[Editor guide](docs/editor-guide.md) · [Publishing checklist](docs/content.md) · [Container setup](docs/container.md)

## 6. Put it online

Use a Docker web service that supports 25 MiB requests. Connect your repository and choose the root [Dockerfile](Dockerfile). Supply both `NEXT_PUBLIC_SUPABASE_*` values at build time and runtime. The admin UID is only needed to generate the SQL.

- Set `ADMIN_ORIGIN` to the exact HTTPS origin you use for the dashboard, for example `https://portfolio.example.org`. Omit the path and trailing slash.
- When ready for indexing, set `SITE_URL` to your public HTTPS origin at build time and runtime. Rebuild. Leaving it empty requests no indexing but does not restrict visitor access.
- Optionally set `GOOGLE_SITE_VERIFICATION` to the content value of the Google Search Console HTML verification tag.

## Check your installation

With the local server running, use a second terminal for `npm test` and `npm run lint`. Some checks require an authenticated test session and are skipped by default. Stop the dev server before running `npm run build` followed by `npm start`. The build downloads fonts from Google Fonts.

| Problem | Check |
| --- | --- |
| Login returns to sign-in | Confirm your Auth user and the UID used during installation belong to the same Supabase project. |
| Upload fails | Check FFprobe, the bucket limits and the hosted admin origin. |
| Project missing from Home | Publish it, enable Featured and show Selected Work. |
| Need to customize the design | Start in [src/components](src/components) and [global styles](src/app/globals.css). Replace [icon.svg](src/app/icon.svg) with your own branding. |

## Contributing

Found a bug or want to improve the editor? Open an issue or send a pull request from your fork. The [contribution guide](CONTRIBUTING.md) explains how to set up a development copy, test changes and submit a pull request.

## License

Portfolio CMS is available under the [MIT License](LICENSE). Keep the copyright and license notice with copies or substantial portions of the software.
