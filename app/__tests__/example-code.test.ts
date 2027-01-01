import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { expect, test } from 'vitest'

const root = path.resolve(__dirname, '../..')
const examples = path.join(root, 'app/examples')

/** What a sample leaves to the app that copies it. */
const FROM_THE_APP = [
  'sendMessage',
  'showError',
  'uploadFile',
  'useUploads',
  // dx-helpers
  'searchAgents',
  'searchCommands',
  'searchTags',
  // juma-input: its comments say where to find these.
  'AddMenu',
  'BrandControl',
  'ModelMenu',
  'ToolsCluster',
  // vercel-ai-sdk
  '@ai-sdk/anthropic',
  '@ai-sdk/react',
  'ai',
  'zod',
]

/** The strings behind the "Code" tabs, by name. */
function readSamples() {
  const samples = new Map<string, string>()
  for (const file of readdirSync(examples).filter((name) => name.endsWith('.tsx'))) {
    const source = ts.createSourceFile(
      file,
      readFileSync(path.join(examples, file), 'utf8'),
      ts.ScriptTarget.Latest,
    )
    for (const statement of source.statements) {
      if (!ts.isVariableStatement(statement)) continue
      for (const { name, initializer } of statement.declarationList.declarations) {
        if (!ts.isIdentifier(name) || !name.text.endsWith('Code')) continue
        if (initializer && ts.isStringLiteralLike(initializer)) {
          samples.set(name.text, initializer.text)
        }
      }
    }
  }
  return samples
}

test('the code shown on the website compiles', { timeout: 60_000 }, () => {
  const samples = readSamples()
  expect(samples.size).toBeGreaterThan(30)

  // As if each one was pasted into a file of an app that has the component.
  const files = new Map(
    [...samples].map(([name, code]) => [path.join(root, 'app', `${name}.sample.tsx`), code]),
  )
  const component = path.join(root, 'packages/prompt-area/src/index.ts')
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    lib: ['lib.dom.d.ts', 'lib.dom.iterable.d.ts', 'lib.esnext.d.ts'],
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    moduleDetection: ts.ModuleDetectionKind.Force,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    // An unknown name is already an error. Don't report what follows from it.
    noImplicitAny: false,
    noEmit: true,
    skipLibCheck: true,
    types: [],
    paths: {
      'prompt-area': [component],
      '@/components/*': [component],
      '@/registry/new-york/blocks/*': [path.join(root, 'packages/prompt-area/src/*')],
      '@/*': [path.join(root, '*')],
    },
  }
  const host = ts.createCompilerHost(options)
  const { fileExists, readFile, getSourceFile } = host
  host.fileExists = (name) => files.has(name) || fileExists(name)
  host.readFile = (name) => files.get(name) ?? readFile(name)
  host.getSourceFile = (name, version, ...rest) => {
    const code = files.get(name)
    return code === undefined
      ? getSourceFile(name, version, ...rest)
      : ts.createSourceFile(name, code, version)
  }

  const program = ts.createProgram([...files.keys()], options, host)
  const problems = [...files.keys()].flatMap((name) => {
    const source = program.getSourceFile(name)
    return [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)]
      .map(({ messageText, start = 0 }) => ({
        message: ts.flattenDiagnosticMessageText(messageText, ' '),
        line: source!.getLineAndCharacterOfPosition(start).line + 1,
      }))
      .filter(({ message }) => !FROM_THE_APP.some((it) => message.includes(`'${it}'`)))
      .map(({ message, line }) => `${path.basename(name, '.sample.tsx')}, line ${line}: ${message}`)
  })
  expect(problems).toEqual([])
})
