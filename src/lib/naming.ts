export function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug || 'workspace';
}

export function stageFolder(index: number, name: string): string {
  return `${String(index).padStart(2, '0')}-${slugify(name)}`;
}

export function ensureMarkdownFileName(name: string): string {
  const cleaned = slugify(name.replace(/\.md$/i, ''));
  return `${cleaned}.md`;
}

export function titleCaseFromSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function isLowercaseHyphenName(name: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+)?$/.test(name) || name === '.gitkeep';
}

