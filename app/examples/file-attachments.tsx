'use client'

import { useState, useCallback } from 'react'
import {
  PromptArea,
  checkFiles,
  pasteLongTextAsFile,
  UploadStatus,
  type Segment,
  type PromptAreaFile,
} from 'prompt-area'

const SAMPLE_FILES: PromptAreaFile[] = [
  { id: 'file-1', name: 'quarterly-report.pdf', size: 2_458_000, type: 'application/pdf' },
]

const MANY_FILES: PromptAreaFile[] = [
  { id: 'mf-1', name: 'presentation.pdf', size: 5_200_000, type: 'application/pdf' },
  { id: 'mf-2', name: 'budget-2024.csv', size: 320_000, type: 'text/csv' },
  { id: 'mf-3', name: 'notes.txt', size: 4_800, type: 'text/plain' },
  {
    id: 'mf-4',
    name: 'very-long-filename-that-should-be-truncated-gracefully.tsx',
    size: 12_400,
    type: 'text/plain',
  },
  { id: 'mf-5', name: 'logo.png', size: 98_000, type: 'image/png' },
  { id: 'mf-6', name: 'schema.sql', size: 6_700, type: 'text/plain' },
]

const MAX_SIZE = 5_000_000

/** Stands in for a real upload: fills the bar, then removes it. */
function simulateUpload(
  id: string,
  setFiles: React.Dispatch<React.SetStateAction<PromptAreaFile[]>>,
) {
  let step = 0
  const timer = setInterval(() => {
    step += 1
    const progress = step < 10 ? step / 10 : undefined
    setFiles((prev) => prev.map((file) => (file.id === id ? { ...file, progress } : file)))
    if (progress === undefined) clearInterval(timer)
  }, 200)
}

export function FileAttachmentsExample() {
  const [normalSegments, setNormalSegments] = useState<Segment[]>([])
  const [compactSegments, setCompactSegments] = useState<Segment[]>([])
  const [normalFiles, setNormalFiles] = useState<PromptAreaFile[]>(SAMPLE_FILES)
  const [compactFiles, setCompactFiles] = useState<PromptAreaFile[]>(MANY_FILES)
  const [clickedFile, setClickedFile] = useState<string | null>(null)

  const handleFilesAdd = (added: File[]) => {
    const { accepted, rejected } = checkFiles(added, { maxSize: MAX_SIZE })
    const uploads = accepted.map(({ name, size, type }) => ({
      id: crypto.randomUUID(),
      name,
      size,
      type,
      progress: 0,
    }))
    const failed = rejected.map(({ file: { name, size, type } }) => ({
      id: crypto.randomUUID(),
      name,
      size,
      type,
      error: 'Larger than 5 MB',
    }))
    setNormalFiles((prev) => [...prev, ...uploads, ...failed])
    uploads.forEach(({ id }) => simulateUpload(id, setNormalFiles))
  }

  const handleFileClick = useCallback((file: PromptAreaFile) => {
    setClickedFile(file.name)
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <div className="text-muted-foreground text-xs">
          Normal (1–3 files, drop or paste to add more)
        </div>
        <div className="rounded-lg border p-4">
          <PromptArea
            value={normalSegments}
            onChange={setNormalSegments}
            files={normalFiles}
            uploadStatus={UploadStatus}
            filePosition="above"
            onFilesAdd={handleFilesAdd}
            onRawPaste={pasteLongTextAsFile({ onFilesAdd: handleFilesAdd, maxLength: 1000 })}
            onFileRemove={(f) => setNormalFiles((prev) => prev.filter((x) => x.id !== f.id))}
            onFileClick={handleFileClick}
            onSubmit={() => setNormalSegments([])}
            placeholder="Drop or paste files, or paste a long text..."
            minHeight={48}
            maxHeight={200}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="text-muted-foreground text-xs">
          Many files (4+ files, collapsible with expand)
        </div>
        <div className="rounded-lg border p-4">
          <PromptArea
            value={compactSegments}
            onChange={setCompactSegments}
            files={compactFiles}
            filePosition="above"
            onFileRemove={(f) => setCompactFiles((prev) => prev.filter((x) => x.id !== f.id))}
            onFileClick={handleFileClick}
            onSubmit={() => setCompactSegments([])}
            placeholder="Click +N more to expand all files..."
            minHeight={48}
            maxHeight={200}
          />
        </div>
      </div>
      {clickedFile && <div className="text-muted-foreground text-xs">Clicked: {clickedFile}</div>}
    </div>
  )
}

export const fileAttachmentsCode = `import { useState, useCallback } from 'react'
import { PromptArea } from '@/components/prompt-area'
import { checkFiles } from '@/components/file-limits'
import { pasteLongTextAsFile } from '@/components/long-paste'
import { UploadStatus } from '@/components/upload-status'
import type { Segment, PromptAreaFile } from '@/components/types'

const SAMPLE_FILES: PromptAreaFile[] = [
  { id: 'file-1', name: 'quarterly-report.pdf', size: 2_458_000, type: 'application/pdf' },
]

function FileAttachmentsExample() {
  const [segments, setSegments] = useState<Segment[]>([])
  const [files, setFiles] = useState<PromptAreaFile[]>(SAMPLE_FILES)

  const update = (id: string, change: Partial<PromptAreaFile>) =>
    setFiles((prev) => prev.map((file) => (file.id === id ? { ...file, ...change } : file)))

  // Called for dropped and pasted files, and for long pasted texts.
  const handleFilesAdd = (added: File[]) => {
    const { accepted, rejected } = checkFiles(added, { maxSize: 5_000_000 })
    for (const file of accepted) {
      const id = crypto.randomUUID()
      const { name, size, type } = file
      setFiles((prev) => [...prev, { id, name, size, type, progress: 0 }])
      // Your own upload function
      uploadFile(file, { onProgress: (progress) => update(id, { progress }) })
        .then(() => update(id, { progress: undefined }))
        .catch(() => update(id, { error: 'Upload failed' }))
    }
    for (const { file } of rejected) {
      const { name, size, type } = file
      setFiles((prev) => [
        ...prev,
        { id: crypto.randomUUID(), name, size, type, error: 'Larger than 5 MB' },
      ])
    }
  }

  const handleFileClick = useCallback((file: PromptAreaFile) => {
    console.log('Clicked:', file.name)
  }, [])

  return (
    <PromptArea
      value={segments}
      onChange={setSegments}
      files={files}
      uploadStatus={UploadStatus}
      filePosition="above"
      onFilesAdd={handleFilesAdd}
      onRawPaste={pasteLongTextAsFile({ onFilesAdd: handleFilesAdd, maxLength: 1000 })}
      onFileRemove={(f) => setFiles((prev) => prev.filter((x) => x.id !== f.id))}
      onFileClick={handleFileClick}
      onSubmit={() => setSegments([])}
      placeholder="Drop or paste files, or paste a long text..."
      minHeight={48}
    />
  )
}`
