// Download rows as a CSV file that opens correctly in Excel (including Bisaya letters).
// rows: array of arrays; the first row is the header.
function cell(v) {
  let s = v == null ? '' : String(v)
  // A cell starting with = + - @ can run as a formula in Excel, so mark it as plain text
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

export function downloadCsv(filename, rows) {
  const text = '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const stamp = () => new Date().toISOString().slice(0, 10)
