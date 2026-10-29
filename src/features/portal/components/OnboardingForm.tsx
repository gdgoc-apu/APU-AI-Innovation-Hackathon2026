import { useState, type FormEvent } from 'react'
import {
  resumeProblems,
  validateProfileFields,
  type ProfileFields,
} from '../../../../shared/portal/field-rules.ts'
import {
  privacyNotice,
  profileWording,
  teamInstitutionRule,
} from '../../../../shared/portal/notice.ts'
import { describeError } from '../http'
import { saveProfile } from '../profileApi'
import type { PortalProfile } from '../types'
import { removeUpload } from '../uploadApi'
import { InstitutionPicker } from './InstitutionPicker'
import { PortalDropzone } from './PortalDropzone'
import { Notice, PortalButton, inputStyle } from './PortalUI'

const institutionLock =
  'Leave your team to change your institution. Ask an organiser if it is wrong.'

export function OnboardingForm({
  token,
  email,
  initial = null,
  mode = 'onboarding',
  lockedInstitution = false,
  onSaved,
}: {
  token: string
  email: string | null
  initial?: PortalProfile | null
  mode?: 'onboarding' | 'edit'
  /** A team pins the institution, so the control shows the value and the reason instead. */
  lockedInstitution?: boolean
  onSaved: () => void
}) {
  const [fields, setFields] = useState<ProfileFields>(() => ({
    icName: initial?.icName ?? '',
    university: initial?.university ?? '',
    course: initial?.course ?? '',
    studyYear: initial ? String(initial.studyYear) : '',
    whatsapp: initial?.whatsapp ?? '',
    consented: initial !== null,
  }))
  const [uploadedKey, setUploadedKey] = useState<string | null>(null)
  const [dropResume, setDropResume] = useState(false)
  const [problems, setProblems] = useState<string[]>([])
  const [failure, setFailure] = useState('')
  const [pending, setPending] = useState(false)

  function update<Key extends keyof ProfileFields>(
    key: Key,
    value: ProfileFields[Key],
  ) {
    setFields((current) => ({ ...current, [key]: value }))
  }

  // Deletes a resume uploaded in this session. The saved one is only removed once a
  // save stops pointing at it, so a failed save never leaves a dangling path.
  function discard(key: string | null) {
    if (!key || key === initial?.resumePath) return
    void removeUpload(token, 'resume', key).catch(() => undefined)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const current = initial?.resumePath ?? null
    const next = dropResume ? null : (uploadedKey ?? current)
    const invalid = [...validateProfileFields(fields), ...resumeProblems(next)]
    setProblems(invalid)
    setFailure('')
    if (invalid.length > 0) return

    setPending(true)
    try {
      await saveProfile(token, {
        ...fields,
        ...(next === current ? {} : { resumePath: next }),
      })
      if (next !== current && current !== null)
        void removeUpload(token, 'resume', current).catch(() => undefined)
      setUploadedKey(null)
      setDropResume(false)
      onSaved()
    } catch (error) {
      setFailure(describeError(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <section
      aria-labelledby="details-title"
      className="space-y-6 rounded-2xl border border-ink/10 bg-canvas p-5 sm:p-6"
    >
      <header className="space-y-2">
        <h2 id="details-title" className="text-xl font-semibold tracking-tight">
          {mode === 'edit' ? 'Your details' : profileWording.stepTitle}
        </h2>
        <p className="text-sm leading-relaxed text-ink/70">
          {mode === 'edit'
            ? 'You can correct these until your team finalises its entry.'
            : profileWording.stepIntro}
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-5" aria-busy={pending}>
        <p className="text-sm text-ink/70">
          Account email{' '}
          <span className="font-medium break-all text-ink">
            {email ?? 'not available'}
          </span>
        </p>

        <TextField
          id="ic-name"
          label="Full name as per IC/passport"
          value={fields.icName}
          onChange={(value) => update('icName', value)}
          autoComplete="name"
          maxLength={80}
        />
        <div className="space-y-1">
          <InstitutionPicker
            id="university"
            label="University"
            value={fields.university}
            onChange={(value) => update('university', value)}
            token={token}
            hint="Search by name or acronym, for example APU."
            lockedReason={lockedInstitution ? institutionLock : undefined}
          />
          <p className="text-sm text-ink/60">{teamInstitutionRule}</p>
        </div>
        <TextField
          id="course"
          label="Course"
          value={fields.course}
          onChange={(value) => update('course', value)}
          maxLength={120}
        />

        <label className="block text-sm font-medium" htmlFor="study-year">
          Year of study
          <input
            id="study-year"
            name="studyYear"
            type="number"
            min={1}
            max={8}
            step={1}
            inputMode="numeric"
            className={inputStyle}
            value={fields.studyYear}
            onChange={(event) => update('studyYear', event.target.value)}
          />
        </label>

        <TextField
          id="whatsapp"
          label="WhatsApp number"
          hint="Include the country code, for example +60123456789."
          value={fields.whatsapp}
          onChange={(value) => update('whatsapp', value)}
          type="tel"
          autoComplete="tel"
          maxLength={16}
        />

        <div className="space-y-2">
          <p className="text-sm font-medium">Resume</p>
          <PortalDropzone
            token={token}
            kind="resume"
            savedKey={dropResume ? null : (initial?.resumePath ?? null)}
            onUploaded={(key) => {
              discard(uploadedKey)
              setUploadedKey(key)
              setDropResume(false)
            }}
            onRemoved={() => {
              if (uploadedKey) {
                discard(uploadedKey)
                setUploadedKey(null)
                return
              }
              setDropResume(true)
            }}
          />
          <p className="text-sm text-ink/60">
            A single PDF is required before you can save.
          </p>
        </div>

        <fieldset className="space-y-3 rounded-xl border border-ink/15 bg-white/70 p-4">
          <legend className="px-1 text-sm font-semibold">
            {privacyNotice.title}
          </legend>
          <p className="text-sm leading-relaxed text-ink/70">
            {privacyNotice.summary}
          </p>
          <p className="text-sm leading-relaxed text-ink/70">
            {privacyNotice.storage}
          </p>
          {mode === 'edit' ? (
            <p className="text-sm font-medium text-ink/70">
              Consent recorded when you first added your details. It is not
              asked again when you correct them.
            </p>
          ) : (
            <label className="flex items-start gap-3 text-sm font-medium">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 accent-[currentColor]"
                checked={fields.consented}
                onChange={(event) => update('consented', event.target.checked)}
              />
              <span>{privacyNotice.consentLabel}</span>
            </label>
          )}
        </fieldset>

        {problems.length > 0 && (
          <Notice error>
            <ul className="list-disc space-y-1 pl-5">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </Notice>
        )}
        {failure && <Notice error>{failure}</Notice>}

        <PortalButton type="submit" disabled={pending} className="min-h-11">
          {pending
            ? 'Saving…'
            : mode === 'edit'
              ? 'Save changes'
              : 'Save and continue'}
        </PortalButton>
      </form>
    </section>
  )
}

function TextField({
  id,
  label,
  value,
  onChange,
  hint,
  ...props
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
} & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'id' | 'value' | 'onChange'
>) {
  const hintId = `${id}-hint`
  return (
    <label className="block text-sm font-medium" htmlFor={id}>
      {label}
      <input
        id={id}
        name={id}
        className={inputStyle}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={hint ? hintId : undefined}
        {...props}
      />
      {hint && (
        <span id={hintId} className="mt-1 block text-sm text-ink/60">
          {hint}
        </span>
      )}
    </label>
  )
}
