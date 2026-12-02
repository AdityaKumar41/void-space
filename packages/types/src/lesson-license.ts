import { z } from 'zod';
export const lessonLicenseTypeSchema = z.enum(['All-Rights-Reserved', 'CC-BY-4.0', 'CC-BY-SA-4.0']);
export type LessonLicenseType = z.infer<typeof lessonLicenseTypeSchema>;
export const LESSON_LICENSE_TERMS: Record<LessonLicenseType, string> = {
  'All-Rights-Reserved':
    'Public viewing of this lesson release is permitted. Copyright remains with its author. No redistribution, adaptation or commercial reuse is granted without separate permission. Third-party material retains its own terms.',
  'CC-BY-4.0':
    'The author licenses their original lesson content under Creative Commons Attribution 4.0 International (https://creativecommons.org/licenses/by/4.0/). Credit the author and identify changes. Third-party models, images and quoted material retain their own terms and are excluded from this grant.',
  'CC-BY-SA-4.0':
    'The author licenses their original lesson content under Creative Commons Attribution-ShareAlike 4.0 International (https://creativecommons.org/licenses/by-sa/4.0/). Credit the author, identify changes and share adaptations under the same licence. Third-party models, images and quoted material retain their own terms and are excluded from this grant.',
};
export interface LessonLicense {
  status: 'pending' | 'active' | 'failed' | 'revoking' | 'revoked';
  intent: 'private' | 'institution' | 'public';
  licenseType: LessonLicenseType;
  authorLabel?: string;
  identity: string;
  jobId: string;
  contentHash: string;
  termsHash: string;
  chainId: number;
  contractAddress: string;
  tokenId?: string;
  txHash?: string | null;
  blockNumber?: string;
  recipient?: string;
  mintedAt?: string;
  revokedTxHash?: string;
  error?: string;
}
export function readLessonLicense(value: unknown): LessonLicense | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as LessonLicense;
  return ['pending', 'active', 'failed', 'revoking', 'revoked'].includes(row.status) &&
    typeof row.identity === 'string' &&
    lessonLicenseTypeSchema.safeParse(row.licenseType).success
    ? row
    : null;
}
/** Stable JSON encoding used by SHA-256 commitments, independent of database key order. */
export function canonicalLessonLicenseJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalLessonLicenseJson).join(',')}]`;
  if (value !== null && typeof value === 'object')
    return `{${Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalLessonLicenseJson(item)}`)
      .join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
