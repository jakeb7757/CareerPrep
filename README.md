# CareerPrep

Turn a job posting into an interview study track using your own AI tool. CareerPrep is a static site with no AI service, account or backend.

## Install a portable track

1. In your clone run `docker compose up -d --build --wait` and open [CareerPrep](http://127.0.0.1:8090/). To try the study tools immediately, download the sample pack on the home page and import it.
2. Select **Create a prompt**. Enter the job description and study preferences. Generate the prompt and copy or download it. CareerPrep processes this locally. Remove private details before sharing with your AI provider.
3. Give the prompt to your preferred AI. Under **Import curriculum**, choose the returned `.careerprep` archive or JSON file, or paste the raw JSON. Check the preview and select **Install track**. No rebuild is needed. If validation fails, send the error and file back to the author for correction. Review sources and answers yourself since validation checks structure and references, not factual accuracy.
4. Use **Export pack** to share a curriculum. To move your entire library, use **Back up or restore**.

Installed packs use IndexedDB and progress uses local storage. Both are specific to the browser profile and site address, including port. Clearing site data can erase both. Removing a pack retains its progress for reinstallation. A higher version with the same ID can replace a pack when saved progress is compatible. Built-in tracks and imported copies have independent progress.

## Move or recover your library

1. On the home page choose **Back up or restore → Download library backup**. Keep the dated JSON file somewhere private. It is unencrypted and contains your installed packs, including assets, plus completed lessons and labs, quiz attempts, interview ratings, flashcard schedules and theme settings. It excludes the prompt form and job description.
2. On the destination browser, save a backup of any existing library first. Close other CareerPrep tabs. Choose the file under **Restore from backup** and review the list of additions and replacements.
3. Select **Restore library** and confirm. Listed packs and progress replace matches by ID, including newer local versions. Unlisted records stay in place. Incompatible histories and malformed backups are rejected. If anything changes during preview, select the file again.

Built-in course content comes from the site. Its history and history for removed packs are included and become usable when the corresponding track is available. Library backups support up to 64 MiB. For larger libraries use individual pack exports and each track’s **Progress** backup. Keep the original files until you verify your restored library.

## Build a track into the site with a coding agent

1. Select **Use this template → Create a new repository** on GitHub. Choose a private repository for personal material. Clone your copy and open it in a coding agent.
2. Paste the prompt below into the agent chat, then append the job posting. Remove private information first.

   > Read AGENTS.md and CONTENT_GENERATION.md. Create and verify a complete new CareerPrep track from the following job description. Preserve existing tracks.

3. From the project root with Docker and Docker Compose installed, run

   ```sh
   docker compose up -d --build --wait
   ```

4. Open [CareerPrep](http://127.0.0.1:8090/). Rebuild after each change to built-in tracks.

Repeat with another job description for an independent study track. Each directory under `src/content/tracks/` supplies its own modules, Markdown lessons, practice bank, interview scenarios, flashcards, labs and reference. See [the authoring guide](CONTENT_GENERATION.md) for the full contract.

## Try a small example

The [project coordinator sample](examples/coordinator/) stays outside the live curriculum. On a fresh copy, activate it with

```sh
cp -R examples/coordinator src/content/tracks/coordinator
docker compose up -d --build --wait
```

Open [/coordinator/](http://127.0.0.1:8090/coordinator/). The sample demonstrates the format with one lesson. It is intentionally too small for a 30-question assessment.

## How study works

- Work through lessons, mark completion, practice by module and revisit missed questions. Multiple-select requires the entire correct set.
- Answer interview scenarios aloud or in writing before revealing a model answer. Ratings from 0–5 and lab completion are self-reported. The optional timer gives a cue. Written answers are discarded.
- Flashcard ratings schedule reviews after 10 minutes, 1 day, 3 days or 7 days. Reviewing early moves the next due date.
- Progress shows weak topics after three graded attempts. A readiness set uses 30 previously unanswered objectives, with a target of 24 correct. Take it before exhausting the bank. Resuming uses saved attempts. Treat scores as study aids.
- Validate generated material against authoritative sources. Anyone with site access can inspect the content, including answer keys.

## GitHub Pages

The Pages workflow builds a project site at `https://<owner>.github.io/<repository>/`. Visitors can generate prompts and import packs directly in their browsers without cloning or running Docker. The published site includes all built-in tracks, public resources, and the sample download. Only publish material you intend to share publicly. Imported packs and study history stay in the browser.

1. Under **Settings → Pages → Build and deployment**, choose **GitHub Actions** as the source.
2. For a repository created from this template, opt in by adding a repository variable named `CAREERPREP_PAGES` with value `true` under **Settings → Secrets and variables → Actions → Variables**. The original `jakeb7757/CareerPrep` repository is already opted in by the workflow.
3. Push to `main` or run **CareerPrep Pages** manually on `main`. Open the deployment URL from the Actions run after checks pass. Pull requests only run checks.

For a local Pages preview, run the following in a separate shell after `npm ci`. Keep the trailing slash and use the exact capitalization of the repository name.

```sh
export CAREERPREP_SITE=https://jakeb7757.github.io
export CAREERPREP_BASE=/CareerPrep/
npm run build
npm run test:e2e
npm run preview
```

## Storage and deployment

Progress is saved separately per track in localStorage for the current browser profile, hostname, protocol and port. Clearing site data can erase it. Download a library backup before changing devices or clearing site data. The Progress page also supports a single track’s history. Keep backup files private.

Docker builds static pages with Node 24 and serves them with NGINX. No volume is needed. Use `docker compose ps` to check status and `docker compose down` to stop it. The default address is loopback. To change the port set `CAREERPREP_PORT=8091` in a local `.env` file. Use a distinct Compose project name with `docker compose -p my-study` if running multiple copies. Keep private curricula on a trusted network. The site has no authentication. You can also serve `dist/` from the root of a static host with directory indexes.

## Develop and test

Use Node 24 LTS and npm. Run `npm ci` and `npm run dev` for local editing. Restart the dev server after adding track folders if needed.

```sh
npm run check
npm test
npm run build
npx playwright install chromium --only-shell
npm run test:e2e
```

The build validates IDs, schemas and references. Browser tests check the empty home or exercise each installed track against a local preview. Use `npm run preview` to inspect a build manually. Keep private files out of the repository and all published assets.

## License

[MIT](LICENSE)
