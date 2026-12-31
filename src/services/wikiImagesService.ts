import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatFirestoreDelta, recordSyncedData } from '../lib/promptwLogger';
import {
  buildFirestorePaintPayload,
  clampPaintHeight,
  clampPaintWidth,
  parseImportedPaintJson,
  renderPaintProjectToCanvas,
  sanitizeImageDocId,
  WAZZIMA_PAINT_JSON_SCHEMA,
  type WazzimaPaintProjectV1,
} from '../lib/paintProject';
import { formatDescriptionWithImageCategory } from '../lib/imageCategories';
import { truncate } from '../lib/validation';
import type { WikiImageAsset } from '../types/wiki';

const COLLECTION_NAME = 'wikiImages';

function mapWikiImage(id: string, data: Record<string, unknown>): WikiImageAsset {
  return {
    id,
    imageId: String(data.imageId ?? id),
    title: String(data.title ?? 'Sem título'),
    description: String(data.description ?? ''),
    schema: WAZZIMA_PAINT_JSON_SCHEMA,
    width: clampPaintWidth(Number(data.width) || 800),
    height: clampPaintHeight(Number(data.height) || 540),
    sizeBytes: Number(data.sizeBytes) || 0,
    published: data.published !== false,
    payloadJson: String(data.payloadJson ?? ''),
    authorId: String(data.authorId ?? ''),
    authorName: String(data.authorName ?? 'Colaborador'),
    createdAt: (data.createdAt as WikiImageAsset['createdAt']) ?? null,
    updatedAt: (data.updatedAt as WikiImageAsset['updatedAt']) ?? null,
  };
}

function sortByUpdatedDesc(list: WikiImageAsset[]): WikiImageAsset[] {
  return [...list].sort((a, b) => {
    const ta = a.updatedAt?.toMillis?.() ?? 0;
    const tb = b.updatedAt?.toMillis?.() ?? 0;
    return tb - ta;
  });
}

/**
 * Subscribes to attached wiki JSON images respecting Firestore list rules.
 * Staff (admin/bureaucrat) see all images; editors see all published images plus their own drafts.
 */
export function subscribeWikiImages(
  uid: string,
  canManageAll: boolean,
  onData: (images: WikiImageAsset[]) => void
): Unsubscribe {
  if (canManageAll) {
    const q = query(collection(db, COLLECTION_NAME), limit(100));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) =>
          mapWikiImage(d.id, d.data() as Record<string, unknown>)
        );
        const sorted = sortByUpdatedDesc(list);
        recordSyncedData('firestore:wikiImages', 'Imagens JSON (wikiImages) sincronizadas', {
          label: 'Imagens JSON (Admin)',
          source: 'firestore',
          count: sorted.length,
          delta: formatFirestoreDelta(snap.docChanges()),
          preview: sorted.slice(0, 10).map((img) => ({
            id: img.id,
            title: img.title,
            published: Boolean(img.published),
          })),
        });
        onData(sorted);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, COLLECTION_NAME)
    );
  }

  let publishedMap = new Map<string, WikiImageAsset>();
  let ownMap = new Map<string, WikiImageAsset>();
  const emit = () => {
    const merged = new Map<string, WikiImageAsset>();
    for (const [k, v] of publishedMap.entries()) merged.set(k, v);
    for (const [k, v] of ownMap.entries()) merged.set(k, v);
    onData(sortByUpdatedDesc(Array.from(merged.values())));
  };

  const qPub = query(
    collection(db, COLLECTION_NAME),
    where('published', '==', true),
    limit(50)
  );
  const qOwn = query(
    collection(db, COLLECTION_NAME),
    where('authorId', '==', uid),
    limit(40)
  );

  const unsubPub = onSnapshot(
    qPub,
    (snap) => {
      publishedMap = new Map(
        snap.docs.map((d) => [d.id, mapWikiImage(d.id, d.data() as Record<string, unknown>)])
      );
      recordSyncedData('firestore:wikiImages:pub', 'Imagens JSON públicas sincronizadas', {
        label: 'Imagens JSON (Públicas)',
        source: 'firestore',
        count: publishedMap.size,
        delta: formatFirestoreDelta(snap.docChanges()),
        preview: Array.from(publishedMap.values()).slice(0, 10).map((img) => ({
          id: img.id,
          title: img.title,
        })),
      });
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, COLLECTION_NAME)
  );

  const unsubOwn = onSnapshot(
    qOwn,
    (snap) => {
      ownMap = new Map(
        snap.docs.map((d) => [d.id, mapWikiImage(d.id, d.data() as Record<string, unknown>)])
      );
      recordSyncedData('firestore:wikiImages:own', 'Minhas imagens JSON sincronizadas', {
        label: 'Imagens JSON (Próprias)',
        source: 'firestore',
        count: ownMap.size,
        delta: formatFirestoreDelta(snap.docChanges()),
        preview: Array.from(ownMap.values()).slice(0, 10).map((img) => ({
          id: img.id,
          title: img.title,
          published: Boolean(img.published),
        })),
      });
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, COLLECTION_NAME)
  );

  return () => {
    unsubPub();
    unsubOwn();
  };
}

