import content from '../content/experience.json'

export type Job = {
  role: string
  company: string
  dates: string
  location: string
  // the short version shown by default
  summary: string
  // the full breakdown behind read more
  bullets: string[]
  // the little animated scene on the card: "factory", "it", or leave empty for none
  scene?: string
}

export type School = {
  school: string
  dates: string
  detail: string
}

// jobs and schools, newest first, edited from the admin dashboard
export const jobs: Job[] = content.jobs as Job[]
export const education: School[] = content.education

// the animated scenes a job card can show, the dropdown choices in the dashboard
export const SCENES: { value: string; label: string }[] = [
  { value: '', label: 'None' },
  { value: 'factory', label: 'Factory line: coding, vision camera, robot arm' },
  { value: 'it', label: 'IT support: server rack, remote session' },
]
