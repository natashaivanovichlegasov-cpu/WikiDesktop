import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileJson,
  Loader2,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type { PublicUser } from '../types/wiki';
import { useWikiImages } from '../contexts/WikiImagesContext';
import { formatByteSize, WAZZIMA_PAINT_JSON_SCHEMA } from '../lib/paintProject';
import {
  buildUserAvatarDescription,
  downloadUserAvatarJson,
  encodeImageFileToAvatarJson,
  findUserAvatarAsset,
  makeUserAvatarImageId,
  USER_AVATAR_MAX_JSON_BYTES,
  USER_AVATAR_ONE_MB_BYTES,
} from '../lib/userAvatarJson';
import { deleteWikiImageAsset, saveWikiImageAsset } from '../services/wikiImagesService';
import { UserAvatar } from './UserAvatar';

interface UserAvatarEditorProps {
  user: User;
  publicUser: PublicUser | null;
}

/**
 * Allows an active authenticated user to upload a custom profile photo,
 * stored as a compact wazzima-paint-json/v1 JSON asset (< 1 MB) in Firestore
 * and recompiled wherever the user's avatar is rendered.
 */
export function UserAvatarEditor({ user, publicUser }: UserAvatarEditorProps) {
  const { wikiImages } = useWikiImages();
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [status, setStatus] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const avatarAsset = useMemo(
    () => findUserAvatarAsset(wikiImages, user.uid),
    [wikiImages, user.uid]
  );

  const displayName = publicUser?.displayName || user.displayName || 'Colaborador';
  const canEdit = Boolean(
    user && !user.isAnonymous && (!publicUser || publicUser.status === 'active')
  );
  const busy = uploading || removing;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!canEdit) {
      setStatus({
        kind: 'error',
        message: 'Sua conta precisa estar ativa e autenticada para alterar a foto.',
      });
      return;
    }

    setUploading(true);
    setStatus(null);
    try {
      const encoded = await encodeImageFileToAvatarJson(file, {
        uid: user.uid,
        authorName: displayName,
      });

      const saved = await saveWikiImageAsset({
        actor: user,
        actorName: displayName,
        existingId: avatarAsset?.imageId,
        createId: avatarAsset ? undefined : makeUserAvatarImageId(user.uid),
        title: encoded.project.title,
        description: buildUserAvatarDescription(user.uid),
        published: true,
        project: encoded.project,
      });

      setStatus({
        kind: 'success',
        message: `Foto salva em JSON (${formatByteSize(saved.sizeBytes)} · ${saved.width}×${saved.height} px · < 1 MB) e recompilada no perfil.`,
      });
    } catch (err) {
      setStatus({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível converter ou salvar a foto de perfil.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleReset = async () => {
    if (!avatarAsset || !canEdit) return;
    setRemoving(true);
    setStatus(null);
    try {
      await deleteWikiImageAsset(avatarAsset.imageId);
      setStatus({
        kind: 'success',
        message: 'Foto padrão restaurada e JSON removido do Firebase.',
      });
    } catch (err) {
      setStatus({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível remover a foto personalizada.',
      });
    } finally {
      setRemoving(false);
    }
  };

  const bytes = avatarAsset?.sizeBytes ?? 0;
  const percentOf1Mb = Math.min(100, Math.max(0, (bytes / USER_AVATAR_ONE_MB_BYTES) * 100));

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex items-start gap-3.5">
        <UserAvatar
          uid={user.uid}
          fallbackUrl={publicUser?.photoURL}
          displayName={displayName}
          className="h-16 w-16 border border-slate-200 dark:border-slate-700"
          textClassName="text-xl"
        />
        <div className="min-w-0 flex-1">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <FileJson className="h-3.5 w-3.5 text-sky-500" />
            Foto de Perfil (JSON &lt; 1 MB)
          </h4>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
            Envie PNG, JPG, WebP, GIF ou SVG. A imagem é recortada em formato quadrado, compactada em JSON ({WAZZIMA_PAINT_JSON_SCHEMA}) e recompilada em todos os perfis e menus.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            className="hidden"
            onChange={(e) => void handleFileChange(e)}
          />

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canEdit || busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {avatarAsset ? 'Trocar foto' : 'Enviar foto'}
            </button>

            {avatarAsset && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => downloadUserAvatarJson(avatarAsset, displayName)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar JSON
                </button>

                <button
                  type="button"
                  disabled={!canEdit || busy}
                  onClick={() => void handleReset()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/40"
                >
                  {removing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  Restaurar padrão
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {avatarAsset && (
        <div className="mt-3 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              JSON gravado · {avatarAsset.width}×{avatarAsset.height} px
            </span>
            <span className="font-mono-wiki tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatByteSize(bytes)} ({bytes.toLocaleString('pt-BR')} B) ·{' '}
              {percentOf1Mb.toFixed(1)}% de 1 MB
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                bytes <= USER_AVATAR_MAX_JSON_BYTES ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{ width: `${Math.max(2, percentOf1Mb)}%` }}
            />
          </div>
        </div>
      )}

      {!canEdit && (
        <p className="mt-2.5 text-[11px] text-amber-700 dark:text-amber-400">
          Apenas contas autenticadas e ativas podem personalizar a foto de perfil.
        </p>
      )}

      {status && (
        <div
          className={`mt-2.5 flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] leading-snug ${
            status.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          {status.kind === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span>{status.message}</span>
        </div>
      )}
    </section>
  );
}
