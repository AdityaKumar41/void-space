import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { canonicalLessonLicenseJson, type LessonLicense } from '@void-space/types';
import { LessonLicenseStatus, LessonLicenseTerms } from '../src/components/lesson-license';
const license: LessonLicense = {
  status: 'pending',
  intent: 'public',
  licenseType: 'All-Rights-Reserved',
  identity: 'lesson-release:test',
  jobId: 'job',
  contentHash: 'hash',
  termsHash: 'terms',
  chainId: 43113,
  contractAddress: `0x${'1'.repeat(40)}`,
};
it('shows pending and failed states without claiming the lesson is public or minted', () => {
  const pending = renderToStaticMarkup(createElement(LessonLicenseStatus, { license }));
  expect(pending).toContain('this release stays private');
  expect(pending).not.toContain('Digital licence confirmed');
  const failed = renderToStaticMarkup(
    createElement(LessonLicenseStatus, { license: { ...license, status: 'failed' } }),
  );
  expect(failed).toContain('role="alert"');
  expect(failed).toContain('this release stays private');
});
it('links actual confirmed receipts and explains durable licence history', () => {
  const html = renderToStaticMarkup(
    createElement(LessonLicenseStatus, {
      license: { ...license, status: 'active', tokenId: '15', txHash: `0x${'a'.repeat(64)}` },
    }),
  );
  expect(html).toContain('Digital licence confirmed · token #15');
  expect(html).toContain('testnet.snowtrace.io/tx/0x');
  const terms = renderToStaticMarkup(
    createElement(LessonLicenseTerms, { value: 'All-Rights-Reserved', onChange: () => undefined }),
  );
  expect(terms).toContain('No redistribution');
  expect(terms).toContain('cannot erase downloads');
});
it('uses stable sorted-key JSON while preserving section order', () => {
  expect(canonicalLessonLicenseJson({ z: 1, a: { y: 2, x: 3 } })).toBe(
    canonicalLessonLicenseJson({ a: { x: 3, y: 2 }, z: 1 }),
  );
  expect(canonicalLessonLicenseJson([1, 2])).not.toBe(canonicalLessonLicenseJson([2, 1]));
});