export async function saveWikiImageAsset(params: {
  actor: User;
  actorName: string;
  existingId?: string;
  createId?: string;
  title: string;
  description: string;
  published: boolean;
  project: WazzimaPaintProjectV1;
  canvas?: HTMLCanvasElement | null;
}): Promise<{
  imageId: string;
  sizeBytes: number;
  compressed: boolean;
  width: number;
  height: number;
}> {
  const cleanTitle = truncate(params.title.trim() || params.project.title || 'Imagem', 120);
  const cleanDesc = truncate(params.description.trim(), 300);
  const normalizedProject: WazzimaPaintProjectV1 = {
    ...params.project,
    title: cleanTitle,
    author: truncate(params.actorName || params.actor.displayName || 'Colaborador', 100),
    updatedAtIso: new Date().toISOString(),
  };

  const packed = buildFirestorePaintPayload(normalizedProject, params.canvas);
  if (!packed.ok) {
    throw new Error(packed.error);
  }

  const isUpdate = Boolean(params.existingId);
  const imageId = isUpdate
    ? sanitizeImageDocId(params.existingId!)
    : params.createId
    ? sanitizeImageDocId(params.createId)
    : sanitizeImageDocId(`${cleanTitle}_${Date.now().toString(36)}`);
  const ref = doc(db, COLLECTION_NAME, imageId);

  try {
    if (isUpdate) {
      await updateDoc(ref, {
        title: cleanTitle,
        description: cleanDesc,
        width: packed.finalWidth,
        height: packed.finalHeight,
        sizeBytes: packed.sizeBytes,
        published: Boolean(params.published),
        payloadJson: packed.json,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        imageId,
        title: cleanTitle,
        description: cleanDesc,
        schema: WAZZIMA_PAINT_JSON_SCHEMA,
        width: packed.finalWidth,
        height: packed.finalHeight,
        sizeBytes: packed.sizeBytes,
        published: Boolean(params.published),
        payloadJson: packed.json,
        authorId: params.actor.uid,
        authorName: truncate(params.actorName || params.actor.displayName || 'Colaborador', 100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `${COLLECTION_NAME}/${imageId}`
    );
  }

  return {
    imageId,
    sizeBytes: packed.sizeBytes,
    compressed: packed.compressed,
    width: packed.finalWidth,
    height: packed.finalHeight,
  };
}

export async function updateWikiImageCategory(
  imageId: string,
  category: string,
  currentDescription: string
): Promise<void> {
  const safeId = sanitizeImageDocId(imageId);
  const path = `${COLLECTION_NAME}/${safeId}`;
  try {
    await updateDoc(doc(db, COLLECTION_NAME, safeId), {
      description: formatDescriptionWithImageCategory(category, currentDescription),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteWikiImageAsset(imageId: string): Promise<void> {
  const safeId = sanitizeImageDocId(imageId);
  const path = `${COLLECTION_NAME}/${safeId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// In-memory cache keyed by `${imageId}:${payloadLen}:${updatedMillis}` so canvases aren't re-rendered unnecessarily
const renderCache = new Map<string, string>();
const inFlightRenders = new Map<string, Promise<string | null>>();

export function getWikiImageCacheKey(asset: WikiImageAsset): string {
  const ts = asset.updatedAt?.toMillis?.() ?? 0;
  return `${asset.imageId}:${asset.payloadJson.length}:${ts}`;
}

export function getCachedWikiImageDataUrl(asset: WikiImageAsset): string | undefined {
  return renderCache.get(getWikiImageCacheKey(asset));
}

export async function renderWikiImageAssetToDataUrl(
  asset: WikiImageAsset
): Promise<string | null> {
  const cacheKey = getWikiImageCacheKey(asset);
  const cached = renderCache.get(cacheKey);
  if (cached) return cached;

  const existingPromise = inFlightRenders.get(cacheKey);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    try {
      const parsed = parseImportedPaintJson(asset.payloadJson, asset.title);
      if (!parsed.ok) return null;

      // Fast path when JSON already stores a raster snapshot directly
      if (parsed.project.rasterSnapshotDataUrl) {
        renderCache.set(cacheKey, parsed.project.rasterSnapshotDataUrl);
        return parsed.project.rasterSnapshotDataUrl;
      }

      const canvas = document.createElement('canvas');
      await renderPaintProjectToCanvas(canvas, parsed.project);
      const dataUrl = canvas.toDataURL('image/png');
      renderCache.set(cacheKey, dataUrl);
      return dataUrl;
    } catch {
      return null;
    } finally {
      inFlightRenders.delete(cacheKey);
    }
  })();

  inFlightRenders.set(cacheKey, task);
  return task;
}
