// Renders resume.toml (shared with the site's about page) as a PDF.
// Edit the content in resume.toml; layout and styling are in template.typ.
#import "template.typ": *

#let data = toml("resume.toml")
// Only the private build passes a phone number (see scripts/build-resume.mjs).
#let phone = sys.inputs.at("phone", default: none)

#show: resume

#header(
  name: data.name,
  lines: (
    upper(data.headline.join(sep)),
    data.links.map(l => link(l.url, l.text)).join(sep),
    ..if phone != none { (phone,) },
  ),
)

#section[Skills]

#two-columns(..data.skills.map(g => group(g.title, points(g.points))))

#let job(j) = entry(
  j.company,
  j.title,
  if "website" in j { site-link(j.website.url, j.website.text) } else { j.location },
  dates: date-range(j),
  points(j.points),
)

#section[Experience]

#for j in data.experience { job(j) }

#entry(
  "Personal Projects",
  ..data.projects.links.map(l => site-link(l.url, l.text)),
  points(data.projects.points),
)

#section[Volunteer Work]

#for j in data.volunteer { job(j) }

#section[Education]

#for e in data.education {
  entry(e.school, e.location, e.gpa, e.degree, dates: date-range(e), points(e.points))
}
