import { useEffect, useRef, useState } from 'react'
import type { Project } from '../data/projects'
import { toTitle } from '../lib/github'
import { MAX_UPLOAD_MB, SHRINK_VIDEO_MB, REPO, IMAGE_ENDINGS, type Content } from './config'
import type { Files } from './AdminApp'
import { fetchReadme, fetchRepo, fetchRepos, repoReader, type Repo } from './github'
import { detectStack } from './stack'
import { readmeToDetails } from './readme'
import { toMp4 } from './video'
import { Group, Text, Area, Select, List, Check, FileButton, RowTools } from './fields'
import { HoldButton, ProgressButton, SkeletonLines, SkeletonSwap } from '../ui'
import { moveItem } from './list'

type Props = {
  content: Content
  // makes a change to the content
  change: (edit: (draft: Content) => void) => void
  files: Files
  token: string
}

// my github username, repos under any other name belong to someone else
const ME = REPO.split('/')[0].toLowerCase()

// turns a title into a url friendly id, like "Bible App" into "bible-app"
function slug(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'project'
}

// makes sure no two projects share an id
function uniqueId(base: string, projects: Project[]) {
  let id = base
  for (let n = 2; projects.some(p => p.id === id); n++) id = `${base}-${n}`
  return id
}

// grabs a frame near the start of a video to use as its still image
function grabPoster(file: File, name: string) {
  return new Promise<File | null>(resolve => {
    const video = document.createElement('video')
    const url = URL.createObjectURL(file)
    // gives up quietly if the browser can't read the video
    const timer = setTimeout(() => done(null), 8000)

    function done(poster: File | null) {
      clearTimeout(timer)
      URL.revokeObjectURL(url)
      resolve(poster)
    }

    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.onerror = () => done(null)
    // jumps a moment in so the frame isn't a black first frame
    video.onloadeddata = () => {
      video.currentTime = Math.min(0.5, video.duration / 2)
    }
    // draws the frame onto a canvas, at most 1280 wide, and saves it as a jpg
    video.onseeked = () => {
      const scale = Math.min(1, 1280 / video.videoWidth)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(video.videoWidth * scale)
      canvas.height = Math.round(video.videoHeight * scale)
      canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
      canvas.toBlob(blob => done(blob && new File([blob], name, { type: 'image/jpeg' })), 'image/jpeg', 0.82)
    }
    video.src = url
  })
}

type EditorProps = {
  project: Project
  // makes a change to this project
  edit: (fn: (p: Project) => void) => void
  // this project as it is right now, or nothing if it got deleted in the meantime
  current: () => Project | undefined
  files: Files
  token: string
  // the github topic that marks automatic cards, never shown as a tag
  topic: string
  // the categories a project can be filed under
  categories: Category[]
}

type Category = { id: string; label: string }

