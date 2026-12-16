# CareerPrep

Build an interview study site from a job description using your own coding agent. Start with an empty workspace and add as many roles as you want. The generated site runs independently of the agent. It uses no AI API, server accounts or database.

## Create your first track

1. Select **Use this template → Create a new repository** on GitHub. Choose a private repository for personal material. Clone your copy and open it in a coding agent.
2. Paste the prompt below into the agent chat, then append the job posting. Remove private information first.

   > Read AGENTS.md and CONTENT_GENERATION.md. Create and verify a complete new CareerPrep track from the following job description. Preserve existing tracks.

3. From the project root with Docker and Docker Compose installed, run

   ```sh
   docker compose up -d --build --wait
   ```

4. Open [CareerPrep](http://127.0.0.1:8090/). Before content generation the home page shows setup instructions. After generation, rebuild and refresh to see the new track.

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

## Storage and deployment

Progress is saved separately per track in localStorage for the current browser profile, hostname, protocol and port. Clearing site data can erase it. Export JSON from each track’s Progress page before changing addresses, devices or content IDs. Import replaces that track’s progress after confirmation. Keep backup files private.

Docker builds static pages with Node 24 and serves them with NGINX. No volume is needed. Use `docker compose ps` to check status and `docker compose down` to stop it. The default address is loopback. To change the port set `CAREERPREP_PORT=8091` in a local `.env` file. Use a distinct Compose project name with `docker compose -p my-study` if running multiple copies. The site has no authentication. Keep it private. You can also serve `dist/` from the root of a static host with directory indexes.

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
