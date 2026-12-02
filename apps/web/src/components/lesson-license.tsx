'use client';
import {
  LESSON_LICENSE_TERMS,
  type LessonLicense,
  type LessonLicenseType,
} from '@void-space/types';
import { control, Notice } from './learning-ui';
export function LessonLicenseTerms({
  value,
  onChange,
  disabled,
}: {
  value: LessonLicenseType;
  onChange: (value: LessonLicenseType) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-3">
      <label className="grid gap-2">
        Digital licence terms
        <select
          className={control}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value as LessonLicenseType)}
        >
          <option value="All-Rights-Reserved">Public viewing · all rights reserved</option>
          <option value="CC-BY-4.0">Creative Commons Attribution 4.0</option>
          <option value="CC-BY-SA-4.0">Creative Commons Attribution-ShareAlike 4.0</option>
        </select>
      </label>
      <p className="max-w-prose text-sm text-ink-dim">{LESSON_LICENSE_TERMS[value]}</p>
      <p className="max-w-prose text-sm text-ink-dim">
        Public access begins after the digital licence is confirmed. The blockchain keeps the
        release fingerprint and transaction history. Returning to private removes public access and
        requests revocation; it cannot erase downloads or withdraw reuse rights already granted by
        Creative Commons.
      </p>
    </div>
  );
}
export function LessonLicenseStatus({ license }: { license?: LessonLicense | null }) {
  if (!license) return null;
  const explorer = license.chainId === 43113 ? 'https://testnet.snowtrace.io' : null;
  return (
    <Notice error={license.status === 'failed'}>
      <div className="grid gap-2">
        <strong>
          {license.status === 'active'
            ? `Digital licence confirmed · token #${license.tokenId}`
            : license.status === 'pending'
              ? 'Licensing in progress · this release stays private'
              : license.status === 'revoking'
                ? 'Public access removed · licence revocation pending'
                : license.status === 'revoked'
                  ? 'Public licence withdrawn'
                  : 'Licensing failed · this release stays private'}
        </strong>
        <span>{license.licenseType}</span>
        {license.authorLabel && <span>Author: {license.authorLabel}</span>}
        {license.error && <span>{license.error}</span>}
        {explorer && license.txHash && (
          <a
            className="underline"
            href={`${explorer}/tx/${license.txHash}`}
            target="_blank"
            rel="noreferrer"
          >
            Verify mint transaction
          </a>
        )}
        {explorer && license.revokedTxHash && (
          <a
            className="underline"
            href={`${explorer}/tx/${license.revokedTxHash}`}
            target="_blank"
            rel="noreferrer"
          >
            Verify revocation
          </a>
        )}
        {license.tokenId && (
          <span className="break-all text-xs">
            Registry: {license.contractAddress} · Avalanche Fuji testnet
          </span>
        )}
      </div>
    </Notice>
  );
}
