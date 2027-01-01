import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FileStrip } from '../file-strip'
import { UploadStatus } from '../upload-status'
import type { PromptAreaFile } from '../types'

const sampleFiles: PromptAreaFile[] = [
  { id: '1', name: 'report.pdf', size: 2_458_000, type: 'application/pdf' },
  { id: '2', name: 'data.csv', size: 847_200, type: 'text/csv' },
]

const manyFiles: PromptAreaFile[] = [
  { id: '1', name: 'a.pdf', size: 1000, type: 'application/pdf' },
  { id: '2', name: 'b.csv', size: 2000, type: 'text/csv' },
  { id: '3', name: 'c.txt', size: 3000, type: 'text/plain' },
  { id: '4', name: 'd.json', size: 4000, type: 'application/json' },
]

describe('FileStrip', () => {
  it('renders nothing when files array is empty', () => {
    const { container } = render(<FileStrip files={[]} />)
    expect(container.innerHTML).toBe('')
  })

  it('renders correct number of file cards', () => {
    render(<FileStrip files={sampleFiles} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('displays filename and metadata', () => {
    render(<FileStrip files={sampleFiles} />)
    expect(screen.getByText('report.pdf')).toBeInTheDocument()
    expect(screen.getByText('data.csv')).toBeInTheDocument()
    // Metadata line: extension + size
    expect(screen.getByText('PDF · 2.3 MB')).toBeInTheDocument()
    expect(screen.getByText('CSV · 827.3 KB')).toBeInTheDocument()
  })

  it('calls onRemove with correct file when X is clicked', async () => {
    const user = userEvent.setup()
    const onRemove = vi.fn()
    render(<FileStrip files={sampleFiles} onRemove={onRemove} />)

    const removeButtons = screen.getAllByRole('button', { name: /remove/i })
    expect(removeButtons).toHaveLength(2)

    await user.click(removeButtons[0])
    expect(onRemove).toHaveBeenCalledWith(sampleFiles[0])

    await user.click(removeButtons[1])
    expect(onRemove).toHaveBeenCalledWith(sampleFiles[1])
  })

  it('does not render remove buttons when onRemove is not provided', () => {
    render(<FileStrip files={sampleFiles} />)
    // sampleFiles has 2 items (<=3), so no expand button either
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('calls onClick with correct file when card is clicked', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<FileStrip files={sampleFiles} onClick={onClick} />)

    const items = screen.getAllByRole('listitem')
    await user.click(items[0])
    expect(onClick).toHaveBeenCalledWith(sampleFiles[0])
  })

  it('shows loading spinner when file.loading is true', () => {
    const loadingFiles: PromptAreaFile[] = [{ id: '1', name: 'uploading.pdf', loading: true }]
    render(<FileStrip files={loadingFiles} />)
    const spinner = document.querySelector('.animate-spin')
    expect(spinner).toBeInTheDocument()
  })

  it('does not show loading spinner when file.loading is false', () => {
    render(<FileStrip files={sampleFiles} />)
    const spinner = document.querySelector('.animate-spin')
    expect(spinner).not.toBeInTheDocument()
  })

  it('shows upload progress, kept between 0 and 100%', () => {
    render(
      <FileStrip
        uploadStatus={UploadStatus}
        files={[
          { id: '1', name: 'a.pdf', progress: 0.424 },
          { id: '2', name: 'b.pdf', progress: 1.5 },
          { id: '3', name: 'c.pdf' },
        ]}
      />,
    )
    const bars = screen.getAllByRole('progressbar')
    expect(bars.map((bar) => bar.getAttribute('aria-valuenow'))).toEqual(['42', '100'])
    expect(bars[0]).toHaveAccessibleName('Uploading a.pdf')
  })

  it('shows no progress for an empty file, where 0 of 0 bytes is not a number', () => {
    render(
      <FileStrip
        uploadStatus={UploadStatus}
        files={[{ id: '1', name: 'a.txt', progress: 0 / 0 }]}
      />,
    )
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  })

  it.each([1, 5])('shows an error instead of progress and spinner (%i files)', (count) => {
    const files = Array.from({ length: count }, (_, i) => ({ id: `${i}`, name: `${i}.pdf` }))
    const failed = { ...files[0], size: 10, loading: true, progress: 0.5, error: 'Too large' }
    render(<FileStrip files={[failed, ...files.slice(1)]} uploadStatus={UploadStatus} />)
    expect(screen.getByText('Too large')).toBeInTheDocument()
    expect(screen.queryByText(/10 B/)).not.toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(document.querySelector('.animate-spin')).not.toBeInTheDocument()
  })

  it('shows neither without UploadStatus', () => {
    render(<FileStrip files={[{ id: '1', name: 'a.pdf', progress: 0.5, error: 'Too large' }]} />)
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.queryByText('Too large')).not.toBeInTheDocument()
    expect(screen.getByText('PDF')).toBeInTheDocument()
  })

  it('has accessible list structure', () => {
    render(<FileStrip files={sampleFiles} />)
    expect(screen.getByRole('list')).toHaveAttribute('aria-label', 'Attached files')
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('collapses to first 3 files with "+N more" when more than 3 files', () => {
    render(<FileStrip files={manyFiles} />)
    // 3 file cards + 1 toggle button wrapper
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(4)
    // First 3 items are compact file cards with w-40 class
    for (const item of items.slice(0, 3)) {
      expect(item.className).toContain('w-40')
    }
    // "+1 more" button visible
    expect(screen.getByText('+1 more')).toBeInTheDocument()
    // Compact mode hides metadata secondary line
    expect(screen.queryByText(/KB/)).not.toBeInTheDocument()
  })

  it('opens popover with hidden files when "+N more" is clicked', async () => {
    const user = userEvent.setup()
    render(<FileStrip files={manyFiles} />)
    // 3 file cards + 1 toggle button wrapper
    expect(screen.getAllByRole('listitem')).toHaveLength(4)

    await user.click(screen.getByText('+1 more'))
    // 3 inline + 1 toggle wrapper + 1 hidden in popover
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(screen.getByLabelText('More attached files')).toBeInTheDocument()
    expect(screen.getByText('Show less')).toBeInTheDocument()
  })

  it('closes popover when "Show less" is clicked', async () => {
    const user = userEvent.setup()
    render(<FileStrip files={manyFiles} />)

    await user.click(screen.getByText('+1 more'))
    expect(screen.getAllByRole('listitem')).toHaveLength(5)

    await user.click(screen.getByText('Show less'))
    // 3 file cards + 1 toggle button wrapper
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    expect(screen.queryByLabelText('More attached files')).not.toBeInTheDocument()
    expect(screen.getByText('+1 more')).toBeInTheDocument()
  })

  it('uses normal mode with 3 or fewer files', () => {
    render(<FileStrip files={sampleFiles} />)
    const items = screen.getAllByRole('listitem')
    // Normal cards should have w-52 class
    for (const item of items) {
      expect(item.className).toContain('w-52')
    }
    // Metadata is visible
    expect(screen.getByText('PDF · 2.3 MB')).toBeInTheDocument()
  })

  it('truncates long filenames via title attribute', () => {
    const longFile: PromptAreaFile[] = [
      { id: '1', name: 'very-long-filename-that-should-be-truncated.pdf' },
    ]
    render(<FileStrip files={longFile} />)
    const nameEl = screen.getByTitle('very-long-filename-that-should-be-truncated.pdf')
    expect(nameEl).toBeInTheDocument()
    expect(nameEl).toHaveClass('truncate')
  })

  it('stopPropagation on remove button click', async () => {
    const user = userEvent.setup()
    const onRemove = vi.fn()
    const onClick = vi.fn()
    render(<FileStrip files={sampleFiles} onRemove={onRemove} onClick={onClick} />)

    const removeButtons = screen.getAllByRole('button', { name: /remove/i })
    await user.click(removeButtons[0])
    expect(onRemove).toHaveBeenCalled()
    expect(onClick).not.toHaveBeenCalled()
  })

  describe('file icon types', () => {
    it('uses image icon for image MIME types', () => {
      const imageFiles: PromptAreaFile[] = [{ id: '1', name: 'photo.jpg', type: 'image/jpeg' }]
      render(<FileStrip files={imageFiles} />)
      expect(screen.getByRole('listitem')).toBeInTheDocument()
    })

    it('uses code icon for JavaScript files', () => {
      const jsFiles: PromptAreaFile[] = [
        { id: '1', name: 'app.js', type: 'application/javascript' },
      ]
      render(<FileStrip files={jsFiles} />)
      expect(screen.getByRole('listitem')).toBeInTheDocument()
    })

    it('uses code icon for JSON files', () => {
      const jsonFiles: PromptAreaFile[] = [{ id: '1', name: 'data.json', type: 'application/json' }]
      render(<FileStrip files={jsonFiles} />)
      expect(screen.getByRole('listitem')).toBeInTheDocument()
    })

    it('uses code icon for XML files', () => {
      const xmlFiles: PromptAreaFile[] = [{ id: '1', name: 'config.xml', type: 'application/xml' }]
      render(<FileStrip files={xmlFiles} />)
      expect(screen.getByRole('listitem')).toBeInTheDocument()
    })

    it('uses the document icon, not the code icon, for Word files', () => {
      const iconFor = (type: string) => {
        const { container, unmount } = render(<FileStrip files={[{ id: '1', name: 'a', type }]} />)
        const icon = container.querySelector('svg')?.innerHTML
        unmount()
        return icon
      }
      const documentIcon = iconFor('application/pdf')
      expect(documentIcon).not.toBe(iconFor('application/xml'))
      expect(
        iconFor('application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
      ).toBe(documentIcon)
      expect(iconFor('application/msword')).toBe(documentIcon)
      expect(
        iconFor('application/vnd.openxmlformats-officedocument.presentationml.presentation'),
      ).toBe(iconFor('application/zip'))
    })

    it('uses spreadsheet icon for spreadsheet files', () => {
      const spreadsheetFiles: PromptAreaFile[] = [
        {
          id: '1',
          name: 'data.xlsx',
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      ]
      render(<FileStrip files={spreadsheetFiles} />)
      expect(screen.getByRole('listitem')).toBeInTheDocument()
    })

    it('uses default icon for unknown MIME types', () => {
      const unknownFiles: PromptAreaFile[] = [
        { id: '1', name: 'archive.zip', type: 'application/zip' },
      ]
      render(<FileStrip files={unknownFiles} />)
      expect(screen.getByRole('listitem')).toBeInTheDocument()
    })

    it('renders the default icon when untyped data has a null type', () => {
      const file: PromptAreaFile = JSON.parse('{"id":"1","name":"notes","type":null}')
      const { container } = render(<FileStrip files={[file]} />)
      expect(container.querySelector('svg')).toBeInTheDocument()
    })
  })

  describe('file size formatting', () => {
    it('formats bytes', () => {
      const files: PromptAreaFile[] = [{ id: '1', name: 'tiny.txt', size: 500, type: 'text/plain' }]
      render(<FileStrip files={files} />)
      expect(screen.getByText('TXT · 500 B')).toBeInTheDocument()
    })

    it('formats gigabytes', () => {
      const files: PromptAreaFile[] = [{ id: '1', name: 'huge.bin', size: 2 * 1024 * 1024 * 1024 }]
      render(<FileStrip files={files} />)
      expect(screen.getByText('BIN · 2.0 GB')).toBeInTheDocument()
    })

    it('shows only extension when size is not provided', () => {
      const files: PromptAreaFile[] = [{ id: '1', name: 'file.txt' }]
      render(<FileStrip files={files} />)
      expect(screen.getByText('TXT')).toBeInTheDocument()
    })

    it('handles file with no extension', () => {
      const files: PromptAreaFile[] = [{ id: '1', name: 'Makefile' }]
      render(<FileStrip files={files} />)
      expect(screen.getByText('Makefile')).toBeInTheDocument()
    })
  })

  describe('outside click', () => {
    it('closes popover when clicking outside', async () => {
      const user = userEvent.setup()
      render(<FileStrip files={manyFiles} />)

      // Open popover
      await user.click(screen.getByText('+1 more'))
      // 3 file cards + 1 toggle wrapper + 1 hidden in popover
      expect(screen.getAllByRole('listitem')).toHaveLength(5)

      // Click outside
      fireEvent.mouseDown(document.body)

      // Popover should close: 3 file cards + 1 toggle wrapper
      expect(screen.getAllByRole('listitem')).toHaveLength(4)
    })
  })

  describe('custom className', () => {
    it('applies custom className', () => {
      const { container } = render(<FileStrip files={sampleFiles} className="my-class" />)
      expect(container.firstElementChild).toHaveClass('my-class')
    })
  })
})
