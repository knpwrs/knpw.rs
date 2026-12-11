// Resume content shared with the PDF (resume/resume.typ reads the same file).
import data from '../resume/resume.json';

export type Point = string | { text: string; pdf?: boolean };

export const resume = data;

export const pointText = (point: Point) =>
  typeof point === 'string' ? point : point.text;

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Turns the [text](url) links in resume.json into HTML. External links open in
// a new tab and are bold, as they were on the about page.
export const pointHtml = (point: Point) =>
  escapeHtml(pointText(point)).replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    (_, text: string, url: string) =>
      url.startsWith('/')
        ? `<a href="${url}">${text}</a>`
        : `<a href="${url}" class="font-bold" target="_blank">${text}</a>`,
  );
