/**
 * Canonical "install with an AI coding agent" prompt.
 *
 * Users copy this into Claude Code, Cursor, Codex, etc. and the agent does the
 * full Prompt Area integration for them: it reads the machine-readable docs at
 * /llms-full.txt, installs the component (npm by default, or the shadcn
 * registry when the project uses shadcn and the user asks for it), and wires it
 * into the app — replacing any existing chat input or scaffolding a new one.
 *
 * This is the single source of truth for the homepage install tabs and the docs
 * Installation page. README.md and public/llms-full.txt repeat it word for word,
 * which __tests__/install-prompt.test.ts checks.
 *
 * Describe only what is on npm: agents install the latest published version.
 */
export const INSTALL_PROMPT = `Install Prompt Area — a production-grade React chat/prompt input (@mentions, /commands, #tags, inline markdown and code, file drop and paste, prompt history) — into this project. Do the full integration yourself; don't just print instructions.

1. Read the docs first. Fetch https://prompt-area.com/llms-full.txt and read it in full. It is the source of truth for the API, props, triggers, helpers, and required CSS — use it, don't guess.

2. Detect the project's package manager from its lockfile (npm, yarn, pnpm, or bun) and use it for every install and CLI command below. If prompt-area is already installed, update it to the latest version first.

3. Choose how to install, and default to the npm package:
   - npm package (default): add prompt-area@latest with the detected package manager (with yarn, add its peer dependency cn too), then import { PromptArea } from 'prompt-area' and import 'prompt-area/styles.css' once at the app root. No Tailwind required. If download size matters, build the editor with createPromptArea from 'prompt-area/core' and only the features you use.
   - shadcn: only if this project already uses shadcn/ui (a components.json exists) AND I explicitly ask for it — run shadcn@latest add https://prompt-area.com/r/prompt-area.json with the detected package manager's runner (npx, pnpm dlx, yarn dlx, or bunx), then add the .prompt-area-* component classes from the docs to globals.css.
   If it is ambiguous, ask me once which I want; otherwise use the npm package.

4. Wire it into the app. If a chat/prompt composer (or a <textarea> used as one) already exists, replace it with PromptArea, keeping the existing submit, placeholder, and send/attach controls. If there is no composer yet, scaffold a minimal working one from the Quick Start — controlled state via usePromptAreaState and an onSubmit that sends the plain text.

5. Add the features that fit this app, and skip the ones that don't:
   - Suggestions: connect @mentions, /commands, or #tags to real project data when it is obvious (otherwise leave a clearly marked stub). When one trigger lists several kinds of things, such as people and files, give each suggestion a group.
   - Files: if the app already handles uploads, connect them with onFilesAdd, so people can drop or paste any file, and show the attached files with the files, images, onFileRemove, and onImageRemove props. Check file types and sizes in your onFilesAdd handler.
   - Prompt history: in a chat, add usePromptHistory so the up arrow in an empty input brings back earlier prompts.
   - Markdown: keep it on if prompts can contain formatting or code, which is then styled while typing. Otherwise pass markdown={false}.

6. Verify your work. Make sure the project typechecks and builds, fix any import or CSS wiring, then show me the final component and how to run it.`

/**
 * The package version INSTALL_PROMPT was last revised for. Before a release, read
 * the changelog, update the prompt, then set this to the new version by hand. The
 * tests fail while it differs from packages/prompt-area/package.json.
 */
export const INSTALL_PROMPT_VERSION = '0.8.0'
