'use client';
import { useEffect, useRef, useState } from 'react';
import {
  sketchfabEmbedUrl,
  sketchfabModelId,
  type LessonPlan,
  type SketchfabModel,
} from '@void-space/types';
import dynamic from 'next/dynamic';
const ModelStage = dynamic(() => import('./model-stage').then((m) => m.ModelStage), {
  ssr: false,
  loading: () => <p role="status">Loading section model…</p>,
});
import { ModelPicker } from './model-picker';
import { apiFetch, API_PUBLIC_BASE } from '../lib/api';
import { action, control } from './learning-ui';

type Section = LessonPlan['sections'][number];
type Visual = NonNullable<Section['visual']>;
export function LessonSectionVisual({ visual, sourceUrl }: { visual: Visual; sourceUrl?: string }) {
  if (visual.kind === 'none') return null;
  if (visual.kind === 'sketchfab')
    return (
      <figure className="section-model-view">
        <iframe
          key={visual.uid}
          src={sketchfabEmbedUrl(visual.uid)}
          title={`3D model: ${visual.title}`}
          allow="autoplay; fullscreen; xr-spatial-tracking"
          allowFullScreen
        />
        <figcaption>
          {visual.title} ·{' '}
          <a
            href={`https://sketchfab.com/3d-models/${visual.uid}`}
            target="_blank"
            rel="noreferrer"
          >
            Model credits &amp; license on Sketchfab
          </a>
        </figcaption>
      </figure>
    );
  return (
    <figure className="section-model-view">
      <ModelStage
        className="lesson-model-canvas"
        key={visual.kind === 'private' ? visual.sourceId : visual.media.versionId}
        presentation
        cid={visual.kind === 'asset' ? visual.media.cid : null}
        sourceUrl={
          sourceUrl ??
          (visual.kind === 'private'
            ? `${API_PUBLIC_BASE}/learning/library/${visual.sourceId}/file`
            : undefined)
        }
        format={visual.kind === 'private' ? 'glb' : visual.media.format}
        name={visual.kind === 'private' ? visual.title : visual.media.name}
        polycount={visual.kind === 'private' ? null : visual.media.polycount}
      />
      <figcaption>{visual.kind === 'private' ? visual.title : visual.media.name}</figcaption>
    </figure>
  );
}

export function LessonSectionVisualPicker({
  section,
  onChange,
}: {
  section: Section;
  onChange: (next: Section) => void;
}) {
  const [query, setQuery] = useState(''),
    [results, setResults] = useState<SketchfabModel[]>([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  const locked = section.activity?.steps.some((s) => ['identify', 'operate'].includes(s.kind));
  const setVisual = (visual?: Visual) => {
    const { visual: _old, ...rest } = section;
    onChange(visual ? { ...rest, visual } : rest);
  };
  async function selectModel(reference: string) {
    const token = ++request.current;
    setBusy(true);
    setError('');
    try {
      const [kind, id] = reference.split(':');
      if (kind === 'private') {
        const { item } = await apiFetch<{ item: { title: string } }>(
          `/learning/model-picker/selected?reference=${encodeURIComponent(reference)}`,
        );
        if (token !== request.current) return;
        setVisual({ kind: 'private', sourceId: id!, title: item.title.slice(0, 200) });
      } else {
        const { asset } = await apiFetch<{
          asset: {
            id: string;
            name: string;
            versionId: string;
            cid: string;
            format: string;
            polycount: number | null;
          };
        }>(`/learning/lesson-plans/assets/${id}`);
        if (token !== request.current) return;
        setVisual({
          kind: 'asset',
          assetId: asset.id,
          media: {
            versionId: asset.versionId,
            cid: asset.cid,
            format: asset.format,
            name: asset.name,
            polycount: asset.polycount,
          },
        });
      }
    } catch (e) {
      if (token === request.current) setError((e as Error).message);
    } finally {
      if (token === request.current) setBusy(false);
    }
  }
  async function search() {
    const token = ++request.current;
    setBusy(true);
    setError('');
    try {
      const uid = sketchfabModelId(query);
      const data = uid
        ? await apiFetch<{ model: SketchfabModel }>(`/tools/sketchfab/models/${uid}`).then((r) => [
            r.model,
          ])
        : await apiFetch<{ models: SketchfabModel[] }>(
            `/tools/sketchfab/find?q=${encodeURIComponent(query.trim())}`,
          ).then((r) => r.models);
      if (token === request.current) {
        setResults(data);
        if (!data.length)
          setError(
            'No models matched. Try another name, paste a Sketchfab link, or keep the lesson model.',
          );
      }
    } catch (e) {
      if (token === request.current) setError((e as Error).message);
    } finally {
      if (token === request.current) setBusy(false);
    }
  }
  return (
    <section className="section-visual-picker" aria-label="Section model">
      <header>
        <strong>Model for this section</strong>
        <p>
          Use a different view here—such as the inside of a heart—or keep the lesson’s model. Adding
          one is optional.
        </p>
      </header>
      {locked ? (
        <p>
          This activity checks specific model parts. Keep its model and reviewed pins together; edit
          them in Model annotations.
        </p>
      ) : (
        <>
          <div className="section-visual-actions">
            <ModelPicker
              label="Choose a model for this section"
              value={
                section.visual?.kind === 'private'
                  ? `private:${section.visual.sourceId}`
                  : section.visual?.kind === 'asset'
                    ? `asset:${section.visual.assetId}`
                    : ''
              }
              onChange={(r) => void selectModel(r)}
              disabled={busy}
            />
            <button
              type="button"
              className={action}
              disabled={!section.visual || busy}
              onClick={() => setVisual()}
            >
              Use lesson model
            </button>
            <button
              type="button"
              className={action}
              disabled={busy || section.visual?.kind === 'none'}
              onClick={() => setVisual({ kind: 'none' })}
            >
              No visual here
            </button>
          </div>
          <details>
            <summary>Find on Sketchfab or paste a model link</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void search();
              }}
            >
              <label>
                Model name or Sketchfab link
                <input
                  className={control}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Heart cross-section, valves…"
                  maxLength={1000}
                />
              </label>
              <button className={action} disabled={busy || query.trim().length < 3}>
                {busy ? 'Finding models…' : 'Find models'}
              </button>
            </form>
            <div className="section-model-results">
              {results.map((model) => (
                <button
                  key={model.uid}
                  type="button"
                  className="section-model-result"
                  disabled={busy}
                  onClick={() => {
                    setVisual({
                      kind: 'sketchfab',
                      uid: model.uid,
                      title: model.name.slice(0, 200),
                    });
                    setResults([]);
                  }}
                >
                  {model.thumbnail ? (
                    <img
                      src={model.thumbnail}
                      alt={`Preview of ${model.name}`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span>Preview unavailable</span>
                  )}
                  <strong>{model.name}</strong>
                  <span>
                    {model.author} · {model.license}
                  </span>
                  <span>Use in this section</span>
                </button>
              ))}
            </div>
          </details>
          <p>
            Or <a href="/console/learn/sources">upload your own model in My sources</a>, then choose
            it above. Skip this to keep studying without another model.
          </p>
        </>
      )}
      {section.visual && (
        <p role="status">
          {section.visual.kind === 'none'
            ? 'No visual selected for this section.'
            : section.visual.kind === 'asset'
              ? section.visual.media.name
              : section.visual.title}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
