export interface InstitutionMatches {
  /** Every name the query matched, before the limit is applied. */
  total: number
  /** The best matches, capped, in the order a picker should list them. */
  names: string[]
}

const stopWords = new Set(['of', 'and', 'the', 'for', 'in', 'at', 'dan'])

/** Search form: case, accents, punctuation and spacing stop mattering, and `&` reads as `and`. */
function searchForm(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function initials(name: string): string {
  return searchForm(name)
    .split(' ')
    .filter((word) => word && !stopWords.has(word) && !/^\d+$/.test(word))
    .map((word) => word[0])
    .join('')
}

/** Lower is better: exact, prefix, word prefix, initials, then anywhere. */
function rank(name: string, query: string): number | null {
  const target = searchForm(name)
  const words = query.split(' ')
  if (!words.every((word) => target.includes(word))) return null
  if (target === query) return 0
  if (target.startsWith(query)) return 1
  const targetWords = target.split(' ')
  if (words.every((word) => targetWords.some((part) => part.startsWith(word))))
    return 2
  if (initials(name).startsWith(query.replace(/ /g, ''))) return 3
  return 4
}

/**
 * The institutions to offer for what someone has typed. An empty query offers the list from the top,
 * so opening the field shows something to pick rather than an empty panel.
 */
export function searchInstitutions(
  names: readonly string[],
  query: string,
  limit = 50,
): InstitutionMatches {
  const folded = searchForm(query)
  if (!folded) return { total: names.length, names: names.slice(0, limit) }
  const ranked: { name: string; rank: number }[] = []
  for (const name of names) {
    const score = rank(name, folded)
    if (score !== null) ranked.push({ name, rank: score })
  }
  ranked.sort(
    (left, right) =>
      left.rank - right.rank || left.name.localeCompare(right.name, 'en'),
  )
  return {
    total: ranked.length,
    names: ranked.slice(0, limit).map((entry) => entry.name),
  }
}
