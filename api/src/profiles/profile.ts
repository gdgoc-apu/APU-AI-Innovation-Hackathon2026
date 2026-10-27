export type Profile = {
  userId: string
  icName: string
  university: string
  course: string
  studyYear: number
  whatsapp: string
  resumePath: string | null
  consentedAt: string
  updatedAt: string
}

export type ProfileInput = {
  icName: string
  university: string
  course: string
  studyYear: number
  whatsapp: string
  consented: boolean
  resumePath?: string | null
}

export type ProfileRow = {
  user_id: string
  ic_name: string
  university: string
  course: string
  study_year: number
  whatsapp: string
  resume_path: string | null
  consented_at: string
  updated_at: string
}

export function toProfile(row: ProfileRow): Profile {
  return {
    userId: row.user_id,
    icName: row.ic_name,
    university: row.university,
    course: row.course,
    studyYear: row.study_year,
    whatsapp: row.whatsapp,
    resumePath: row.resume_path,
    consentedAt: row.consented_at,
    updatedAt: row.updated_at,
  }
}

export function toProfileRow(userId: string, input: ProfileInput) {
  const row = {
    user_id: userId,
    ic_name: input.icName.trim(),
    university: input.university.trim(),
    course: input.course.trim(),
    study_year: input.studyYear,
    whatsapp: input.whatsapp.trim(),
  }
  // Leaving the key out keeps the stored resume: an upsert only writes what it is given.
  return input.resumePath === undefined
    ? row
    : { ...row, resume_path: input.resumePath }
}