// the image or video for one project
function MediaEditor({ project, edit, current, files }: Pick<EditorProps, 'project' | 'edit' | 'current' | 'files'>) {
  const media = project.media
  // what the upload button says while a video is being worked on
  const [busy, setBusy] = useState('')

  // queues the old files for removal unless the new media reuses the same name
  function dropOld(keep: string[]) {
    const media = current()?.media
    for (const old of [media?.src, media?.poster]) {
      if (old?.startsWith('/media/') && !keep.includes(old)) files.drop(old)
    }
  }

  // takes a picked image or video and makes it this project's media
  async function pick(picked: File) {
    let file = picked
    // mp4 and quicktime are the only videos taken, some browsers leave the type of a .mov or .m4v empty
    const isVideo = file.type === 'video/mp4' || file.type === 'video/quicktime' || /\.(mov|m4v)$/i.test(file.name)
    // anything that isn't one of those videos or a listed image type is turned away, svg included
    if (!isVideo && !Object.hasOwn(IMAGE_ENDINGS, file.type)) {
      return window.alert('Pick a JPG, PNG, WebP, GIF or AVIF image, or an MP4 or MOV video.')
    }

    // quicktime movies and heavy mp4s get turned into a small mp4 first
    const isMp4 = file.type === 'video/mp4'
    if (isVideo && (!isMp4 || file.size > SHRINK_VIDEO_MB * 1024 * 1024)) {
      try {
        setBusy('Converting…')
        file = await toMp4(file, done => setBusy(`Converting ${Math.round(done * 100)}%`))
      } catch {
        // an mp4 can still go up as it is, anything else has to be converted
        if (!isMp4) {
          setBusy('')
          return window.alert("Couldn't convert that video in this browser. Try Chrome, or export it as an MP4 first.")
        }
      }
    }
    setBusy('')
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return window.alert(`That file is over ${MAX_UPLOAD_MB} MB, trim or compress it first.`)

    // files are named after the project so a new upload replaces the old one
    // the ending comes from the checked type, videos are always mp4 by this point
    const ext = isVideo ? 'mp4' : IMAGE_ENDINGS[file.type]
    const src = `/media/${project.id}.${ext}`
    const poster = `/media/${project.id}-poster.jpg`

    // videos get a still frame to show before they play
    if (isVideo) setBusy('Reading video…')
    const still = isVideo ? await grabPoster(file, `${project.id}-poster.jpg`) : null
    setBusy('')

    // the project may have been deleted while the video was being worked on
    if (!current()) return

    dropOld(still ? [src, poster] : [src])
    files.add(src, file)
    if (still) files.add(poster, still)
    edit(p => {
      p.media = {
        kind: isVideo ? 'video' : 'image',
        src,
        poster: still ? poster : undefined,
        alt: p.media?.alt || (isVideo ? `Screen recording of ${p.title}` : `Screenshot of ${p.title}`),
      }
    })
  }

  // swaps just the still image of a video
  function pickPoster(file: File) {
    if (!media) return
    if (!Object.hasOwn(IMAGE_ENDINGS, file.type)) return window.alert('The still needs to be a JPG, PNG, WebP, GIF or AVIF image.')
    const poster = `/media/${project.id}-poster.${IMAGE_ENDINGS[file.type]}`
    if (media.poster?.startsWith('/media/') && media.poster !== poster) files.drop(media.poster)
    files.add(poster, file)
    edit(p => {
      if (p.media) p.media.poster = poster
    })
  }

  // goes back to the text only card
  function remove() {
    dropOld([])
    edit(p => void delete p.media)
  }

  return (
    <div className="space-y-4">
      <p className="meta text-ink-soft">Image or video</p>

      {/* what the card will show */}
      {media && (
        <div className="aspect-[1280/692] max-w-md rounded-xl overflow-hidden bg-mute">
          {media.kind === 'video' ? (
            <video
              key={files.preview(media.src)}
              className="w-full h-full object-cover"
              src={files.preview(media.src)}
              poster={media.poster && files.preview(media.poster)}
              controls
              muted
              playsInline
              preload="none"
            />
          ) : (
            <img className="w-full h-full object-cover" src={files.preview(media.src)} alt="" />
          )}
        </div>
      )}

      {/* upload, swap and remove buttons */}
      <div className="flex flex-wrap items-center gap-3">
        <FileButton
          label={busy || (media ? 'Replace' : 'Upload image or video')}
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/quicktime,.mov,.m4v"
          onPick={pick}
        />
        {media?.kind === 'video' && <FileButton label="Change still image" accept="image/jpeg,image/png,image/webp" onPick={pickPoster} />}
        {media && (
          <HoldButton label="Hold to remove this media" onConfirm={remove} className="pill">
            Remove
          </HoldButton>
        )}
      </div>
      <p className="meta text-ink-soft">
        JPG, PNG, WebP, MP4 or QuickTime MOV. Cards are shaped 1280 x 692. QuickTime movies and big videos are turned
        into a small MP4 for you.
      </p>

      {/* description of the media for screen readers */}
      {media && (
        <Text
          label="Describe what it shows"
          value={media.alt}
          onChange={v =>
            edit(p => {
              if (p.media) p.media.alt = v
            })
          }
        />
      )}
    </div>
  )
}

