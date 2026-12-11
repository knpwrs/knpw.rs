// Layout and styling for resume.typ. Content lives in resume.typ.

#let ink = rgb("#333333")
#let sep = [ · ]

#let resume(body) = {
  set document(title: "Resume", author: "Kenneth Powers")
  set page(paper: "us-letter", margin: 0.5in)
  set text(font: "Roboto", size: 10pt, fill: ink, lang: "en")
  set par(leading: 6.4pt, spacing: 6.4pt)
  show raw: set text(font: "Source Code Pro", size: 9.5pt)
  set list(
    marker: box(height: 0.53em, circle(radius: 2.1pt, fill: ink, stroke: none)),
    indent: 4.5pt,
    body-indent: 5.5pt,
    spacing: 6.4pt,
  )
  body
}

// Name on the left, contact lines on the right.
#let header(name: "", lines: ()) = block(below: 19pt, pad(top: 3pt, grid(
  columns: (1fr, auto),
  align: (left + top, right + top),
  text(font: "Oswald", size: 30pt, upper(name)),
  {
    set par(leading: 5.85pt)
    text(size: 9pt, lines.join(linebreak()))
  },
)))

#let section(title) = block(above: 14pt, below: 9.5pt, sticky: true, text(
  font: "Oswald",
  size: 12pt,
  title,
))

// Two side-by-side columns, e.g. for skills.
#let two-columns(..cols) = block(above: 14pt, below: 16.5pt, grid(
  columns: (1fr, 1fr),
  column-gutter: 36pt,
  ..cols,
))

// A titled group of bullets, used in the skills columns.
#let group(title, body) = {
  block(below: 11pt, sticky: true, text(size: 11pt, title))
  body
}

// One entry (job, project, school): heading parts joined by " · ", dates on
// the right, bullets below.
// Entries are kept on one page.
#let entry(..parts, dates: none, body) = block(
  above: 14pt,
  below: 15.5pt,
  breakable: false,
  {
    block(below: 11.5pt, grid(
      columns: (1fr, auto),
      text(size: 11pt, parts.pos().join(sep)),
      text(size: 11pt, dates),
    ))
    body
  },
)

// Links written as [text](url) in resume.toml. Relative URLs point at the
// site; link text that looks like an address (no spaces, has a dot) is set in
// monospace.
#let site = "https://knpw.rs"
#let link-text(text) = if text.contains(" ") or not text.contains(".") {
  text
} else {
  raw(text)
}
#let site-link(url, text) = link(
  if url.starts-with("/") { site + url } else { url },
  link-text(text),
)
#let rich(s) = {
  let pattern = regex("\[([^\]]+)\]\(([^)]+)\)")
  let pos = 0
  for m in s.matches(pattern) {
    s.slice(pos, m.start)
    site-link(m.captures.at(1), m.captures.at(0))
    pos = m.end
  }
  s.slice(pos)
}

// Bullets from resume.toml. A point is a string, or an inline table
// { text = "...", pdf = false } to keep it off the PDF.
#let points(items) = list(
  ..items
    .filter(p => type(p) == str or p.at("pdf", default: true))
    .map(p => rich(if type(p) == str { p } else { p.text })),
)

#let date-range(job) = job.from + " - " + job.at("to", default: "Present")
