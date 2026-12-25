/** The Google Drive logo in its own colors, unlike the icons that take the text color. */
export function DriveGlyph({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden>
      <path
        d="M1.85 12.62l.64 1.11c.13.23.32.41.55.55l2.28-3.96H.75c0 .26.07.51.2.74l.9 1.56z"
        fill="#0066DA"
      />
      <path
        d="M8 5.67L5.72 1.72c-.23.13-.42.32-.55.55L.95 9.58c-.13.22-.2.48-.2.74h4.57L8 5.67z"
        fill="#00AC47"
      />
      <path
        d="M12.97 14.28c.22-.13.41-.32.55-.55l.27-.46 1.27-2.2c.13-.23.2-.48.2-.74h-4.57l.97 1.91 1.31 2.04z"
        fill="#EA4335"
      />
      <path
        d="M8 5.67L10.28 1.72c-.22-.13-.48-.2-.74-.2H6.46c-.27 0-.52.08-.74.2L8 5.67z"
        fill="#00832D"
      />
      <path
        d="M10.68 10.32H5.32l-2.28 3.96c.22.13.48.2.74.2h8.44c.27 0 .52-.08.74-.2l-2.28-3.96z"
        fill="#2684FC"
      />
      <path
        d="M12.94 5.92l-2.11-3.65c-.13-.23-.32-.42-.55-.55L8 5.67l2.68 4.65h4.56c0-.26-.07-.51-.2-.74l-2.1-3.66z"
        fill="#FFBA00"
      />
    </svg>
  )
}