// all the fields for one project
function ProjectEditor({ project, edit, current, files, token, topic, categories }: EditorProps) {
  // progress of pulling the tags from github
  const [tagState, setTagState] = useState<'idle' | 'loading' | 'error'>('idle')
  // progress of pulling the read more text from the repo's README
  const [readmeState, setReadmeState] = useState<'idle' | 'loading' | 'error' | 'empty'>('idle')

  // fills the read more text from the repo's README, asking first when there is text it would replace
  async function pullDetails() {
    if (!project.github) return
    setReadmeState('loading')
    try {
      const details = readmeToDetails(await fetchReadme(token, project.github))
      // a repo with no README, or one with nothing usable in it, leaves the text alone
      if (!details) return setReadmeState('empty')
      setReadmeState('idle')
      // checked against the text as it is now, it may have been typed in while github was answering
      if (current()?.details?.trim() && !window.confirm(`Replace the read more text for ${project.title} with its README from GitHub?`)) return
      edit(p => void (p.details = details))
    } catch {
      setReadmeState('error')
    }
  }

  // replaces the tags with everything the linked repo uses
  async function pullTags() {
    if (!project.github) return
    setTagState('loading')
    try {
      const repo = await fetchRepo(token, project.github)
      const tags = await detectStack(repo, repoReader(token), topic)
      edit(p => void (p.tags = tags))
      setTagState('idle')
    } catch {
      setTagState('error')
    }
  }

  return (
    <div className="mt-5 space-y-5">
      <Text label="Title" value={project.title} onChange={v => edit(p => void (p.title = v))} />
      <Area label="Description" value={project.description} onChange={v => edit(p => void (p.description = v))} />
      <Area
        label="Read more text"
        rows={8}
        value={project.details ?? ''}
        // an emptied box takes the read more button off the card
        onChange={v => edit(p => void (p.details = v.trim() ? v : undefined))}
        hint='Blank lines split paragraphs, a line starting with "- " is a bullet, a short line on its own is a heading. Leave empty for no Read more button'
      />
      <Select
        label="Category"
        value={categories.some(c => c.id === project.category) ? project.category! : ''}
        onChange={v => edit(p => void (p.category = v || undefined))}
        options={[{ value: '', label: 'None' }, ...categories.map(c => ({ value: c.id, label: c.label || c.id }))]}
        hint="Which filter button it shows under. The list of categories is in the Text tab"
      />
      <Text
        label="Stat line"
        value={project.stat ?? ''}
        onChange={v => edit(p => void (p.stat = v || undefined))}
        hint="One short line of numbers under the title. Leave empty to hide it"
      />
      <List label="Tags" value={project.tags} onChange={v => edit(p => void (p.tags = v))} />

      {/* fills the tags in from the repo's code, or the read more text from its README, only when there is a repo link */}
      {project.github && (
        <div className="flex flex-wrap items-center gap-3">
          <ProgressButton onRun={pullTags} workingLabel="Reading the repo…" className="pill disabled:opacity-50" disabled={tagState === 'loading'}>
            Update tags from GitHub
          </ProgressButton>
          <ProgressButton onRun={pullDetails} workingLabel="Reading the README…" className="pill disabled:opacity-50" disabled={readmeState === 'loading'}>
            Fill read more text from README
          </ProgressButton>
          {(tagState === 'error' || readmeState === 'error') && (
            <p role="alert" className="meta">
              Couldn't read that repo. Check the link below.
            </p>
          )}
          {readmeState === 'empty' && (
            <p role="status" className="meta">
              That repo has no README text to use.
            </p>
          )}
        </div>
      )}
      <Text
        label="Live demo link"
        value={project.demo ?? ''}
        onChange={v => edit(p => void (p.demo = v.trim() || undefined))}
        hint="Leave empty to hide the live demo button"
      />
      <Text
        label="GitHub repo link"
        value={project.github ?? ''}
        onChange={v => edit(p => void (p.github = v.trim() || undefined))}
      />
      {/* the view code button needs a repo link to point at */}
      <Check
        label="Show a view code button"
        checked={!!project.fromGithub && !!project.github}
        disabled={!project.github}
        onChange={on => edit(p => void (p.fromGithub = on || undefined))}
      />
      <Check
        label="Demo only works on desktop"
        checked={!!project.desktopOnly}
        onChange={on => edit(p => void (p.desktopOnly = on || undefined))}
      />
      <MediaEditor project={project} edit={edit} current={current} files={files} />
    </div>
  )
}

