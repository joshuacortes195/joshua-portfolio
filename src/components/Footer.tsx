import { IconSwap } from '../ui'
import { useRef, useState } from 'react'
import { site } from '../data/site'
import { safeLink, sitePath } from '../lib/links'
import { scrollToSection } from '../lib/scroll'

const ACCESS_KEY = import.meta.env.VITE_WEB3FORMS_KEY

// the least an email has to look like: something@something.something
const EMAIL_SHAPE = /^\S+@\S+\.\S+$/

// profile links, shown only when they are real https addresses
const github = safeLink(site.github)
const linkedin = safeLink(site.linkedin)
// the resume is a file on this site
const resume = sitePath(site.resume)

export default function Footer() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  // true while the email field holds something that isn't an email
  const [emailBad, setEmailBad] = useState(false)
  const emailField = useRef<HTMLInputElement>(null)

  // send button only works once every field has something in it
  const canSubmit = name.trim() !== '' && email.trim() !== '' && message.trim() !== '' && status !== 'sending'

  // typing a new message clears the note from the last one
  function typed() {
    if (status === 'sent') setStatus('idle')
  }

  // sends the message through web3forms
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    // a bad email never gets sent, the field is marked and takes focus instead
    if (!EMAIL_SHAPE.test(email.trim())) {
      setEmailBad(true)
      emailField.current?.focus()
      return
    }
    if (!ACCESS_KEY) { setStatus('error'); return }
    // the hidden box only bots tick
    const botcheck = (e.currentTarget as HTMLFormElement).querySelector<HTMLInputElement>('input[name="botcheck"]')
    setStatus('sending')
    const fd = new FormData()
    fd.append('name', name)
    fd.append('email', email.trim())
    fd.append('message', message)
    fd.append('access_key', ACCESS_KEY)
    // a ticked trap box goes along like a normal form would send it, so web3forms drops the message on its side
    if (botcheck?.checked) fd.append('botcheck', 'on')
    // fixed subject and sender name for the email that lands in my inbox
    fd.append('subject', 'New message from the portfolio contact form')
    fd.append('from_name', 'Portfolio contact form')
    try {
      const res = await fetch('https://api.web3forms.com/submit', { method: 'POST', body: fd })
      const data = await res.json()
      if (data.success) {
        setStatus('sent')
        setName(''); setEmail(''); setMessage('')
      } else {
        setStatus('error')
      }
    } catch {
      setStatus('error')
    }
  }

  return (
    <footer id="contact" className="px-4 md:px-8 py-24 md:py-36">
      {/* keeps the contact contents in a centered column */}
      <div className="mx-auto max-w-[1200px] lg:max-w-none">
        {/* headline, centered over the card */}
        <p data-reveal className="eyebrow text-center">
          {site.contact.eyebrow}
        </p>
        <h2 data-reveal className="display section-title mt-3 text-center">
          {site.contact.title}
        </h2>

        {/* one narrow card: email and links on top, the form under them */}
        <div className="glass mx-auto mt-10 md:mt-12 max-w-[40rem] lg:max-w-[52rem] rounded-[var(--radius-panel)] p-5 md:p-8">
          {/* email and social links */}
          <div data-reveal className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-line pb-4">
            <a href={`mailto:${site.email}`} className="link inline-block py-2 min-h-11 text-lg md:text-xl font-semibold tracking-tight break-all">
              {site.email}
            </a>
            <ul className="flex gap-5 text-base">
              {github && (
                <li>
                  <a href={github} target="_blank" rel="noopener noreferrer" className="link inline-block py-2 min-h-11">
                    GitHub
                  </a>
                </li>
              )}
              {linkedin && (
                <li>
                  <a href={linkedin} target="_blank" rel="noopener noreferrer" className="link inline-block py-2 min-h-11">
                    LinkedIn
                  </a>
                </li>
              )}
              {resume && (
                <li>
                  <a href={resume} target="_blank" rel="noopener noreferrer" className="link inline-block py-2 min-h-11">
                    Resume
                  </a>
                </li>
              )}
            </ul>
          </div>

          {/* contact form */}
          <form data-reveal onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            {/* hidden trap field for spam bots */}
            <input
              type="checkbox"
              name="botcheck"
              tabIndex={-1}
              aria-hidden="true"
              style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px' }}
            />

            {/* name and email side by side on wider screens */}
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="contact-name" className="meta block">
                  Name
                </label>
                <input
                  id="contact-name"
                  className="field"
                  value={name}
                  onChange={e => {
                    setName(e.target.value)
                    typed()
                  }}
                  autoComplete="name"
                  required
                />
              </div>

              <div>
                <label htmlFor="contact-email" className="meta block">
                  Email
                </label>
                <input
                  ref={emailField}
                  id="contact-email"
                  className="field"
                  type="email"
                  value={email}
                  onChange={e => {
                    setEmail(e.target.value)
                    typed()
                    // the warning goes away as soon as the email is fixed
                    if (emailBad && EMAIL_SHAPE.test(e.target.value.trim())) setEmailBad(false)
                  }}
                  // checks the email when leaving the field, an empty one is left alone until sending
                  onBlur={() => setEmailBad(email.trim() !== '' && !EMAIL_SHAPE.test(email.trim()))}
                  autoComplete="email"
                  required
                  aria-invalid={emailBad}
                  aria-describedby={emailBad ? 'contact-email-error' : undefined}
                />
                {/* what's wrong with the email, read out with the field */}
                {/* always there but hidden until needed, its room is kept so nothing moves when it shows and the form gap sits under it */}
                <p id="contact-email-error" className={`field-error ${emailBad ? '' : 'invisible'}`}>
                  <span aria-hidden="true">!</span>
                  Enter a valid email, like name@company.com
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="contact-message" className="meta block">
                Message
              </label>
              <textarea
                id="contact-message"
                className="field block resize-none"
                value={message}
                onChange={e => {
                  setMessage(e.target.value)
                  typed()
                }}
                rows={3}
                required
              />
            </div>

            {/* the note on the left, send button on the right */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* the send button, magnetic so it leans toward the mouse, the label blurs over to Sending when the form goes out */}
              <button
                type="submit"
                disabled={!canSubmit}
                data-magnetic
                className="order-2 pill pill-accent disabled:bg-mute disabled:border-mute disabled:text-ink-soft disabled:cursor-not-allowed"
              >
                <IconSwap swapKey={status === 'sending' ? 'sending' : 'idle'}>{status === 'sending' ? 'Sending…' : site.contact.sendButton}</IconSwap>
              </button>
              {/* says why the button is gray while a field is still empty, its room is kept so the page doesn't shrink when it goes */}
              {status !== 'sent' && (
                <p className={`meta text-ink-soft ${!canSubmit && status !== 'sending' ? '' : 'invisible'}`}>
                  All three fields are needed.
                </p>
              )}
            </div>

            {/* result of sending, with a small mono mark in front like the boot log */}
            {status === 'sent' && (
              <p role="status" className="form-note">
                <span aria-hidden="true">ok</span>
                {site.contact.sentMessage}
              </p>
            )}
            {status === 'error' && (
              <p role="alert" className="form-note">
                <span aria-hidden="true">!</span>
                Message didn't send. Try again or email me at{' '}
                <a href={`mailto:${site.email}`} className="link">
                  {site.email}
                </a>
                .
              </p>
            )}
          </form>
        </div>

        {/* last line of the page, with a way back up */}
        <div className="mt-20 md:mt-28 pt-4 border-t border-line flex items-center justify-between gap-4 meta text-ink-soft">
          <p>{site.name}</p>
          <a
            href="#top"
            onClick={e => {
              // scrolls back up smoothly and takes keyboard focus along
              e.preventDefault()
              scrollToSection('top')
            }}
            className="min-h-11 inline-flex items-center gap-[1ch] text-ink"
          >
            <span aria-hidden="true" className="text-ink-soft">
              &gt;
            </span>
            {/* only the words are underlined, not the arrow */}
            <span className="link">back to top</span>
          </a>
        </div>
      </div>
    </footer>
  )
}
