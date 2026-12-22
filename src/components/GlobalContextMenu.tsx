import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isSafeUrl } from './contextMenuUtils';

export type ContextMenuEntry =
  | { kind: 'separator'; id: string }
  | { kind: 'header'; id: string; label: string }
  | {
      kind: 'action';
      id: string;
      label: string;
      icon?: React.ReactNode;
      shortcut?: string;
      danger?: boolean;
      disabled?: boolean;
      href?: string;
      onSelect?: () => void;
    };

export interface GlobalContextMenuState {
  x: number;
  y: number;
  entries: ContextMenuEntry[];
}

interface GlobalContextMenuProps {
  menu: GlobalContextMenuState | null;
  onClose: () => void;
}

export function GlobalContextMenu({ menu, onClose }: GlobalContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({
    left: menu?.x ?? 0,
    top: menu?.y ?? 0,
  });

  useLayoutEffect(() => {
    if (!menu) return;
    const el = ref.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = el?.offsetWidth ?? 248;
    const h = el?.offsetHeight ?? 220;
    const pad = 8;
    const left = Math.max(pad, Math.min(vw - w - pad, menu.x));
    const top = Math.max(pad, Math.min(vh - h - pad, menu.y));
    setCoords({ left, top });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const onDismiss = () => onClose();
    const onMouseDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onDismiss);
    window.addEventListener('scroll', onDismiss, true);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onDismiss);
      window.removeEventListener('scroll', onDismiss, true);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [menu, onClose]);

  if (!menu || menu.entries.length === 0) return null;

  return (
    <div
      ref={ref}
      role="menu"
      style={{ left: coords.left, top: coords.top }}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-[1100] max-h-[calc(100vh-24px)] w-64 overflow-y-auto rounded-xl border border-slate-300/80 bg-white/95 p-1.5 text-xs text-slate-900 shadow-2xl backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/95 dark:text-slate-100"
    >
      {menu.entries.map((entry) => {
        if (entry.kind === 'separator') {
          return (
            <div
              key={entry.id}
              className="my-1 h-px bg-slate-200 dark:bg-slate-800"
            />
          );
        }

        if (entry.kind === 'header') {
          return (
            <div
              key={entry.id}
              className="truncate px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
            >
              {entry.label}
            </div>
          );
        }

        const cls = `flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
          entry.disabled
            ? 'cursor-not-allowed opacity-45'
            : entry.danger
              ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15'
              : 'text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800'
        }`;

        if (entry.href && isSafeUrl(entry.href) && !entry.disabled) {
          return (
            <a
              key={entry.id}
              role="menuitem"
              href={entry.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onClose()}
              className={cls}
            >
              {entry.icon && <span className="shrink-0">{entry.icon}</span>}
              <span className="min-w-0 flex-1 truncate">{entry.label}</span>
              {entry.shortcut && (
                <span className="shrink-0 font-mono-wiki text-[10px] text-slate-400">
                  {entry.shortcut}
                </span>
              )}
            </a>
          );
        }

        return (
          <button
            key={entry.id}
            type="button"
            role="menuitem"
            disabled={entry.disabled}
            onClick={() => {
              if (entry.disabled) return;
              entry.onSelect?.();
              onClose();
            }}
            className={cls}
          >
            {entry.icon && <span className="shrink-0">{entry.icon}</span>}
            <span className="min-w-0 flex-1 truncate">{entry.label}</span>
            {entry.shortcut && (
              <span className="shrink-0 font-mono-wiki text-[10px] text-slate-400">
                {entry.shortcut}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
