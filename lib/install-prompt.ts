/**
 * Canonical "install with an AI coding agent" prompt.
 *
 * Users copy this into Claude Code, Cursor, Codex, etc. and the agent does the
 * full Prompt Area integration for them: it reads the machine-readable docs at
 * /llms-full.txt, installs the component (npm by default, or the shadcn
 * registry when the project uses shadcn and the user asks for it), and wires it
 * into the app — replacing any existing chat input or scaffolding a new one.
 * Features are opt-in: the agent suggests some, and adds only what the user picks.
 *
 * This is the single source of truth for the homepage install tabs and the docs
 * Installation page. README.md and public/llms-full.txt repeat it word for word,
 * which __tests__/install-prompt.test.ts checks.
 *
 * Describe only what is on npm: agents install the latest published version.
 */
export const INSTALL_PROMPT = `Install Prompt Area — a production-grade React chat/prompt input (@mentions, /commands, #tags, inline markdown and code, file drop and paste, prompt history, drafts, message queue, dictation) — into this project. Do the full integration yourself; don't just print instructions.

1. Read the docs first. Fetch https://prompt-area.com/llms-full.txt and read it in full. It is the source of truth for the API, props, triggers, helpers, and required CSS — use it, don't guess.

2. Detect the project's package manager from its lockfile (npm, yarn, pnpm, or bun) and use it for every install and CLI command below. If prompt-area is already installed, update it to the latest version first.

3. Choose how to install, and default to the npm package:
   - npm package (default): add prompt-area@latest with the detected package manager (with yarn, add its peer dependency cn too), then import { PromptArea } from 'prompt-area' and import 'prompt-area/styles.css' once at the app root. No Tailwind required. If download size matters, build the editor with createPromptArea from 'prompt-area/core' and only the features you use.
   - shadcn: only if this project already uses shadcn/ui (a components.json exists) AND I explicitly ask for it — run shadcn@latest add https://prompt-area.com/r/prompt-area.json with the detected package manager's runner (npx, pnpm dlx, yarn dlx, or bunx), then add the .prompt-area-* component classes from the docs to globals.css.
   If it is ambiguous, ask me which I want together with the question in step 4; otherwise use the npm package.

4. Ask me which features I want before you write any code. Look at the app first, then send me one short message: the features you suggest and why each fits this app, then the others in one line each. Wait for my answer, and add only what I pick. If nobody can answer, add none of them and list your suggestions at the end instead. Features the current input already has don't need a question: keep them.
   - Suggestions: @mentions, /commands, or #tags with a list to pick from.
   - Files: drop, paste, or attach files and images, with limits and upload progress. Long pastes can become a file.
   - Prompt history: the up arrow in an empty input brings back earlier prompts.
   - Drafts: an unsent prompt survives a reload.
   - Stop button and message queue: people can stop an answer, or send the next message while the AI is still answering.
   - Blanks: prompt templates with {{blanks}} to fill in.
   - Requests from the AI: the AI asks for text, a choice, or files in place of the input.
   - Dictation: voice input.
   - Markdown: formatting and code are styled while typing.

5. Wire it into the app. If a chat/prompt composer (or a <textarea> used as one) already exists, replace it with PromptArea, keeping the existing submit, placeholder, and send/attach controls. If there is no composer yet, scaffold a minimal working one from the Quick Start — controlled state via usePromptAreaState and an onSubmit that sends the plain text.

6. Add the features I picked and the ones the input already had, and leave out the rest:
   - Suggestions: connect the triggers to real project data (if there is none yet, leave a clearly marked stub). When one trigger lists several kinds of things, such as people and files, give each suggestion a group.
   - Files: connect onFilesAdd to the app's uploads, and show the attached files with the files, images, onFileRemove, and onImageRemove props. Apply the app's type, size, and count limits with checkFiles, show each upload's progress and error with uploadStatus={UploadStatus}, and turn long pastes into a file with pasteLongTextAsFile.
   - Prompt history: add usePromptHistory.
   - Drafts: add usePromptDraft with a key per chat.
   - Stop button and message queue: use SendButton (in CompactPromptArea, pass it as submitButton), and usePromptQueue with PromptQueue.
   - Blanks: add usePromptBlanks.
   - Requests from the AI: add PromptRequestInput.
   - Dictation: add usePromptDictation with DictationControls.
   - Markdown: it is on by default, so pass markdown={false} if it isn't one of them.

7. Verify your work. Make sure the project typechecks and builds, fix any import or CSS wiring, then show me the final component, the features you added, and how to run it.`

/**
 * The package version INSTALL_PROMPT was last revised for. Before a release, read
 * the changelog, update the prompt, then set this to the new version by hand. The
 * tests fail while it differs from packages/prompt-area/package.json.
 */
export const INSTALL_PROMPT_VERSION = '0.8.1'
