// Resume content shared with the PDF (resume/resume.typ reads the same file).
import { parse } from 'smol-toml';
import source from '../resume/resume.toml?raw';

export type Link = { text: string; url: string };
export type Point = string | { text: string; pdf?: boolean };
export type Job = {
  company: string;
  title: string;
  location?: string;
  website?: Link;
  from: string;
  to?: string;
  points: Point[];
};
export type School = {
  school: string;
  location: string;
  gpa: string;
  degree: string;
  from: string;
  to?: string;
  points: Point[];
};
export type Resume = {
  name: string;
  headline: string[];
  links: Link[];
  skills: { title: string; points: Point[] }[];
  experience: Job[];
  projects: { links: Link[]; points: Point[] };
  volunteer: Job[];
  education: School[];
};

export const resume = parse(source) as unknown as Resume;

export const pointText = (point: Point) =>
  typeof point === 'string' ? point : point.text;

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Turns the [text](url) links in resume.toml into HTML. External links open in
// a new tab and are bold, as they were on the about page.
export const pointHtml = (point: Point) =>
  escapeHtml(pointText(point)).replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    (_, text: string, url: string) =>
      url.startsWith('/')
        ? `<a href="${url}">${text}</a>`
        : `<a href="${url}" class="font-bold" target="_blank">${text}</a>`,
  );
