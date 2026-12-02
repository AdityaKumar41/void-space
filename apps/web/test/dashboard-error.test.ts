import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import AppError from '../src/app/console/error';

it('provides recovery without exposing an internal exception to learners', () => {
  const error = Object.assign(new Error('database://internal-host/private?token=secret'), {
    digest: 'reference-123',
  });
  const html = renderToStaticMarkup(createElement(AppError, { error, reset: () => undefined }));
  expect(html).toContain('role="alert"');
  expect(html).toContain('This page couldn’t load');
  expect(html).toContain('Try again');
  expect(html).toContain('/console/learn');
  expect(html).toContain('reference-123');
  expect(html).not.toContain('internal-host');
  expect(html).not.toContain('token=secret');
});