export default function ProjectsTab({ content, change, files, token }: Props) {
  const { projects, site } = content
  // the project whose fields are showing
  const [openId, setOpenId] = useState<string | null>(null)
  const [newTitle, setNewTitle] = useState('')
  // my github repos, loaded the first time the import list opens
  const [repos, setRepos] = useState<Repo[] | 'loading' | 'error' | null>(null)
  // link of the repo being imported right now
  const [importing, setImporting] = useState('')

  // the newest list of projects, for work that finishes later like a video conversion
  const latest = useRef(projects)
  useEffect(() => {
    latest.current = projects
  }, [projects])

  // adds an empty project to the top and opens it
  function addProject() {
    const title = newTitle.trim()
    if (!title) return
    const id = uniqueId(slug(title), projects)
    change(d => void d.projects.unshift({ id, title, description: '', tags: [] }))
    setOpenId(id)
    setNewTitle('')
  }

  // opens or closes the list of repos
  function toggleRepos() {
    if (repos) return setRepos(null)
    setRepos('loading')
    fetchRepos(token)
      .then(list => setRepos(list.filter(r => !r.fork)))
      .catch(() => setRepos('error'))
  }

  // fills in a new project from a repo: name, description, links, tags for everything it uses, and a read more text from its README
  async function importRepo(repo: Repo) {
    setImporting(repo.html_url)
    const [tags, details] = await Promise.all([
      // if the repo can't be read fully, the main language is still a start
      detectStack(repo, repoReader(token), site.projects.githubTopic).catch(() => (repo.language ? [repo.language] : [])),
      // no README, or one that can't be read, just means no read more text yet
      fetchReadme(token, repo.html_url)
        .then(readmeToDetails)
        .catch(() => ''),
    ])
    setImporting('')
    change(d => {
      d.projects.unshift({
        // the id is picked now, against the list as it is after the wait
        id: uniqueId(slug(repo.name), d.projects),
        title: toTitle(repo.name),
        description: repo.description ?? '',
        details: details || undefined,
        tags,
        demo: repo.homepage || undefined,
        github: repo.html_url,
        // visitors can't open a private repo, so those don't get a view code button
        fromGithub: repo.private ? undefined : true,
      })
    })
    setOpenId(uniqueId(slug(repo.name), latest.current))
  }

  // deletes a project and its media files
  function removeProject(id: string) {
    const media = projects.find(p => p.id === id)?.media
    for (const path of [media?.src, media?.poster]) {
      if (path?.startsWith('/media/')) files.drop(path)
    }
    change(d => void (d.projects = d.projects.filter(p => p.id !== id)))
  }

  // repos that already have a card
  const taken = new Set(projects.map(p => p.github?.toLowerCase()))

  return (
    <div className="space-y-6">
      <Group title="Add a project">
        {/* start one from scratch */}
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={e => {
            e.preventDefault()
            addProject()
          }}
        >
          <div className="flex-1 min-w-56">
            <Text label="Project title" value={newTitle} onChange={setNewTitle} />
          </div>
          <button type="submit" className="pill pill-accent" disabled={!newTitle.trim()}>
            Add project
          </button>
        </form>

        {/* or pull one in from github */}
        <div>
          <button type="button" className="pill" onClick={toggleRepos} aria-expanded={!!repos}>
            {repos ? 'Hide my repos' : 'Import from GitHub'}
          </button>
        </div>
        {repos === 'error' && (
          <p role="alert" className="meta">
            Couldn't load your repos. Try again.
          </p>
        )}
        {/* the repo list shows grey lines while it loads, then the rows slide in where they were */}
        <SkeletonSwap loading={repos === 'loading'} skeleton={<SkeletonLines lines={3} className="py-3" />}>
        {Array.isArray(repos) && (
          <ul className="border-b border-ink">
            {repos.map(repo => (
              <li key={repo.html_url} className="border-t border-ink py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {/* someone else's repo shows whose it is */}
                    {repo.full_name.toLowerCase().startsWith(`${ME}/`) ? repo.name : repo.full_name}
                    {repo.private && <span className="tag ml-2 align-middle">Private</span>}
                  </p>
                  <p className="text-sm text-ink-soft">{repo.description || 'No description'}</p>
                </div>
                {taken.has(repo.html_url.toLowerCase()) ? (
                  <span className="meta text-ink-soft">Already added</span>
                ) : (
                  <ProgressButton onRun={() => importRepo(repo)} workingLabel="Reading the repo…" className="pill disabled:opacity-50" disabled={importing !== ''}>
                    Add
                  </ProgressButton>
                )}
              </li>
            ))}
          </ul>
        )}
        </SkeletonSwap>
      </Group>

      <Group title="Projects">
        <p className="text-ink-soft">The order here is the order in the project list.</p>

        {/* one row per project, click edit to open its fields */}
        {projects.map((project, i) => (
          <div key={project.id} className="border-t border-ink pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-semibold">{project.title}</h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="pill"
                  onClick={() => setOpenId(openId === project.id ? null : project.id)}
                  aria-expanded={openId === project.id}
                >
                  {openId === project.id ? 'Close' : 'Edit'}
                </button>
                <RowTools
                  name={project.title}
                  index={i}
                  count={projects.length}
                  onMove={to => change(d => moveItem(d.projects, i, to))}
                  onDelete={() => removeProject(project.id)}
                />
              </div>
            </div>
            {openId === project.id && (
              <ProjectEditor
                project={project}
                // looked up by id, so a reorder or delete while something is still loading can't land on another project
                edit={fn =>
                  change(d => {
                    const target = d.projects.find(p => p.id === project.id)
                    if (target) fn(target)
                  })
                }
                current={() => latest.current.find(p => p.id === project.id)}
                files={files}
                token={token}
                topic={site.projects.githubTopic}
                categories={site.projects.categories ?? []}
              />
            )}
          </div>
        ))}
      </Group>

      {/* repos that show up on their own, without being added here */}
      <Group title="Automatic GitHub cards">
        <p>
          Any public repo of yours tagged with this topic on GitHub gets its own spot at the end of the project list, filled in
          from the repo's description, language and website. Leave it empty to turn this off.
        </p>
        <Text
          label="Topic"
          value={site.projects.githubTopic}
          onChange={v => change(d => void (d.site.projects.githubTopic = v.trim().toLowerCase()))}
        />
      </Group>
    </div>
  )
}
