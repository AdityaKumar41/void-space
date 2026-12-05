'use client';
import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, API_PUBLIC_BASE } from '../lib/api';
import { ModelPicker } from './model-picker';
import { LibraryModelPreview } from './library-model-preview';
import type { LessonVisualPreference } from '@void-space/types';
interface Item {
  reference: string;
  title: string;
  thumbnailUrl?: string | null;
  modelUrl?: string;
}
export function LessonVisualChoice({
  model,
  preference,
  onModel,
  onPreference,
  disabled,
  required = false,
}: {
  model: string;
  preference: LessonVisualPreference;
  onModel: (value: string) => void;
  onPreference: (value: LessonVisualPreference) => void;
  disabled: boolean;
  required?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (required) setExpanded(true);
  }, [required]);
  useEffect(() => {
    if (model || preference === 'none' || preference === 'illustrations') setExpanded(false);
  }, [model, preference]);
  const query = useQuery({
    queryKey: ['lesson-model-suggestions'],
    enabled: expanded,
    queryFn: async () => {
      const [privateModels, workspace] = await Promise.all([
        apiFetch<{ items: Item[] }>('/learning/model-picker?source=private'),
        apiFetch<{ items: Item[] }>('/learning/model-picker?source=workspace'),
      ]);
      return [...privateModels.items, ...workspace.items].slice(0, 4);
    },
  });
  return (
    <section className="lesson-visual-choice" aria-label="Choose lesson visuals">
      <details open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)}>
        <summary>
          {required && !model && preference === 'ask'
            ? 'Choose visuals to continue'
            : 'Lesson visuals'}
          {model
            ? ' · model selected'
            : preference === 'none'
              ? ' · without visuals'
              : preference === 'illustrations'
                ? ' · illustrations'
                : ' · choose a model or images'}
        </summary>
        <div className="lesson-visual-content">
          <p>Use a 3D model, generate illustrations, or keep this lesson text only.</p>
          <div className="lesson-visual-options" role="group" aria-label="Lesson visual approach">
            <ModelPicker value={model} onChange={onModel} disabled={disabled} />
            <button
              className="agent-compose-tool"
              type="button"
              disabled={disabled}
              aria-pressed={preference === 'illustrations' && !model}
              onClick={() => onPreference('illustrations')}
            >
              Use illustrations
            </button>
            <button
              className="agent-compose-tool"
              type="button"
              disabled={disabled}
              aria-pressed={preference === 'none' && !model}
              onClick={() => onPreference('none')}
            >
              Without visuals
            </button>
          </div>
          {expanded && query.isPending && <p role="status">Loading available models…</p>}
          {query.error && (
            <p role="alert">
              Model suggestions could not load.{' '}
              <button className="agent-pill" type="button" onClick={() => void query.refetch()}>
                Retry
              </button>
            </p>
          )}
          <div className="lesson-model-suggestions">
            {query.data?.map((item) => (
              <button
                type="button"
                disabled={disabled}
                key={item.reference}
                aria-pressed={model === item.reference}
                onClick={() => onModel(item.reference)}
              >
                <LibraryModelPreview
                  title={item.title}
                  src={item.thumbnailUrl?.replace('/api/v1', API_PUBLIC_BASE)}
                  modelUrl={item.modelUrl?.replace('/api/v1', API_PUBLIC_BASE)}
                />
                <strong>{item.title}</strong>
              </button>
            ))}
          </div>
          {query.data?.length === 0 && (
            <p>
              No reviewed models are available here yet. Add a custom model or choose another visual
              approach.
            </p>
          )}
          <div className="lesson-visual-links">
            <a target="_blank" rel="noreferrer" href="/console/learn/library">
              Add your own model ↗
            </a>
            <a target="_blank" rel="noreferrer" href="/console/models">
              Find on Sketchfab ↗
            </a>
          </div>
        </div>
      </details>
    </section>
  );
}
