# Editing and testing the portfolio

[Back to the README](../README.md) · [Content checklist](content.md)

**Check the Supabase project before editing.** A local editor connected to the live
database changes the same content as the hosted editor. Use a separate project
for write tests and disposable drafts.

## Admin media

Open `/admin/media` to manage files. Run the
Next.js server with ffprobe (from FFmpeg) on its PATH. The host must accept
25 MiB request bodies. Files travel through the authenticated Node route.
Photos and screenshots have a 10 MiB limit, GIF and MP4 a 25 MiB limit, and
PDF a 5 MiB limit. PDFs receive a header and end marker check only. Upload
trusted documents. Preview and upload verification buffer the full file.

To exercise the local API with a test administrator, run the dev server and
provide TEST_ADMIN_COOKIE in your private test environment. Use a short-lived
test session and never commit or share the cookie. Run
`TEST_MEDIA_WRITE=1 node --test tests/routes.test.mjs` to include a temporary
PNG upload, read, edit and removal. The write test uses the configured
Supabase project. If interrupted, look for the unique test-*.png in the library.

## Project publishing

Use /admin/projects to create a draft. The eight case study sections start
empty. Contributions, results, reception and links reuse project fields.
Attach step media in Development Process and ordered artwork in Gallery.
Save before using the private preview. The editor saves all project fields,
sections and placements together. Removing a placement keeps the library file.

Published projects appear in /projects and /projects/<slug>. Enable Selected Work in Home to display featured projects. The hero uses
the cover of the first featured project in display order when both sections are visible. The
public client never forwards admin cookies. Public pages read on each request,
so reload any already-open page after editing. Hiding a placement does not
make a file private if another published page, cover or section uses it.
Project summary fields remain public while the project is published even if
the related detail section is hidden. Use drafts for confidential work.

## Visual case study blocks

Inside any case study section, add a content block to place paragraphs above,
below or alongside one to four columns of media. Layout labels describe the
position of the text. Group the captures for each row in a single block.
Use blank lines for paragraphs and `[label](https://example.org)` for links.
One attachment spans its available column. Tablet and mobile layouts reduce
the gallery column count. The preview shows the current block including
unsaved edits. The private project preview shows the last saved version.

Crops are reversible display settings. The source file remains accessible in
full when published, including in the image viewer. Never use a crop to hide
sensitive information. Library defaults are copied into new placements.
Adjust a placement independently or clear its crop to use the layout default.
YouTube URLs are stored as video IDs and start seconds. Embeds require the
video owner to allow embedding. Hiding a block does not change YouTube's
own video visibility.

## Standalone page sections

Open /admin/sections and choose Home, Projects, About or Contact. The first
save activates the selected page's database content. Until then the public
route uses the existing layout and copy. Every save publishes immediately.

Use Hide or Show for built-in sections and the arrows to change reading order.
For a custom section, add a heading and body copy, then optionally attach
images, video or YouTube links. Preview layout shows the unsaved custom
section. Removing a custom section detaches its media on save and keeps the
library files. Hiding a section controls that placement only. Shared profiles,
email, résumé and skills still use the existing site data. Project visibility
is managed in Projects independently of the homepage or archive layout.

## Global site settings

Open
`/admin/settings` to publish identity, profiles, email, skills, résumé,
copyright and default search metadata. Page-specific headings and section
visibility remain in the Section Editor. The footer adds the current year
and replaces `[Your Name]` with the published full name.

Uploads enter the Media Library immediately. Save & publish changes the
public résumé selection. Previous PDFs remain in the library. Check
`/resume` in a private window after publishing and again after hiding the
résumé. A hidden résumé returns HTTP 404. Public pages read the filtered
settings view with the visitor client, even when an administrator is signed in.

## Admin edit protection

The workspace warns before leaving a modified editor, signing out or
interrupting a save or upload. It keeps no local copy of private content.
Refresh and tab close use the browser's own prompt, which depends on user
interaction and may be skipped when a mobile browser is suspended or killed.
Save before switching apps. A successful upload remains in the library even
if you discard the edit that would have attached it to a project.

To regression-test with a disposable draft on localhost:

1. Open Projects and create a new draft. Edit only the case study, then
   follow Back to Projects. Cancel and check the edit remains.
2. Change the title, then try browser Back, reload, and Sign Out separately.
   Cancel each time. The in-page case study link and a new-tab preview
   should still work without prompting.
3. In the Section Editor, hide a section and switch pages. Cancel and check
   the visibility toggle. Confirm departure to leave without saving.
4. Clear the required name in Site Settings and try to publish. Check that
   leaving still warns. Restore the name and confirm the warning clears
   after a successful save on a test site.
5. Change media alt text and press Escape. Cancel the prompt, then open
   and cancel Remove. Check the text survives both actions.
6. During a test upload, try a sidebar link and cancel the warning.
   Check that progress continues and the guard clears after completion.

## About artwork and public content checks

Open `/admin/sections?page=%2Fabout`, expand the introduction and choose
one library image or upload a new one. Adjust the crop, description, caption
and Show media switch, then save. Detaching keeps the library file. An image
used elsewhere on a published page may remain public at that other placement.

The public site omits exact starter phrases and empty skill groups. The
original fields remain editable. Check the dashboard for unpublished page
defaults, visibility and missing descriptions. Its image count is based on
public library records. Individual placements can override that description.

## Search and sharing

- Site Settings lets you change the default title, description and sharing image.
- Projects offers optional search title, description and artwork overrides.
  A custom search title replaces the whole browser title. Clearing it restores
  the project name and site title. The editor approximates search and sharing
  cards. Preview services can change line wrapping or retain a cached image.
- Use images intended for public display. A published sharing image is public
  even when it has no visible placement on the page. A crop is not a privacy
  boundary. The card is center-cropped to 1200 × 630 with no animation.
- Project previews use the selected sharing image, then the cover, then
  the site image. Without artwork the server creates a branded card.
  Check /share/site and `/share/project-<slug>` locally.

Set the server environment variable `SITE_URL` to the final HTTPS origin
without a path before the production build. Keep it identical at build time
and runtime. Rebuild when it changes. Without it, canonical and sitemap
URLs use http://localhost:3000, public pages request no indexing and
robots.txt disallows crawling. Keep the variable unset on local and staging
builds. Verify robots.txt, sitemap.xml, canonical links and social previews
again on the public domain. Private routes continue to require authentication.
