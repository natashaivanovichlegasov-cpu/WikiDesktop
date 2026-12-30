import { uid, type AlphaPlayerProject, type TrackId, type TrackSettings } from './types';

const LIBRARY_STORAGE_KEY = 'wazzima-alpha-player-projects-v1';
const MAX_LIBRARY_PROJECTS = 24;

export interface SavedProjectSummary {
  id: string;
  name: string;
  aspectRatio: AlphaPlayerProject['aspectRatio'];
  fps: number;
  clipCount: number;
  durationSec: number;
  updatedAt: number;
}

export function getProjectDurationSec(project: AlphaPlayerProject): number {
  const maxEnd = project.clips.reduce(
    (acc, c) => Math.max(acc, (Number(c.start) || 0) + (Number(c.duration) || 0)),
    0
  );
  return Number(maxEnd.toFixed(1));
}

function readLibraryRaw(): AlphaPlayerProject[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AlphaPlayerProject =>
        Boolean(item && typeof item === 'object' && Array.isArray((item as AlphaPlayerProject).clips))
    );
  } catch {
    return [];
  }
}

function writeLibraryRaw(projects: AlphaPlayerProject[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = [...projects]
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, MAX_LIBRARY_PROJECTS);
    window.localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // quota full or blocked storage
  }
}

/** Returns all saved projects ordered from most recently updated, seeding with `currentProject` if empty. */
export function listSavedProjects(currentProject?: AlphaPlayerProject): AlphaPlayerProject[] {
  const list = readLibraryRaw();
  if (list.length === 0 && currentProject) {
    writeLibraryRaw([currentProject]);
    return [currentProject];
  }
  return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function summarizeProject(project: AlphaPlayerProject): SavedProjectSummary {
  return {
    id: project.id,
    name: project.name || 'Sem título',
    aspectRatio: project.aspectRatio,
    fps: project.fps || 30,
    clipCount: project.clips.length,
    durationSec: getProjectDurationSec(project),
    updatedAt: project.updatedAt || Date.now(),
  };
}

/** Inserts or updates a project inside the multi-project localStorage library. */
export function upsertProjectInLibrary(project: AlphaPlayerProject): AlphaPlayerProject[] {
  const list = readLibraryRaw();
  const nextItem: AlphaPlayerProject = { ...project, updatedAt: Date.now() };
  const idx = list.findIndex((p) => p.id === nextItem.id);
  const next = idx >= 0 ? list.map((p, i) => (i === idx ? nextItem : p)) : [nextItem, ...list];
  writeLibraryRaw(next);
  return next.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function removeProjectFromLibrary(id: string): AlphaPlayerProject[] {
  const next = readLibraryRaw().filter((p) => p.id !== id);
  writeLibraryRaw(next);
  return next.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function duplicateProjectInLibrary(source: AlphaPlayerProject): {
  clone: AlphaPlayerProject;
  list: AlphaPlayerProject[];
} {
  const clone: AlphaPlayerProject = {
    ...source,
    id: uid('proj'),
    name: `${source.name || 'Projeto'} (cópia)`,
    updatedAt: Date.now(),
    clips: source.clips.map((c) => ({
      ...c,
      id: uid('clip'),
      adjustments: { ...c.adjustments },
      vegasFx: c.vegasFx
        ? { ...c.vegasFx, chromaKey: { ...c.vegasFx.chromaKey } }
        : undefined,
      audioFx: c.audioFx ? { ...c.audioFx } : undefined,
      keyframes: c.keyframes?.map((k) => ({ ...k, id: uid('kf') })),
    })),
    markers: source.markers?.map((m) => ({ ...m, id: uid('mk') })) ?? [],
    extraTracks: source.extraTracks?.map((t) => ({ ...t })) ?? [],
    trackSettings: source.trackSettings
      ? (Object.fromEntries(
          Object.entries(source.trackSettings).map(([k, v]) => [k, { ...v }])
        ) as Record<TrackId, TrackSettings>)
      : undefined,
  };
  const list = upsertProjectInLibrary(clone);
  return { clone, list };
}
